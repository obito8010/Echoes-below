import {
  computeEchoClawHitbox,
  rectsOverlap,
  type EchoClawDirection,
} from "./EchoClawCombat.js";
import {
  ListenerAI,
  type SoundKind,
  type SyncedListenerSnapshot,
} from "./ListenerAI.js";
import {
  getRoomBlueprint,
  type EnemySpawnDef,
  type ServerRoomBlueprint,
  type ZoneDef,
} from "./WorldRegistry.js";

export type SyncedAnimState =
  | "idle"
  | "breathing"
  | "walking"
  | "running"
  | "jump_anticipation"
  | "jump_takeoff"
  | "double_jump_flip"
  | "rising"
  | "falling"
  | "landing_light"
  | "landing_heavy"
  | "climbing"
  | "crawling"
  | "swimming"
  | "hurt"
  | "interaction"
  | "sleeping"
  | "attack_left"
  | "attack_right"
  | "attack_up"
  | "attack_down"
  | "idle_stretch"
  | "idle_yawn"
  | "idle_confused"
  | "idle_wave"
  | "idle_look_partner"
  | "head_pat"
  | "head_pat_react"
  | "worried_idle";

export type ClientPlayerSyncPayload = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  isGrounded: boolean;
  isCrawling: boolean;
  isClimbing: boolean;
  isSwimming: boolean;
  justJumped: boolean;
  justLanded: boolean;
  landingSpeed: number;
  animState: SyncedAnimState;
};

export type SyncedPlayerState = {
  slot: 1 | 2;
  sessionId: string | null;
  characterId: "character_a" | "character_b";
  connected: boolean;
  reconnecting: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  isGrounded: boolean;
  isCrawling: boolean;
  isClimbing: boolean;
  isSwimming: boolean;
  isHidden: boolean;
  justJumped: boolean;
  justLanded: boolean;
  landingSpeed: number;
  animState: SyncedAnimState;
  atExitGate: boolean;
};

export type SyncedEnemyState = {
  id: string;
  x: number;
  y: number;
  vx: number;
  facing: -1 | 1;
  mode: "patrol" | "alert" | "stunned";
  stunRemainingMs: number;
};

export type SoundWaveBroadcast = {
  x: number;
  y: number;
  radius: number;
  intensity: number;
  kind: SoundKind;
};

export type PebbleThrowBroadcast = {
  startX: number;
  startY: number;
  impactX: number;
  impactY: number;
  soundKind: SoundKind;
};

export type PersistentWorldStateSnapshot = {
  discoveredRegions: string[];
  exploredTransitions: string[];
  activatedLevers: string[];
  openedShortcuts: string[];
  unlockedPassages: string[];
  activatedShelters: string[];
  discoveredSecrets: string[];
  worldChanges: string[];
};

export type WorldSnapshot = {
  serverTime: number;
  roomId: string;
  regionId: string;
  roomOrder: number;
  roomTitle: string;
  players: [SyncedPlayerState, SyncedPlayerState];
  plates: {
    plateA: boolean;
    plateB: boolean;
  };
  doorOpen: boolean;
  crystalActive: boolean;
  activeCheckpointId: string | null;
  checkpointPos: {
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
  };
  discoveredSecrets: string[];
  worldState: PersistentWorldStateSnapshot;
  enemies: SyncedEnemyState[];
  listener: SyncedListenerSnapshot | null;
  sharedHealth: {
    currentHalfHearts: number;
    maxHalfHearts: number;
    invulnerable: boolean;
  };
  echoMeter: {
    current: number;
    max: number;
    echoThreadUnlocked: boolean;
  };
  trainingTarget: {
    id: string;
    x: number;
    y: number;
    hits: number;
    lastHitTime: number;
  } | null;
  expeditionComplete: boolean;
};

export type EchoClawHitResult = {
  targetId: string;
  kind: "training_target" | "sentinel" | "shortcut";
  x: number;
  y: number;
};

export type EchoClawAttackResult = {
  accepted: boolean;
  reason?: string;
  swingId?: number;
  bySessionId?: string;
  characterId?: "character_a" | "character_b";
  direction?: EchoClawDirection;
  x?: number;
  y?: number;
  hits?: EchoClawHitResult[];
  shortcutOpenedNotice?: string;
};

type PersistentRoomMemory = {
  doorOpen: boolean;
  activeCheckpointId: string | null;
  discoveredSecrets: Set<string>;
};

const VALID_ANIM_STATES = new Set<string>([
  "idle",
  "breathing",
  "walking",
  "running",
  "jump_anticipation",
  "jump_takeoff",
  "double_jump_flip",
  "rising",
  "falling",
  "landing_light",
  "landing_heavy",
  "climbing",
  "crawling",
  "swimming",
  "hurt",
  "interaction",
  "sleeping",
  "attack_left",
  "attack_right",
  "attack_up",
  "attack_down",
  "idle_stretch",
  "idle_yawn",
  "idle_confused",
  "idle_wave",
  "idle_look_partner",
  "head_pat",
  "head_pat_react",
  "worried_idle",
]);

const MAX_SHARED_HALF_HEARTS = 10; // 5 full hearts
const MAX_ECHO_METER = 100;

/**
 * Reusable authoritative server simulation supporting all 10 connected rooms,
 * THE LISTENER sound/vibration AI, checkpoints, hazards, secret paths, and
 * multiplayer-safe atomic room transitions.
 */
export class CoopSimulation {
  private roomId = "room_01";
  private room: ServerRoomBlueprint = getRoomBlueprint("room_01");
  private players: [SyncedPlayerState, SyncedPlayerState];

  private plateA = false;
  private plateB = false;
  private doorOpen = false;
  private crystalCooldownMs = 0;
  private npcDialogueIndex = 0;
  private activeCheckpointId: string | null = null;
  private discoveredSecrets = new Set<string>();
  private enemies: SyncedEnemyState[] = [];
  private listener: ListenerAI | null = null;
  private expeditionComplete = false;

  private transitionLockMs = 0;
  private transitionSeq = 0;
  private hurtCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private stepSoundCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private pebbleCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private attackCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private pendingSoundWaves: SoundWaveBroadcast[] = [];
  private readonly roomMemory = new Map<string, PersistentRoomMemory>();

  // Shared Stage 4 combat, team health (5 hearts = 10 half-hearts), and Echo meter state
  private sharedHalfHearts = MAX_SHARED_HALF_HEARTS;
  private devInvulnerable = false;
  private echoMeter = 0;
  private readonly echoThreadUnlocked = false;
  private lastActivatedCheckpointTarget: {
    roomId: string;
    checkpointId: string;
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
  } | null = null;
  private trainingTargetHits = 0;
  private lastTrainingTargetHitTime = 0;
  private attackSwingSeq = 0;
  private readonly hitSwingsByTarget = new Map<string, number>();
  private pendingTeamRestoreNotice: string | null = null;
  private headPatDwellMs = 0;
  private headPatCooldownMs = 0;

  // Persistent interconnected world-state across all visited regions
  private readonly discoveredRegions = new Set<string>();
  private readonly exploredTransitions = new Set<string>();
  private readonly activatedLevers = new Set<string>();
  private readonly openedShortcuts = new Set<string>();
  private readonly unlockedPassages = new Set<string>();
  private readonly activatedShelters = new Set<string>();
  private readonly globalDiscoveredSecrets = new Set<string>();
  private readonly worldChanges = new Set<string>();

  constructor(
    slot1: { sessionId: string | null; characterId: "character_a" | "character_b" },
    slot2: { sessionId: string | null; characterId: "character_a" | "character_b" },
    initialRoomId = "room_01"
  ) {
    this.roomId = initialRoomId;
    this.room = getRoomBlueprint(initialRoomId);
    this.discoveredRegions.add(this.room.regionId);
    const spawn = this.room.spawns.default;

    this.players = [
      this.createInitialPlayer(1, slot1.sessionId, slot1.characterId, spawn.spawnA),
      this.createInitialPlayer(2, slot2.sessionId, slot2.characterId, spawn.spawnB),
    ];
    this.enemies = this.createEnemiesForRoom(this.room);
    this.listener = this.room.listener ? new ListenerAI(this.room.listener) : null;
    this.npcDialogueIndex = 0;
  }

  getRoomId(): string {
    return this.roomId;
  }

  setPlayerConnection(
    sessionId: string,
    connected: boolean,
    reconnecting: boolean
  ): void {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (player) {
      player.connected = connected;
      player.reconnecting = reconnecting;
    }
  }

  applyPlayerSync(sessionId: string, payload: Partial<ClientPlayerSyncPayload>): void {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return;
    }

    const wasInWater = player.isSwimming;

    if (typeof payload.x === "number" && Number.isFinite(payload.x)) {
      player.x = Math.max(40, Math.min(this.room.worldWidth - 40, payload.x));
    }
    if (typeof payload.y === "number" && Number.isFinite(payload.y)) {
      player.y = Math.max(80, Math.min(this.room.worldHeight - 20, payload.y));
    }
    if (typeof payload.vx === "number" && Number.isFinite(payload.vx)) {
      player.vx = Math.max(-500, Math.min(500, payload.vx));
    }
    if (typeof payload.vy === "number" && Number.isFinite(payload.vy)) {
      player.vy = Math.max(-900, Math.min(1000, payload.vy));
    }

    if (payload.facing === -1 || payload.facing === 1) {
      player.facing = payload.facing;
    }
    if (typeof payload.isGrounded === "boolean") {
      player.isGrounded = payload.isGrounded;
    }
    if (typeof payload.isCrawling === "boolean") {
      player.isCrawling = payload.isCrawling;
    }
    if (typeof payload.isClimbing === "boolean") {
      player.isClimbing = payload.isClimbing;
    }
    if (typeof payload.isSwimming === "boolean") {
      player.isSwimming = payload.isSwimming;
    }
    if (payload.justJumped === true) {
      player.justJumped = true;
    }
    if (payload.justLanded === true) {
      player.justLanded = true;
      player.landingSpeed =
        typeof payload.landingSpeed === "number"
          ? Math.max(0, Math.min(1000, payload.landingSpeed))
          : 0;
    }
    if (
      typeof payload.animState === "string" &&
      VALID_ANIM_STATES.has(payload.animState)
    ) {
      player.animState = payload.animState as SyncedAnimState;
    }

    // Update hiding state (concealed inside shadow alcove if not running/jumping)
    const inHideAlcove = this.isInsideAnyZone(player.x, player.y - 20, this.room.hideZones);
    player.isHidden =
      inHideAlcove && Math.abs(player.vx) < 170 && !player.justJumped;

    // Generate server-validated sound & vibration stimuli
    const onMetal = this.isInsideAnyZone(player.x, player.y, this.room.metalZones);
    const inWater =
      player.isSwimming ||
      this.isInsideAnyZone(player.x, player.y - 10, this.room.waterZones);

    if (player.justJumped) {
      this.emitSoundStimulus(
        player.x,
        player.y,
        inWater ? 0.64 : onMetal ? 0.92 : 0.56,
        inWater ? 350 : onMetal ? 510 : 310,
        inWater ? "splash" : onMetal ? "metal" : "jump",
        player.sessionId ?? undefined
      );
    }

    if (player.justLanded) {
      const baseIntensity = Math.min(0.95, Math.max(0.32, player.landingSpeed / 700));
      const baseRadius = 220 + baseIntensity * 260;
      this.emitSoundStimulus(
        player.x,
        player.y,
        inWater ? 0.78 : onMetal ? Math.min(1.15, baseIntensity * 1.65) : baseIntensity,
        inWater ? 410 : onMetal ? baseRadius * 1.6 : baseRadius,
        inWater ? "splash" : onMetal ? "metal" : "land",
        player.sessionId ?? undefined
      );
    }

    if (!wasInWater && inWater) {
      this.emitSoundStimulus(
        player.x,
        player.y,
        0.7,
        370,
        "splash",
        player.sessionId ?? undefined
      );
    }
  }

  handleThrowPebble(sessionId: string): {
    accepted: boolean;
    pebble?: PebbleThrowBroadcast;
    reason?: string;
  } {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return { accepted: false, reason: "Player not connected." };
    }

    if (this.pebbleCooldownBySlot[player.slot] > 0) {
      return { accepted: false };
    }

    this.pebbleCooldownBySlot[player.slot] = 1100;

    const throwDist = 230;
    const impactX = Math.max(
      70,
      Math.min(this.room.worldWidth - 70, player.x + player.facing * throwDist)
    );
    const impactY = player.y;

    const hitsMetal = this.isInsideAnyZone(impactX, impactY, this.room.metalZones);
    const hitsWater = this.isInsideAnyZone(impactX, impactY - 10, this.room.waterZones);
    const soundKind: SoundKind = hitsMetal
      ? "metal"
      : hitsWater
      ? "splash"
      : "pebble";
    const intensity = hitsMetal ? 1.15 : hitsWater ? 0.92 : 0.88;
    const radius = hitsMetal ? 620 : 520;

    this.emitSoundStimulus(
      impactX,
      impactY,
      intensity,
      radius,
      soundKind,
      sessionId
    );

    return {
      accepted: true,
      pebble: {
        startX: player.x,
        startY: player.y - 28,
        impactX,
        impactY,
        soundKind,
      },
    };
  }

  setDevInvulnerable(enabled: boolean): void {
    this.devInvulnerable = Boolean(enabled);
  }

  handleEchoThreadAttempt(): { accepted: false; reason: string } {
    return {
      accepted: false,
      reason: this.echoThreadUnlocked
        ? "Echo Thread requires full resonance."
        : "Echo Thread is locked until a future mini-boss awakening.",
    };
  }

  handleEchoClawAttack(
    sessionId: string,
    rawDirection?: unknown
  ): EchoClawAttackResult {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return { accepted: false, reason: "Player not connected." };
    }
    if (this.attackCooldownBySlot[player.slot] > 0) {
      return { accepted: false, reason: "Recovering from claw slash." };
    }

    const direction: EchoClawDirection =
      rawDirection === "left" ||
      rawDirection === "right" ||
      rawDirection === "up" ||
      rawDirection === "down"
        ? rawDirection
        : player.facing < 0
        ? "left"
        : "right";

    this.attackCooldownBySlot[player.slot] = 260;
    this.attackSwingSeq += 1;
    const swingId = this.attackSwingSeq;
    const hitbox = computeEchoClawHitbox(
      player.x,
      player.y,
      direction,
      player.facing
    );
    const hits: EchoClawHitResult[] = [];
    let shortcutOpenedNotice: string | undefined;

    // 1. Check Shelter Combat Training Target (never friendly fire, never self hit)
    const dummy = this.room.trainingTarget;
    if (dummy && this.hitSwingsByTarget.get(dummy.id) !== swingId) {
      const dummyBox = {
        left: dummy.x - 28,
        top: dummy.y - 74,
        width: 56,
        height: 74,
      };
      if (rectsOverlap(hitbox, dummyBox)) {
        this.hitSwingsByTarget.set(dummy.id, swingId);
        this.trainingTargetHits += 1;
        this.lastTrainingTargetHitTime = Date.now();
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 12);
        hits.push({
          targetId: dummy.id,
          kind: "training_target",
          x: dummy.x,
          y: dummy.y - 36,
        });
      }
    }

    // 2. Check Sentinels (stuns briefly + fills Echo Meter once per swing per sentinel)
    for (const enemy of this.enemies) {
      if (this.hitSwingsByTarget.get(enemy.id) === swingId) {
        continue;
      }
      const enemyBox = {
        left: enemy.x - 28,
        top: enemy.y - 54,
        width: 56,
        height: 54,
      };
      if (rectsOverlap(hitbox, enemyBox)) {
        this.hitSwingsByTarget.set(enemy.id, swingId);
        enemy.mode = "stunned";
        enemy.stunRemainingMs = Math.max(enemy.stunRemainingMs, 1800);
        enemy.vx = 0;
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 18);
        hits.push({
          targetId: enemy.id,
          kind: "sentinel",
          x: enemy.x,
          y: enemy.y - 26,
        });
      }
    }

    // 3. Breakable shortcut walls & root barriers (respects one-way side lock!)
    for (const wall of this.room.shortcutWalls) {
      if (
        wall.kind === "gate" ||
        wall.interactRadius <= 0 ||
        this.hasWorldFlag(wall.flagId) ||
        this.hitSwingsByTarget.get(wall.id) === swingId
      ) {
        continue;
      }
      const wallBox = {
        left: wall.x - wall.width / 2,
        top: wall.y,
        width: wall.width,
        height: wall.height,
      };
      if (!rectsOverlap(hitbox, wallBox)) {
        continue;
      }
      const sideOk =
        wall.openFromSide === "any" ||
        (wall.openFromSide === "right" && player.x >= wall.x + 4) ||
        (wall.openFromSide === "left" && player.x <= wall.x - 4) ||
        (wall.openFromSide === "above" && player.y <= wall.y + wall.height * 0.5) ||
        (wall.openFromSide === "below" && player.y >= wall.y + wall.height * 0.5);
      if (sideOk) {
        this.hitSwingsByTarget.set(wall.id, swingId);
        this.openedShortcuts.add(wall.flagId);
        this.unlockedPassages.add(wall.flagId);
        this.worldChanges.add(`shortcut:${wall.flagId}`);
        shortcutOpenedNotice = wall.notice;
        hits.push({
          targetId: wall.id,
          kind: "shortcut",
          x: wall.x,
          y: wall.y + wall.height * 0.5,
        });
      }
    }

    if (direction === "left") {
      player.facing = -1;
    } else if (direction === "right") {
      player.facing = 1;
    }

    return {
      accepted: true,
      swingId,
      bySessionId: sessionId,
      characterId: player.characterId,
      direction,
      x: player.x,
      y: player.y,
      hits,
      shortcutOpenedNotice,
    };
  }

  handleInteractionRequest(sessionId: string): {
    accepted: boolean;
    reason?: string;
    effect?: "crystal_pulse" | "npc_talk" | "lever_pulled" | "shortcut_opened";
    notice?: string;
  } {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return { accepted: false, reason: "Player not connected." };
    }

    // 1. Unlockable / breakable shortcut walls (with optional directional side check)
    for (const wall of this.room.shortcutWalls) {
      if (wall.kind === "gate" || wall.interactRadius <= 0 || this.hasWorldFlag(wall.flagId)) {
        continue;
      }
      const cx = wall.x;
      const cy = wall.y + wall.height / 2;
      const distWall = Math.hypot(player.x - cx, player.y - 24 - cy);
      if (distWall > wall.interactRadius + Math.max(wall.width, wall.height) * 0.45) {
        continue;
      }

      if (wall.openFromSide === "right" && player.x < wall.x + 8) {
        return {
          accepted: false,
          reason: "Sealed from this side. Look for a way around to open the shortcut.",
        };
      }
      if (wall.openFromSide === "left" && player.x > wall.x - 8) {
        return {
          accepted: false,
          reason: "Sealed from this side. Look for a route from the opposite chamber.",
        };
      }

      this.openedShortcuts.add(wall.flagId);
      this.unlockedPassages.add(wall.flagId);
      this.worldChanges.add(`shortcut:${wall.flagId}`);
      return {
        accepted: true,
        effect: "shortcut_opened",
        notice: wall.notice,
      };
    }

    // 2. Interactive levers (unlock gates/passages persistently)
    for (const lever of this.room.levers) {
      const distLever = Math.hypot(player.x - lever.x, player.y - lever.y);
      if (distLever > lever.interactRadius) {
        continue;
      }
      if (this.activatedLevers.has(lever.flagId)) {
        return {
          accepted: false,
          reason: "This mechanism has already been unlocked.",
        };
      }
      this.activatedLevers.add(lever.flagId);
      this.unlockedPassages.add(lever.flagId);
      this.worldChanges.add(`lever:${lever.flagId}`);
      return {
        accepted: true,
        effect: "lever_pulled",
        notice: lever.notice,
      };
    }

    // 3. NPC dialogue interaction
    const npc = this.room.npc;
    if (npc && npc.lines.length > 0) {
      const npcDist = Math.hypot(player.x - npc.x, player.y - npc.y);
      if (npcDist <= npc.interactRadius) {
        const line = npc.lines[this.npcDialogueIndex % npc.lines.length];
        this.npcDialogueIndex += 1;
        return {
          accepted: true,
          effect: "npc_talk",
          notice: `${npc.name}: "${line}"`,
        };
      }
    }

    // 4. Optional Resonance Crystal pulse
    const crystal = this.room.crystal;
    if (!crystal) {
      return {
        accepted: false,
        reason: npc
          ? "Move closer to the Caretaker, a lever, or a weakened shortcut wall."
          : "No active mechanism within reach.",
      };
    }

    const dx = player.x - crystal.x;
    const dy = player.y - crystal.y;
    const dist = Math.hypot(dx, dy);

    if (dist > crystal.interactRadius) {
      return {
        accepted: false,
        reason: npc
          ? "Move closer to the Caretaker, Resonance Crystal, or a shortcut wall."
          : "Move closer to the Resonance Crystal or a weakened shortcut wall.",
      };
    }

    if (this.crystalCooldownMs > 0) {
      return {
        accepted: false,
        reason: "Resonance Crystal is recharging.",
      };
    }

    this.crystalCooldownMs = 6000;
    for (const enemy of this.enemies) {
      enemy.mode = "stunned";
      enemy.stunRemainingMs = 4000;
      enemy.vx = 0;
    }
    this.listener?.repel(crystal.x);

    return { accepted: true, effect: "crystal_pulse" };
  }

  step(deltaMs: number): {
    snapshot: WorldSnapshot;
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number } }>;
    soundWaves: SoundWaveBroadcast[];
    activatedCheckpoint: string | null;
    discoveredSecret: string | null;
    headPatEvent: {
      ashSessionId: string;
      frostSessionId: string;
      ashFacing: -1 | 1;
      frostFacing: -1 | 1;
      frostX: number;
      frostY: number;
    } | null;
    transitionedTo: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    } | null;
  } {
    const dt = Math.min(deltaMs, 100) / 1000;
    const hurtPlayers: Array<{
      sessionId: string;
      source: string;
      respawn?: { x: number; y: number };
    }> = [];
    let activatedCheckpoint: string | null = null;
    let discoveredSecret: string | null = null;

    let transitionedTo: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    } | null = null;
    this.pendingTeamRestoreNotice = null;

    if (this.crystalCooldownMs > 0) {
      this.crystalCooldownMs = Math.max(0, this.crystalCooldownMs - deltaMs);
    }
    if (this.transitionLockMs > 0) {
      this.transitionLockMs = Math.max(0, this.transitionLockMs - deltaMs);
    }
    for (const slot of [1, 2] as const) {
      if (this.hurtCooldownBySlot[slot] > 0) {
        this.hurtCooldownBySlot[slot] = Math.max(
          0,
          this.hurtCooldownBySlot[slot] - deltaMs
        );
      }
      if (this.stepSoundCooldownBySlot[slot] > 0) {
        this.stepSoundCooldownBySlot[slot] = Math.max(
          0,
          this.stepSoundCooldownBySlot[slot] - deltaMs
        );
      }
      if (this.pebbleCooldownBySlot[slot] > 0) {
        this.pebbleCooldownBySlot[slot] = Math.max(
          0,
          this.pebbleCooldownBySlot[slot] - deltaMs
        );
      }
      if (this.attackCooldownBySlot[slot] > 0) {
        this.attackCooldownBySlot[slot] = Math.max(
          0,
          this.attackCooldownBySlot[slot] - deltaMs
        );
      }
    }

    // Periodic movement footstep / splash / metal grate sounds
    this.emitPeriodicLocomotionSounds();

    // 1. Optional pressure plates & door (where a room includes one)
    const plateADef = this.room.plates[0];
    const plateBDef = this.room.plates[1];
    this.plateA = plateADef
      ? this.players.some((p) => p.connected && this.isOnPlate(p, plateADef))
      : false;
    this.plateB = plateBDef
      ? this.players.some((p) => p.connected && this.isOnPlate(p, plateBDef))
      : false;
    if (
      this.room.door &&
      plateADef &&
      plateBDef &&
      this.plateA &&
      this.plateB &&
      !this.doorOpen
    ) {
      this.doorOpen = true;
      this.unlockedPassages.add(`door:${this.roomId}`);
      this.worldChanges.add(`door_opened:${this.roomId}`);
    }

    // 2. Checkpoints & Shelter activation tracking
    for (const cp of this.room.checkpoints) {
      if (cp.id === this.activeCheckpointId) {
        continue;
      }
      const touched = this.players.some(
        (p) =>
          p.connected &&
          Math.abs(p.x - cp.x) <= 44 &&
          Math.abs(p.y - cp.y) <= 54
      );
      if (touched) {
        this.activeCheckpointId = cp.id;
        activatedCheckpoint = cp.id;
        this.lastActivatedCheckpointTarget = {
          roomId: this.roomId,
          checkpointId: cp.id,
          spawnA: { ...cp.spawnA },
          spawnB: { ...cp.spawnB },
        };
        if (this.room.isShelter) {
          this.activatedShelters.add(this.room.regionId);
          this.worldChanges.add(`shelter_lit:${this.room.regionId}`);
        }
      }
    }

    // 3. Secret paths
    for (const secret of this.room.secretPaths) {
      if (this.discoveredSecrets.has(secret.id)) {
        continue;
      }
      const entered = this.players.some(
        (p) =>
          p.connected &&
          p.x >= secret.x &&
          p.x <= secret.x + secret.width &&
          p.y >= secret.y &&
          p.y <= secret.y + secret.height + 24
      );
      if (entered) {
        this.discoveredSecrets.add(secret.id);
        this.globalDiscoveredSecrets.add(secret.id);
        this.worldChanges.add(`secret:${secret.id}`);
        discoveredSecret = secret.id;
      }
    }

    // 4. Step THE LISTENER AI
    if (this.listener) {
      const listenerStep = this.listener.step(
        deltaMs,
        this.players.map((p) => ({
          sessionId: p.sessionId,
          connected: p.connected,
          x: p.x,
          y: p.y,
          isHidden: p.isHidden,
          isSilent: p.isCrawling || Math.abs(p.vx) < 25,
        }))
      );
      for (const sid of listenerStep.struckSessionIds) {
        const target = this.players.find((p) => p.sessionId === sid);
        if (target && this.hurtCooldownBySlot[target.slot] <= 0) {
          this.hurtCooldownBySlot[target.slot] = 1500;
          const res = this.applyTeamDamage(
            target,
            2,
            "listener",
            undefined,
            hurtPlayers
          );
          if (res.transition) {
            transitionedTo = res.transition;
          }
          if (res.restored) {
            break;
          }
        }
      }
    }

    // 5. Authoritative Sentinel patrols & contact hits
    const enemyTransition = this.updateEnemies(deltaMs, dt, hurtPlayers);
    if (enemyTransition && !transitionedTo) {
      transitionedTo = enemyTransition;
    }

    // 6. Environmental Hazards
    const hazardTransition = this.updateHazards(hurtPlayers);
    if (hazardTransition && !transitionedTo) {
      transitionedTo = hazardTransition;
    }

    // 7. Final demo completion check (Room 11 Horizon Summit Overlook) & Multi-way Transitions
    const exitTransition = this.room.transitions.find((t) => t.id === "exit_portal");
    if (this.room.order === 11) {
      const bothAtHorizon = this.players.every(
        (p) => p.connected && Math.abs(p.x - 2240) <= 130 && Math.abs(p.y - 560) <= 95
      );
      if (bothAtHorizon) {
        this.expeditionComplete = true;
      }
    }

    for (const p of this.players) {
      p.atExitGate = Boolean(
        exitTransition &&
          p.connected &&
          this.isTransitionUnlocked(exitTransition) &&
          this.isInsideTransition(p, exitTransition)
      );
    }

    if (!transitionedTo && this.transitionLockMs <= 0) {
      for (const transition of this.room.transitions) {
        if (!this.isTransitionUnlocked(transition)) {
          continue;
        }
        const bothInZone = this.players.every(
          (p) => p.connected && this.isInsideTransition(p, transition)
        );
        if (bothInZone) {
          this.exploredTransitions.add(`${this.roomId}:${transition.id}`);
          transitionedTo = this.loadRoom(
            transition.targetRoomId,
            transition.targetSpawnKey
          );
          break;
        }
      }
    }

    const soundWaves = this.pendingSoundWaves;
    this.pendingSoundWaves = [];

    // Authoritative co-op Ash-Kip head-pat coordination when both players are safely idle & nearby
    const headPatEvent = this.evaluateCoopHeadPat(deltaMs);

    const snapshot = this.buildSnapshot();
    for (const p of this.players) {
      p.justJumped = false;
      p.justLanded = false;
    }

    return {
      snapshot,
      hurtPlayers,
      soundWaves,
      activatedCheckpoint,
      discoveredSecret,
      headPatEvent,
      transitionedTo,
    };
  }

  private evaluateCoopHeadPat(deltaMs: number): {
    ashSessionId: string;
    frostSessionId: string;
    ashFacing: -1 | 1;
    frostFacing: -1 | 1;
    frostX: number;
    frostY: number;
  } | null {
    const dt = Math.min(deltaMs, 100);
    if (this.headPatCooldownMs > 0) {
      this.headPatCooldownMs = Math.max(0, this.headPatCooldownMs - dt);
    }

    const pA = this.players.find((p) => p.characterId === "character_a" && p.connected);
    const pB = this.players.find((p) => p.characterId === "character_b" && p.connected);
    if (!pA || !pB || !pA.sessionId || !pB.sessionId) {
      this.headPatDwellMs = 0;
      return null;
    }

    const listenerState = this.listener?.getSnapshot().state;
    const worldSafe = listenerState !== "chasing" && listenerState !== "attacking";
    const isBusy = (p: SyncedPlayerState) =>
      p.isClimbing ||
      p.isCrawling ||
      p.isSwimming ||
      p.animState === "hurt" ||
      p.animState === "interaction" ||
      p.animState.startsWith("attack_");
    const isStill = (p: SyncedPlayerState) =>
      p.isGrounded && Math.abs(p.vx) < 12 && Math.abs(p.vy) < 20;

    if (
      !worldSafe ||
      !isStill(pA) ||
      !isStill(pB) ||
      isBusy(pA) ||
      isBusy(pB) ||
      Math.abs(pA.x - pB.x) > 88 ||
      Math.abs(pA.y - pB.y) > 30
    ) {
      this.headPatDwellMs = 0;
      return null;
    }

    if (this.headPatCooldownMs > 0) {
      return null;
    }

    this.headPatDwellMs += dt;
    if (this.headPatDwellMs < 1800) {
      return null;
    }

    this.headPatDwellMs = 0;
    this.headPatCooldownMs = 12000;
    const ashFacing: -1 | 1 = pB.x >= pA.x ? 1 : -1;
    const frostFacing: -1 | 1 = pA.x >= pB.x ? 1 : -1;
    return {
      ashSessionId: pA.sessionId,
      frostSessionId: pB.sessionId,
      ashFacing,
      frostFacing,
      frostX: pB.x,
      frostY: pB.y,
    };
  }

  consumePendingRestoreNotice(): string | null {
    const n = this.pendingTeamRestoreNotice;
    this.pendingTeamRestoreNotice = null;
    return n;
  }

  buildSnapshot(): WorldSnapshot {
    const activeCp = this.room.checkpoints.find(
      (cp) => cp.id === this.activeCheckpointId
    );
    const defaultSpawn = this.room.spawns.default;

    return {
      serverTime: Date.now(),
      roomId: this.roomId,
      regionId: this.room.regionId,
      roomOrder: this.room.order,
      roomTitle: this.room.title,
      players: [{ ...this.players[0] }, { ...this.players[1] }],
      plates: {
        plateA: this.plateA,
        plateB: this.plateB,
      },
      doorOpen: this.doorOpen,
      crystalActive: this.crystalCooldownMs <= 0,
      activeCheckpointId: this.activeCheckpointId,
      checkpointPos: activeCp
        ? { spawnA: activeCp.spawnA, spawnB: activeCp.spawnB }
        : defaultSpawn,
      discoveredSecrets: Array.from(this.discoveredSecrets),
      worldState: {
        discoveredRegions: Array.from(this.discoveredRegions),
        exploredTransitions: Array.from(this.exploredTransitions),
        activatedLevers: Array.from(this.activatedLevers),
        openedShortcuts: Array.from(this.openedShortcuts),
        unlockedPassages: Array.from(this.unlockedPassages),
        activatedShelters: Array.from(this.activatedShelters),
        discoveredSecrets: Array.from(this.globalDiscoveredSecrets),
        worldChanges: Array.from(this.worldChanges),
      },
      enemies: this.enemies.map((e) => ({ ...e })),
      listener: this.listener ? this.listener.getSnapshot() : null,
      sharedHealth: {
        currentHalfHearts: this.sharedHalfHearts,
        maxHalfHearts: MAX_SHARED_HALF_HEARTS,
        invulnerable: this.devInvulnerable,
      },
      echoMeter: {
        current: this.echoMeter,
        max: MAX_ECHO_METER,
        echoThreadUnlocked: this.echoThreadUnlocked,
      },
      trainingTarget: this.room.trainingTarget
        ? {
            id: this.room.trainingTarget.id,
            x: this.room.trainingTarget.x,
            y: this.room.trainingTarget.y,
            hits: this.trainingTargetHits,
            lastHitTime: this.lastTrainingTargetHitTime,
          }
        : null,
      expeditionComplete: this.expeditionComplete,
    };
  }

  private hasWorldFlag(flagId: string): boolean {
    return (
      this.activatedLevers.has(flagId) ||
      this.openedShortcuts.has(flagId) ||
      this.unlockedPassages.has(flagId)
    );
  }

  private isTransitionUnlocked(t: {
    requiresDoor: boolean;
    requiredFlag?: string;
  }): boolean {
    if (t.requiresDoor && !this.doorOpen) {
      return false;
    }
    if (t.requiredFlag && !this.hasWorldFlag(t.requiredFlag)) {
      return false;
    }
    return true;
  }

  private emitPeriodicLocomotionSounds(): void {
    for (const p of this.players) {
      if (!p.connected || this.stepSoundCooldownBySlot[p.slot] > 0) {
        continue;
      }

      const speed = Math.abs(p.vx);
      const onMetal = this.isInsideAnyZone(p.x, p.y, this.room.metalZones);
      const inWater =
        p.isSwimming || this.isInsideAnyZone(p.x, p.y - 10, this.room.waterZones);

      if (inWater && speed >= 35) {
        this.stepSoundCooldownBySlot[p.slot] = 320;
        this.emitSoundStimulus(p.x, p.y, 0.56, 340, "splash", p.sessionId ?? undefined);
        continue;
      }

      if (!p.isGrounded || p.isCrawling) {
        continue;
      }

      if (speed >= 190) {
        this.stepSoundCooldownBySlot[p.slot] = 220;
        this.emitSoundStimulus(
          p.x,
          p.y,
          onMetal ? 0.86 : 0.52,
          onMetal ? 460 : 285,
          onMetal ? "metal" : "run",
          p.sessionId ?? undefined
        );
      } else if (speed >= 25) {
        this.stepSoundCooldownBySlot[p.slot] = 340;
        this.emitSoundStimulus(
          p.x,
          p.y,
          onMetal ? 0.48 : 0.18,
          onMetal ? 290 : 120,
          onMetal ? "metal" : "footstep",
          p.sessionId ?? undefined
        );
      }
    }
  }

  private emitSoundStimulus(
    x: number,
    y: number,
    intensity: number,
    radius: number,
    kind: SoundKind,
    sourceSessionId?: string
  ): void {
    this.listener?.receiveSound({
      x,
      y,
      intensity,
      radius,
      kind,
      sourceSessionId,
    });
    this.pendingSoundWaves.push({ x, y, radius, intensity, kind });
  }

  private loadRoom(
    targetRoomId: string,
    spawnKey: string
  ): {
    roomId: string;
    roomTitle: string;
    spawnKey: string;
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
    transitionSeq: number;
  } {
    this.roomMemory.set(this.roomId, {
      doorOpen: this.doorOpen,
      activeCheckpointId: this.activeCheckpointId,
      discoveredSecrets: new Set(this.discoveredSecrets),
    });

    this.roomId = targetRoomId;
    this.room = getRoomBlueprint(targetRoomId);
    this.discoveredRegions.add(this.room.regionId);
    const restored = this.roomMemory.get(targetRoomId);

    this.plateA = false;
    this.plateB = false;
    this.doorOpen = restored?.doorOpen ?? false;
    this.activeCheckpointId = restored?.activeCheckpointId ?? null;
    this.discoveredSecrets = new Set(restored?.discoveredSecrets ?? []);
    this.crystalCooldownMs = 0;
    this.expeditionComplete = false;
    this.transitionLockMs = 1300;
    this.transitionSeq += 1;

    const spawn = this.room.spawns[spawnKey] ?? this.room.spawns.default;

    this.players[0].x = spawn.spawnA.x;
    this.players[0].y = spawn.spawnA.y;
    this.players[0].vx = 0;
    this.players[0].vy = 0;
    this.players[0].isHidden = false;
    this.players[0].atExitGate = false;

    this.players[1].x = spawn.spawnB.x;
    this.players[1].y = spawn.spawnB.y;
    this.players[1].vx = 0;
    this.players[1].vy = 0;
    this.players[1].isHidden = false;
    this.players[1].atExitGate = false;

    this.enemies = this.createEnemiesForRoom(this.room);
    this.listener = this.room.listener ? new ListenerAI(this.room.listener) : null;
    this.npcDialogueIndex = 0;

    return {
      roomId: this.roomId,
      roomTitle: this.room.title,
      spawnKey,
      spawnA: spawn.spawnA,
      spawnB: spawn.spawnB,
      transitionSeq: this.transitionSeq,
    };
  }

  private applyTeamDamage(
    target: SyncedPlayerState,
    halfHeartsCost: number,
    source: string,
    respawn: { x: number; y: number } | undefined,
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number } }>
  ): {
    restored: boolean;
    transition: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    } | null;
  } {
    if (!target.sessionId) {
      return { restored: false, transition: null };
    }
    if (this.devInvulnerable) {
      hurtPlayers.push({ sessionId: target.sessionId, source, respawn });
      return { restored: false, transition: null };
    }

    this.sharedHalfHearts = Math.max(0, this.sharedHalfHearts - halfHeartsCost);
    if (this.sharedHalfHearts > 0) {
      hurtPlayers.push({ sessionId: target.sessionId, source, respawn });
      return { restored: false, transition: null };
    }

    // Shared team health depleted: restore full 5 hearts & return both players to last activated checkpoint
    this.sharedHalfHearts = MAX_SHARED_HALF_HEARTS;
    this.hurtCooldownBySlot[1] = 1400;
    this.hurtCooldownBySlot[2] = 1400;
    this.pendingTeamRestoreNotice =
      "Team Health Depleted — Returned Together to Sanctuary Checkpoint";

    const saved = this.lastActivatedCheckpointTarget;
    if (saved && saved.roomId !== this.roomId) {
      const tr = this.loadRoom(saved.roomId, "default");
      this.activeCheckpointId = saved.checkpointId;
      this.players[0].x = saved.spawnA.x;
      this.players[0].y = saved.spawnA.y;
      this.players[1].x = saved.spawnB.x;
      this.players[1].y = saved.spawnB.y;
      tr.spawnA = { ...saved.spawnA };
      tr.spawnB = { ...saved.spawnB };
      return { restored: true, transition: tr };
    }

    const activeCp = this.room.checkpoints.find(
      (cp) => cp.id === this.activeCheckpointId
    );
    const cpPair = saved && saved.roomId === this.roomId
      ? { spawnA: saved.spawnA, spawnB: saved.spawnB }
      : activeCp
      ? { spawnA: activeCp.spawnA, spawnB: activeCp.spawnB }
      : this.room.spawns.default;

    for (const p of this.players) {
      const pt = p.slot === 1 ? cpPair.spawnA : cpPair.spawnB;
      p.x = pt.x;
      p.y = pt.y;
      p.vx = 0;
      p.vy = 0;
      if (p.sessionId) {
        hurtPlayers.push({ sessionId: p.sessionId, source, respawn: pt });
      }
    }
    return { restored: true, transition: null };
  }

  private updateEnemies(
    deltaMs: number,
    dt: number,
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number } }>
  ): {
    roomId: string;
    roomTitle: string;
    spawnKey: string;
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
    transitionSeq: number;
  } | null {
    let teamResetTransition: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    } | null = null;
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemy = this.enemies[i];
      const def = this.room.enemies[i];
      if (!def) {
        continue;
      }

      if (enemy.mode === "stunned") {
        enemy.stunRemainingMs = Math.max(0, enemy.stunRemainingMs - deltaMs);
        if (enemy.stunRemainingMs === 0) {
          enemy.mode = "patrol";
        }
        continue;
      }

      const nearPlayer = this.players.some(
        (p) =>
          p.connected &&
          !p.isHidden &&
          Math.hypot(p.x - enemy.x, p.y - 24 - enemy.y) < 210
      );
      enemy.mode = nearPlayer ? "alert" : "patrol";

      const speed = def.speed * (enemy.mode === "alert" ? 1.3 : 1);
      enemy.vx = enemy.facing * speed;
      enemy.x += enemy.vx * dt;

      if (enemy.x <= def.minX) {
        enemy.x = def.minX;
        enemy.facing = 1;
      } else if (enemy.x >= def.maxX) {
        enemy.x = def.maxX;
        enemy.facing = -1;
      }

      for (const p of this.players) {
        if (
          !p.connected ||
          p.isHidden ||
          !p.sessionId ||
          this.hurtCooldownBySlot[p.slot] > 0
        ) {
          continue;
        }
        const dist = Math.hypot(p.x - enemy.x, p.y - 24 - enemy.y);
        if (dist <= def.hitRadius) {
          this.hurtCooldownBySlot[p.slot] = 1400;
          const res = this.applyTeamDamage(p, 1, "sentinel", undefined, hurtPlayers);
          if (res.restored) {
            return res.transition;
          }
        }
      }
    }
    return teamResetTransition;
  }

  private updateHazards(
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number } }>
  ): {
    roomId: string;
    roomTitle: string;
    spawnKey: string;
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
    transitionSeq: number;
  } | null {
    const activeCp = this.room.checkpoints.find(
      (cp) => cp.id === this.activeCheckpointId
    );
    const fallbackSpawn = this.room.spawns.default;
    let teamResetTransition: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    } | null = null;

    for (const hazard of this.room.hazards) {
      for (const p of this.players) {
        if (!p.connected || !p.sessionId || this.hurtCooldownBySlot[p.slot] > 0) {
          continue;
        }
        const inside =
          p.x >= hazard.x &&
          p.x <= hazard.x + hazard.width &&
          p.y >= hazard.y &&
          p.y <= hazard.y + hazard.height + 16;

        if (inside) {
          this.hurtCooldownBySlot[p.slot] = 1400;
          const respawn = activeCp
            ? p.slot === 1
              ? activeCp.spawnA
              : activeCp.spawnB
            : p.slot === 1
            ? fallbackSpawn.spawnA
            : fallbackSpawn.spawnB;
          const res = this.applyTeamDamage(p, 1, hazard.kind, respawn, hurtPlayers);
          if (res.restored) {
            return res.transition;
          }
        }
      }
    }
    return teamResetTransition;
  }

  private isInsideAnyZone(x: number, y: number, zones: ZoneDef[]): boolean {
    return zones.some(
      (z) => x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height
    );
  }

  private isInsideTransition(
    p: SyncedPlayerState,
    t: { x: number; y: number; width: number; height: number }
  ): boolean {
    return (
      Math.abs(p.x - t.x) <= t.width * 0.65 &&
      p.y >= t.y &&
      p.y <= t.y + t.height + 24
    );
  }

  private isOnPlate(
    player: SyncedPlayerState,
    plate: { x: number; y: number; width: number; height: number }
  ): boolean {
    const halfW = plate.width * 0.55;
    return (
      Math.abs(player.x - plate.x) <= halfW &&
      Math.abs(player.y - (plate.y + plate.height)) <= 28
    );
  }

  private createEnemiesForRoom(room: ServerRoomBlueprint): SyncedEnemyState[] {
    return room.enemies.map((def: EnemySpawnDef) => ({
      id: def.id,
      x: def.startX,
      y: def.y,
      vx: def.speed,
      facing: 1,
      mode: "patrol",
      stunRemainingMs: 0,
    }));
  }

  private createInitialPlayer(
    slot: 1 | 2,
    sessionId: string | null,
    characterId: "character_a" | "character_b",
    spawn: { x: number; y: number }
  ): SyncedPlayerState {
    return {
      slot,
      sessionId,
      characterId,
      connected: Boolean(sessionId),
      reconnecting: false,
      x: spawn.x,
      y: spawn.y,
      vx: 0,
      vy: 0,
      facing: 1,
      isGrounded: true,
      isCrawling: false,
      isClimbing: false,
      isSwimming: false,
      isHidden: false,
      justJumped: false,
      justLanded: false,
      landingSpeed: 0,
      animState: "idle",
      atExitGate: false,
    };
  }
}
