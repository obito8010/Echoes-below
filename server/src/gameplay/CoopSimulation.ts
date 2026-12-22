import {
  computeEchoClawHitbox,
  rectsOverlap,
  type EchoClawDirection,
} from "./EchoClawCombat.js";
import {
  CORRUPTED_KIP_BOSS_ID,
  CORRUPTED_KIP_DEFEATED_FLAG,
  CORRUPTED_KIP_REWARD_SHARDS,
  CORRUPTED_KIP_REWARDED_FLAG,
  CorruptedKipBossAI,
  type SyncedBossState,
} from "./CorruptedKipBoss.js";
import {
  KING_KIP_BOSS_ID,
  KING_KIP_DEFEATED_FLAG,
  KING_KIP_REWARD_SHARDS,
  KING_KIP_REWARDED_FLAG,
  KingKipBossAI,
} from "./KingKipBoss.js";
import {
  ListenerAI,
  type SoundKind,
  type SyncedListenerSnapshot,
} from "./ListenerAI.js";
import { findServerShopItem } from "./ShopRegistry.js";
import { WORLD_REGION_GRAPH, type WorldRegionId } from "./WorldGraph.js";
import {
  getRoomBlueprint,
  WORLD_ROOMS,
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
  roomId?: string;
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
  species: "sentinel" | "pebble_tumbler" | "lantern_mite";
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  mode: "patrol" | "alert" | "stunned";
  stunRemainingMs: number;
  hp: number;
  maxHp: number;
  animState: string;
  hitSeq: number;
  flashActive: boolean;
  stateTimerMs: number;
  hitInvulnMs: number;
  rollDistance: number;
  baseY: number;
  dashVx: number;
  dashVy: number;
  attackCooldownMs: number;
  stompSeq?: number;
  defeated: boolean;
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
  collectedShards: string[];
  worldChanges: string[];
};

export type EchoResonanceFeedbackKind =
  | "amber_armed"
  | "cyan_armed"
  | "solved"
  | "missed"
  | "wrong_character";

export type DroppedShardState = {
  id: string;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
  pickupGraceMs?: number;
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
  droppedShards?: DroppedShardState[];
  enemies: SyncedEnemyState[];
  boss?: SyncedBossState | null;
  bossArenaLocked?: boolean;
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
  trainingTargets?: Array<{
    id: string;
    characterId?: "character_a" | "character_b";
    x: number;
    y: number;
    hits: number;
    lastHitTime: number;
  }>;
  echoResonance?: {
    solved: boolean;
    amberArmedMs: number;
    cyanArmedMs: number;
    syncWindowMs: number;
    amberX: number;
    amberY: number;
    cyanX: number;
    cyanY: number;
    centerX: number;
    centerY: number;
    lastFeedback: EchoResonanceFeedbackKind | null;
    feedbackSeq: number;
  } | null;
  shopState?: {
    availableShards: number;
    totalShardsCollected: number;
    spentShards: number;
    purchasedIds: string[];
    equippedWeaponStyle?: "claw" | "echo_sword" | "echo_dagger";
  };
  trapSync?: {
    simTimeMs: number;
    fallingStates: Record<string, { state: "solid" | "shaking" | "fallen"; timerMs: number }>;
    timedFlags: Record<string, number>;
  };
  expeditionComplete: boolean;
};

export type EchoClawHitResult = {
  targetId: string;
  kind:
    | "training_target"
    | "sentinel"
    | "shortcut"
    | "resonance_amber"
    | "resonance_cyan"
    | "gear_switch";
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
  private roomBoss: CorruptedKipBossAI | KingKipBossAI | null = null;

  private createBossForRoom(roomId: string): CorruptedKipBossAI | KingKipBossAI | null {
    if (roomId === "room_04") {
      return new CorruptedKipBossAI(this.hasWorldFlag(CORRUPTED_KIP_DEFEATED_FLAG));
    }
    if (roomId === "room_06") {
      return new KingKipBossAI(this.hasWorldFlag(KING_KIP_DEFEATED_FLAG));
    }
    return null;
  }
  private listener: ListenerAI | null = null;
  private expeditionComplete = false;

  private transitionLockMs = 0;
  private transitionSeq = 0;
  private hurtCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private stompCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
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
  private readonly trainingHitsById = new Map<string, { hits: number; lastHitTime: number }>();
  private resonanceAmberRemainingMs = 0;
  private resonanceCyanRemainingMs = 0;
  private resonanceFeedback: EchoResonanceFeedbackKind | null = null;
  private resonanceFeedbackSeq = 0;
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
  private readonly collectedShards = new Set<string>();
  private totalShardsCurrency = 0;
  private readonly purchasedShopItems = new Set<string>();
  private equippedWeaponStyle: "claw" | "echo_sword" | "echo_dagger" = "claw";

  private getMaxHalfHearts(): number {
    return this.purchasedShopItems.has("heart_container") ? 12 : MAX_SHARED_HALF_HEARTS;
  }
  private spentEchoShards = 0;
  private readonly worldChanges = new Set<string>();
  private roomSimTimeMs = 0;
  private readonly fallingStates = new Map<string, { state: "solid" | "shaking" | "fallen"; timerMs: number }>();
  private readonly timedFlags = new Map<string, number>();
  private roomDroppedShards: DroppedShardState[] = [];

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
    this.roomBoss = this.createBossForRoom(this.roomId);
    this.listener = this.room.listener ? new ListenerAI(this.room.listener) : null;
    this.npcDialogueIndex = 0;
    this.roomSimTimeMs = 0;
    this.fallingStates.clear();
    this.timedFlags.clear();
    this.roomDroppedShards = [];
  }

  getRoomId(): string {
    return this.roomId;
  }

  restoreDiscovery(
    regions: unknown,
    transitions: unknown,
    shelters: unknown
  ): boolean {
    let changed = false;
    if (Array.isArray(regions)) {
      for (const r of regions) {
        if (
          typeof r === "string" &&
          r in WORLD_REGION_GRAPH &&
          !this.discoveredRegions.has(r)
        ) {
          this.discoveredRegions.add(r);
          changed = true;
        }
      }
    }
    if (Array.isArray(transitions)) {
      for (const t of transitions) {
        if (typeof t !== "string" || this.exploredTransitions.has(t)) {
          continue;
        }
        const [rId, tId] = t.split(":");
        const room = rId ? WORLD_ROOMS[rId] : undefined;
        if (room && room.transitions.some((tr) => tr.id === tId)) {
          this.exploredTransitions.add(t);
          changed = true;
        }
      }
    }
    if (Array.isArray(shelters)) {
      for (const s of shelters) {
        if (
          typeof s === "string" &&
          WORLD_REGION_GRAPH[s as WorldRegionId]?.isShelter &&
          !this.activatedShelters.has(s)
        ) {
          this.activatedShelters.add(s);
          changed = true;
        }
      }
    }
    return changed;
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

    const activeStyle =
      this.equippedWeaponStyle === "echo_sword" && this.purchasedShopItems.has("echo_sword")
        ? "echo_sword"
        : this.equippedWeaponStyle === "echo_dagger" && this.purchasedShopItems.has("echo_dagger")
          ? "echo_dagger"
          : "claw";
    const hasAmplifier = this.purchasedShopItems.has("echo_amplifier");

    this.attackCooldownBySlot[player.slot] =
      activeStyle === "echo_dagger" ? 165 : activeStyle === "echo_sword" ? 290 : 260;
    this.attackSwingSeq += 1;
    const swingId = this.attackSwingSeq;
    const baseHitbox = computeEchoClawHitbox(
      player.x,
      player.y,
      direction,
      player.facing
    );
    const styleScale = activeStyle === "echo_sword" ? 1.18 : activeStyle === "echo_dagger" ? 0.82 : 1.0;
    const ampScale = hasAmplifier ? 1.18 : 1.0;
    const reachScale = styleScale * ampScale;
    const hCx = baseHitbox.left + baseHitbox.width * 0.5;
    const hCy = baseHitbox.top + baseHitbox.height * 0.5;
    const hitbox = {
      left: hCx - (baseHitbox.width * reachScale) * 0.5,
      top: hCy - (baseHitbox.height * reachScale) * 0.5,
      width: baseHitbox.width * reachScale,
      height: baseHitbox.height * reachScale,
    };
    const hits: EchoClawHitResult[] = [];
    let shortcutOpenedNotice: string | undefined;

    // 1. Check Sanctuary Combat Training Targets (never friendly fire, never self hit)
    const trainingList =
      this.room.trainingTargets ??
      (this.room.trainingTarget ? [this.room.trainingTarget] : []);
    for (const dummy of trainingList) {
      if (this.hitSwingsByTarget.get(dummy.id) === swingId) {
        continue;
      }
      const dummyBox = {
        left: dummy.x - 28,
        top: dummy.y - 74,
        width: 56,
        height: 74,
      };
      if (rectsOverlap(hitbox, dummyBox)) {
        this.hitSwingsByTarget.set(dummy.id, swingId);
        const now = Date.now();
        const prev = this.trainingHitsById.get(dummy.id) ?? { hits: 0, lastHitTime: 0 };
        this.trainingHitsById.set(dummy.id, { hits: prev.hits + 1, lastHitTime: now });
        this.trainingTargetHits += 1;
        this.lastTrainingTargetHitTime = now;
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 12);
        hits.push({
          targetId: dummy.id,
          kind: "training_target",
          x: dummy.x,
          y: dummy.y - 36,
        });
      }
    }

    // 1b. Check Optional Echo Resonance Co-op Crystals (synchronized Ash-Kip Amber + Frost-Kip Cyan strike)
    const resonance = this.room.echoResonancePuzzle;
    if (resonance && !this.hasWorldFlag(resonance.flagId)) {
      const amber = resonance.amberCrystal;
      const cyan = resonance.cyanCrystal;
      const amberBox = { left: amber.x - 32, top: amber.y - 78, width: 64, height: 78 };
      const cyanBox = { left: cyan.x - 32, top: cyan.y - 78, width: 64, height: 78 };

      if (
        this.hitSwingsByTarget.get(amber.id) !== swingId &&
        rectsOverlap(hitbox, amberBox)
      ) {
        this.hitSwingsByTarget.set(amber.id, swingId);
        if (player.characterId === "character_a") {
          hits.push({
            targetId: amber.id,
            kind: "resonance_amber",
            x: amber.x,
            y: amber.y - 38,
          });
          this.resonanceAmberRemainingMs = resonance.syncWindowMs;
          if (this.resonanceCyanRemainingMs > 0) {
            this.resonanceAmberRemainingMs = 0;
            this.resonanceCyanRemainingMs = 0;
            this.resonanceFeedback = "solved";
            this.resonanceFeedbackSeq += 1;
            this.openedShortcuts.add(resonance.flagId);
            this.unlockedPassages.add(resonance.flagId);
            this.worldChanges.add(`resonance:${resonance.flagId}`);
            this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 35);
            this.sharedHalfHearts = this.getMaxHalfHearts();
            shortcutOpenedNotice =
              "ECHO RESONANCE AWAKENED! Sanctuary Relic Vault Unsealed (+35 Echo & Restored)";
          } else {
            this.resonanceFeedback = "amber_armed";
            this.resonanceFeedbackSeq += 1;
          }
        } else {
          this.resonanceFeedback = "wrong_character";
          this.resonanceFeedbackSeq += 1;
          shortcutOpenedNotice = "Amber Crystal answers Ash-Kip's Echo Claw!";
        }
      }

      if (
        !this.hasWorldFlag(resonance.flagId) &&
        this.hitSwingsByTarget.get(cyan.id) !== swingId &&
        rectsOverlap(hitbox, cyanBox)
      ) {
        this.hitSwingsByTarget.set(cyan.id, swingId);
        if (player.characterId === "character_b") {
          hits.push({
            targetId: cyan.id,
            kind: "resonance_cyan",
            x: cyan.x,
            y: cyan.y - 38,
          });
          this.resonanceCyanRemainingMs = resonance.syncWindowMs;
          if (this.resonanceAmberRemainingMs > 0) {
            this.resonanceAmberRemainingMs = 0;
            this.resonanceCyanRemainingMs = 0;
            this.resonanceFeedback = "solved";
            this.resonanceFeedbackSeq += 1;
            this.openedShortcuts.add(resonance.flagId);
            this.unlockedPassages.add(resonance.flagId);
            this.worldChanges.add(`resonance:${resonance.flagId}`);
            this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 35);
            this.sharedHalfHearts = this.getMaxHalfHearts();
            shortcutOpenedNotice =
              "ECHO RESONANCE AWAKENED! Sanctuary Relic Vault Unsealed (+35 Echo & Restored)";
          } else {
            this.resonanceFeedback = "cyan_armed";
            this.resonanceFeedbackSeq += 1;
          }
        } else {
          this.resonanceFeedback = "wrong_character";
          this.resonanceFeedbackSeq += 1;
          shortcutOpenedNotice = "Cyan Crystal answers Frost-Kip's Echo Claw!";
        }
      }
    }

    // 2. Check Sentinels, Pebble Tumblers & Lantern Mites (once per swing + invuln + wall occlusion)
    for (let i = 0; i < this.enemies.length; i += 1) {
      const enemy = this.enemies[i];
      const def = this.room.enemies[i];
      if (enemy.defeated || enemy.hitInvulnMs > 0 || this.hitSwingsByTarget.get(enemy.id) === swingId) {
        continue;
      }
      const isGround = enemy.species === "pebble_tumbler";
      const isMite = enemy.species === "lantern_mite";
      const enemyCenterY = isGround ? enemy.y - 46 : enemy.y;
      const boxW = isGround ? 96 : isMite ? 80 : 60;
      const boxH = isGround ? 92 : isMite ? 80 : 56;
      const enemyBox = {
        left: enemy.x - boxW / 2,
        top: enemyCenterY - boxH / 2,
        width: boxW,
        height: boxH,
      };
      if (
        rectsOverlap(hitbox, enemyBox) &&
        !this.isSegmentBlockedBySolid(player.x, player.y - 24, enemy.x, enemyCenterY)
      ) {
        this.hitSwingsByTarget.set(enemy.id, swingId);
        enemy.hitSeq += 1;
        enemy.hitInvulnMs = activeStyle === "echo_dagger" ? 200 : 280;
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + (hasAmplifier ? 26 : 18));

        if (enemy.maxHp > 0) {
          const dmg = activeStyle === "echo_sword" ? 2 : 1;
          enemy.hp = Math.max(0, enemy.hp - dmg);
          if (enemy.hp <= 0) {
            enemy.defeated = true;
            enemy.mode = "stunned";
            enemy.animState = "defeated";
            enemy.vx = 0;
            enemy.vy = 0;
            enemy.flashActive = false;
            this.spawnEnemyEchoShardDrops(enemy, def);
          } else {
            enemy.mode = "stunned";
            enemy.animState = "hurt";
            enemy.stunRemainingMs =
              enemy.species === "pebble_tumbler" ? (enemy.hp === 1 ? 620 : 420) : 440;
            enemy.vx = 0;
            enemy.vy = 0;
            enemy.flashActive = false;
            if (def) {
              const kbDir = enemy.x >= player.x ? 1 : -1;
              enemy.x = Math.max(def.minX, Math.min(def.maxX, enemy.x + kbDir * 14));
            }
          }
        } else {
          enemy.mode = "stunned";
          enemy.stunRemainingMs = Math.max(enemy.stunRemainingMs, 1800);
          enemy.vx = 0;
        }
        hits.push({
          targetId: enemy.id,
          kind: "sentinel",
          x: enemy.x,
          y: enemyCenterY,
        });
      }
    }

    // 2b. Check Room Boss (Stage 04 Corrupted Kip or Stage 05 Final Boss King Kip)
    if (this.roomBoss) {
      const bossId = this.roomBoss instanceof KingKipBossAI ? KING_KIP_BOSS_ID : CORRUPTED_KIP_BOSS_ID;
      if (
        this.roomBoss.canTakeDamage() &&
        this.hitSwingsByTarget.get(bossId) !== swingId
      ) {
        const bossBox = this.roomBoss.getHitbox();
        const bossCy = bossBox.top + bossBox.height * 0.5;
        if (
          rectsOverlap(hitbox, bossBox) &&
          !this.isSegmentBlockedBySolid(player.x, player.y - 24, this.roomBoss.x, bossCy)
        ) {
          const dmg = (activeStyle === "echo_sword" ? 3 : 2) + (hasAmplifier ? 1 : 0);
          const hitRes = this.roomBoss.applyPlayerAttackHit(player.x, dmg);
          if (hitRes.accepted) {
            this.hitSwingsByTarget.set(bossId, swingId);
            this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + (hasAmplifier ? 24 : 16));
            hits.push({
              targetId: bossId,
              kind: "sentinel",
              x: this.roomBoss.x,
              y: bossCy,
            });
            if (hitRes.defeatedNow && this.roomBoss.consumeDefeatEvent()) {
              if (this.roomBoss instanceof KingKipBossAI) {
                this.openedShortcuts.add(KING_KIP_DEFEATED_FLAG);
                if (!this.openedShortcuts.has(KING_KIP_REWARDED_FLAG)) {
                  this.openedShortcuts.add(KING_KIP_REWARDED_FLAG);
                  this.totalShardsCurrency += KING_KIP_REWARD_SHARDS;
                  shortcutOpenedNotice = `KING KIP DEFEATED — The Shattered Canopy Is Freed! (+${KING_KIP_REWARD_SHARDS} Echo Shards)`;
                } else {
                  shortcutOpenedNotice = "KING KIP DEFEATED — Final Victory Achieved!";
                }
              } else {
                this.openedShortcuts.add(CORRUPTED_KIP_DEFEATED_FLAG);
                if (!this.openedShortcuts.has(CORRUPTED_KIP_REWARDED_FLAG)) {
                  this.openedShortcuts.add(CORRUPTED_KIP_REWARDED_FLAG);
                  this.totalShardsCurrency += CORRUPTED_KIP_REWARD_SHARDS;
                  shortcutOpenedNotice = `THE CORRUPTED KIP DEFEATED — Arena Purified! (+${CORRUPTED_KIP_REWARD_SHARDS} Echo Shards)`;
                } else {
                  shortcutOpenedNotice = "THE CORRUPTED KIP DEFEATED — Stage 05 Exit Unlocked!";
                }
              }
            }
          }
        }
      }

      // 2c. Check King Kip's summoned minions (Echo-Glider & Ember-Stalker)
      if (this.roomBoss instanceof KingKipBossAI && this.roomBoss.minions.length > 0) {
        const dmg = (activeStyle === "echo_sword" ? 3 : 2) + (hasAmplifier ? 1 : 0);
        for (const m of this.roomBoss.minions) {
          if (m.state === "defeated" || this.hitSwingsByTarget.get(m.id) === swingId) continue;
          const mBox = this.roomBoss.getMinionHitbox(m);
          if (rectsOverlap(hitbox, mBox)) {
            const mRes = this.roomBoss.applyMinionAttackHit(m.id, player.x, dmg);
            if (mRes.accepted) {
              this.hitSwingsByTarget.set(m.id, swingId);
              this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 12);
              hits.push({
                targetId: m.id,
                kind: "sentinel",
                x: mRes.x,
                y: mRes.y - 24,
              });
              if (mRes.killed) {
                this.totalShardsCurrency += 1;
              }
            }
          }
        }
      }
    }

    // 3. Breakable shortcut walls & root barriers (respects one-way side lock!)
    for (const wall of this.room.shortcutWalls) {
      if (
        wall.kind === "gate" ||
        wall.kind === "echo_bridge" ||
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

    // 4. Echo Claw Gear Switches (opens timed mechanism gates / pauses crushers)
    for (const gs of this.room.gearSwitches ?? []) {
      if (this.hitSwingsByTarget.get(gs.id) === swingId) {
        continue;
      }
      const gearBox = {
        left: gs.x - 36,
        top: gs.y - 68,
        width: 72,
        height: 68,
      };
      if (rectsOverlap(hitbox, gearBox)) {
        this.hitSwingsByTarget.set(gs.id, swingId);
        const dur = gs.timedDurationMs ?? 11000;
        this.timedFlags.set(gs.flagId, dur);
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 8);
        shortcutOpenedNotice = gs.notice;
        hits.push({
          targetId: gs.id,
          kind: "gear_switch",
          x: gs.x,
          y: gs.y - 36,
        });
      }
    }

    // 5. Breakable Shop Props (bottles, jars, crates, relic urn) with physical shard drops
    for (const prop of this.room.breakableProps ?? []) {
      const flag = `broken_prop:${prop.id}`;
      if (this.hasWorldFlag(flag) || this.hitSwingsByTarget.get(prop.id) === swingId) {
        continue;
      }
      const propBox = {
        left: prop.x - prop.width * 0.5,
        top: prop.y - prop.height,
        width: prop.width,
        height: prop.height,
      };
      if (rectsOverlap(hitbox, propBox)) {
        this.hitSwingsByTarget.set(prop.id, swingId);
        this.openedShortcuts.add(flag);
        this.worldChanges.add(flag);
        hits.push({
          targetId: prop.id,
          kind: "training_target",
          x: prop.x,
          y: prop.y - prop.height * 0.5,
        });
        for (let s = 0; s < prop.shardDrop; s += 1) {
          const dropId = `${prop.id}_drop_${s + 1}`;
          if (this.collectedShards.has(dropId)) continue;
          const offset = prop.shardDrop === 2 ? (s === 0 ? -24 : 24) : 14;
          const targetX = Math.max(80, Math.min(1200, prop.x + offset));
          const groundTop = this.findNearestGroundY(targetX, prop.y - 24);
          this.roomDroppedShards.push({
            id: dropId,
            x: targetX,
            y: groundTop - 18,
            spawnX: prop.x,
            spawnY: prop.y - 20,
            pickupGraceMs: 850,
          });
        }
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
    effect?:
      | "crystal_pulse"
      | "echo_nest_heal"
      | "npc_talk"
      | "shop_open"
      | "door_enter"
      | "lever_pulled"
      | "shortcut_opened";
    notice?: string;
    shopGreeting?: { npcName: string; greeting: string };
    transitionedTo?: {
      roomId: string;
      roomTitle: string;
      spawnKey: string;
      spawnA: { x: number; y: number };
      spawnB: { x: number; y: number };
      transitionSeq: number;
    };
  } {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return { accepted: false, reason: "Player not connected." };
    }

    // 0. Interact-triggered transitions (e.g. Sanctuary Shop Entrance & Exit doorways)
    for (const transition of this.room.transitions) {
      if (transition.triggerMode !== "interact" || !this.isTransitionUnlocked(transition)) {
        continue;
      }
      if (this.isInsideTransition(player, transition)) {
        if (this.transitionLockMs > 0) {
          return { accepted: false };
        }
        this.exploredTransitions.add(`${this.roomId}:${transition.id}`);
        const transitionedTo = this.loadRoom(
          transition.targetRoomId,
          transition.targetSpawnKey
        );
        return {
          accepted: true,
          effect: "door_enter",
          transitionedTo,
        };
      }
    }

    // 1. Unlockable / breakable shortcut walls (with optional directional side check)
    for (const wall of this.room.shortcutWalls) {
      if (
        wall.kind === "gate" ||
        wall.kind === "echo_bridge" ||
        wall.interactRadius <= 0 ||
        this.hasWorldFlag(wall.flagId)
      ) {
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
      if (lever.requiredTimedFlags && lever.requiredTimedFlags.length > 0) {
        const allReady = lever.requiredTimedFlags.every(
          (f) => (this.timedFlags.get(f) ?? 0) > 0
        );
        if (!allReady) {
          return {
            accepted: false,
            reason:
              lever.requiredFlagsReason ??
              "Activate the connected timed mechanisms first!",
          };
        }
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

    // 2b. Gear Switches (crank timed mechanism via Interact key too)
    for (const gs of this.room.gearSwitches ?? []) {
      const distGear = Math.hypot(player.x - gs.x, player.y - gs.y);
      if (distGear > gs.interactRadius) {
        continue;
      }
      const dur = gs.timedDurationMs ?? 11000;
      this.timedFlags.set(gs.flagId, dur);
      return {
        accepted: true,
        effect: "lever_pulled",
        notice: gs.notice,
      };
    }

    // 3. NPC dialogue & Shopkeeper interaction
    const npc = this.room.npc;
    if (npc && npc.lines.length > 0) {
      const npcDist = Math.hypot(player.x - npc.x, player.y - npc.y);
      if (npcDist <= npc.interactRadius) {
        const line = npc.lines[this.npcDialogueIndex % npc.lines.length];
        this.npcDialogueIndex += 1;
        if (npc.id === "r2_shopkeeper" || npc.id === "r5_shopkeeper") {
          return {
            accepted: true,
            effect: "shop_open",
            shopGreeting: { npcName: npc.name, greeting: line },
            notice: `${npc.name}: "${line}"`,
          };
        }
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
        reason: this.room.isShelter
          ? "The Echo Nest crystal hums peacefully."
          : "Resonance Crystal is recharging.",
      };
    }

    if (this.room.isShelter) {
      this.crystalCooldownMs = 1200;
      this.sharedHalfHearts = this.getMaxHalfHearts();
      const nestCp = this.room.checkpoints[0];
      if (nestCp) {
        this.activeCheckpointId = nestCp.id;
        this.lastActivatedCheckpointTarget = {
          roomId: this.roomId,
          checkpointId: nestCp.id,
          spawnA: { ...nestCp.spawnA },
          spawnB: { ...nestCp.spawnB },
        };
        this.activatedShelters.add(this.room.regionId);
      }
      return {
        accepted: true,
        effect: "echo_nest_heal",
        notice: "Rested at the Echo Nest — Team Health & Checkpoint Restored!",
      };
    }

    this.crystalCooldownMs = 6000;
    for (const enemy of this.enemies) {
      if (enemy.defeated) continue;
      enemy.mode = "stunned";
      enemy.stunRemainingMs = 4000;
      enemy.vx = 0;
      enemy.vy = 0;
      if (enemy.species !== "sentinel") {
        enemy.animState = "dizzy";
        enemy.stateTimerMs = 4000;
        enemy.flashActive = false;
      }
    }
    this.listener?.repel(crystal.x);

    return { accepted: true, effect: "crystal_pulse" };
  }

  step(deltaMs: number): {
    snapshot: WorldSnapshot;
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>;
    stompEvents: Array<{ sessionId: string; enemyId: string; x: number; y: number }>;
    soundWaves: SoundWaveBroadcast[];
    activatedCheckpoint: string | null;
    discoveredSecret: string | null;
    collectedShards: Array<{ shardId: string; roomId: string; collectedCount: number; roomShardCount: number }>;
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
      knockbackDir?: -1 | 1;
    }> = [];
    const stompEvents: Array<{ sessionId: string; enemyId: string; x: number; y: number }> = [];
    let activatedCheckpoint: string | null = null;
    let discoveredSecret: string | null = null;
    const newlyCollectedShards: Array<{
      shardId: string;
      roomId: string;
      value: number;
      collectedCount: number;
      roomShardCount: number;
    }> = [];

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
    const resPuzzle = this.room.echoResonancePuzzle;
    if (resPuzzle && !this.hasWorldFlag(resPuzzle.flagId)) {
      const hadAmber = this.resonanceAmberRemainingMs > 0;
      const hadCyan = this.resonanceCyanRemainingMs > 0;
      if (hadAmber) {
        this.resonanceAmberRemainingMs = Math.max(0, this.resonanceAmberRemainingMs - deltaMs);
      }
      if (hadCyan) {
        this.resonanceCyanRemainingMs = Math.max(0, this.resonanceCyanRemainingMs - deltaMs);
      }
      if ((hadAmber && this.resonanceAmberRemainingMs <= 0) || (hadCyan && this.resonanceCyanRemainingMs <= 0)) {
        this.resonanceAmberRemainingMs = 0;
        this.resonanceCyanRemainingMs = 0;
        this.resonanceFeedback = "missed";
        this.resonanceFeedbackSeq += 1;
        this.pendingTeamRestoreNotice =
          "Echo Resonance faded — strike both Amber and Cyan crystals together!";
      }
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
      if (this.stompCooldownBySlot[slot] > 0) {
        this.stompCooldownBySlot[slot] = Math.max(
          0,
          this.stompCooldownBySlot[slot] - deltaMs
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
    } else if (
      !this.room.door &&
      plateADef &&
      plateBDef &&
      this.plateA &&
      this.plateB
    ) {
      const plateTarget =
        this.roomId === "room_03"
          ? {
              flag: "shortcut_passage_east",
              notice: "Ancient Pressure Plates Aligned — Eastern Passage Unsealed!",
            }
          : this.roomId === "room_05"
          ? {
              flag: "shortcut_archives_siphon_door",
              notice: "Siphon Twin Plates Aligned — Archive Floodgate Opened!",
            }
          : this.roomId === "room_06"
          ? {
              flag: "shortcut_canopy_east_gate",
              notice: "Shattered Canopy Twin Seals Aligned — Sanctum Bridge & Golden Gate Unsealed!",
            }
          : null;
      if (plateTarget && !this.hasWorldFlag(plateTarget.flag)) {
        this.openedShortcuts.add(plateTarget.flag);
        this.unlockedPassages.add(plateTarget.flag);
        this.worldChanges.add(`shortcut:${plateTarget.flag}`);
        this.pendingTeamRestoreNotice = plateTarget.notice;
      }
    }

    // 1b. Deterministic clock + falling slabs + timed gear flags
    this.roomSimTimeMs += deltaMs;
    for (const [k, rem] of this.timedFlags.entries()) {
      const next = Math.max(0, rem - deltaMs);
      if (next <= 0) {
        this.timedFlags.delete(k);
      } else {
        this.timedFlags.set(k, next);
      }
    }
    for (const fp of this.room.fallingPlatforms ?? []) {
      const st = this.fallingStates.get(fp.id) ?? { state: "solid" as const, timerMs: 0 };
      if (st.state === "solid") {
        const stepped = this.players.some(
          (p) =>
            p.connected &&
            p.isGrounded &&
            p.x >= fp.x - 10 &&
            p.x <= fp.x + fp.width + 10 &&
            Math.abs(p.y - fp.y) <= 16
        );
        if (stepped) {
          st.state = "shaking";
          st.timerMs = fp.delayMs ?? 750;
        }
      } else if (st.state === "shaking") {
        st.timerMs -= deltaMs;
        if (st.timerMs <= 0) {
          st.state = "fallen";
          st.timerMs = fp.respawnMs ?? 2400;
        }
      } else if (st.state === "fallen") {
        st.timerMs -= deltaMs;
        if (st.timerMs <= 0) {
          st.state = "solid";
          st.timerMs = 0;
        }
      }
      this.fallingStates.set(fp.id, st);
    }

    // 2. Checkpoints & Shelter activation / Echo Nest healing
    for (const cp of this.room.checkpoints) {
      const touched = this.players.some(
        (p) =>
          p.connected &&
          Math.abs(p.x - cp.x) <= 52 &&
          Math.abs(p.y - cp.y) <= 58
      );
      if (!touched) {
        continue;
      }
      const needsHeal = this.room.isShelter && this.sharedHalfHearts < this.getMaxHalfHearts();
      const alreadyActive = cp.id === this.activeCheckpointId;
      if (alreadyActive && !needsHeal) {
        continue;
      }
      this.activeCheckpointId = cp.id;
      if (!alreadyActive) {
        activatedCheckpoint = cp.id;
      }
      this.lastActivatedCheckpointTarget = {
        roomId: this.roomId,
        checkpointId: cp.id,
        spawnA: { ...cp.spawnA },
        spawnB: { ...cp.spawnB },
      };
      if (this.room.isShelter || this.roomId === "room_01") {
        this.sharedHalfHearts = this.getMaxHalfHearts();
      }
      if (this.room.isShelter) {
        this.activatedShelters.add(this.room.regionId);
        this.worldChanges.add(`shelter_lit:${this.room.regionId}`);
        if (alreadyActive && needsHeal) {
          this.pendingTeamRestoreNotice = "Echo Nest Warmth Restored Team Health!";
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

    // 3b. Echo Shards (server-authoritative, one-time per shard ID, no duplicates)
    const roomShards = this.room.echoShards ?? [];
    for (const shard of roomShards) {
      if (this.collectedShards.has(shard.id)) {
        continue;
      }
      const radius = shard.collectRadius ?? 44;
      const touched = this.players.some(
        (p) =>
          p.connected &&
          Math.hypot(p.x - shard.x, p.y - 24 - shard.y) <= radius
      );
      if (touched) {
        const value = shard.value ?? 1;
        this.collectedShards.add(shard.id);
        this.totalShardsCurrency += value;
        this.worldChanges.add(`shard:${shard.id}`);
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 10);
        const roomCollectedCount = roomShards.filter((s) =>
          this.collectedShards.has(s.id)
        ).length;
        newlyCollectedShards.push({
          shardId: shard.id,
          roomId: this.roomId,
          value,
          collectedCount: roomCollectedCount,
          roomShardCount: roomShards.length,
        });
      }
    }

    // 3c. Enemy-Dropped Echo Shards (server-authoritative, shared & deduped)
    for (const drop of this.roomDroppedShards) {
      if (this.collectedShards.has(drop.id)) {
        continue;
      }
      if ((drop.pickupGraceMs ?? 0) > 0) {
        drop.pickupGraceMs = Math.max(0, (drop.pickupGraceMs ?? 0) - deltaMs);
        continue;
      }
      const touched = this.players.some(
        (p) =>
          p.connected &&
          Math.abs(p.x - drop.x) <= 28 &&
          Math.abs(p.y - 24 - drop.y) <= 32
      );
      if (touched) {
        this.collectedShards.add(drop.id);
        this.totalShardsCurrency += 1;
        this.worldChanges.add(`shard:${drop.id}`);
        this.echoMeter = Math.min(MAX_ECHO_METER, this.echoMeter + 10);
        const roomCollectedCount = roomShards.filter((s) =>
          this.collectedShards.has(s.id)
        ).length;
        newlyCollectedShards.push({
          shardId: drop.id,
          roomId: this.roomId,
          value: 1,
          collectedCount: roomCollectedCount,
          roomShardCount: roomShards.length,
        });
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
    const enemyTransition = this.updateEnemies(deltaMs, dt, hurtPlayers, stompEvents);
    if (enemyTransition && !transitionedTo) {
      transitionedTo = enemyTransition;
    }

    // 5b. Authoritative Stage 04 Mini-Boss AI & damage
    if (this.roomBoss) {
      const bossHits = this.roomBoss.step(
        deltaMs,
        this.players.map((p) => ({
          sessionId: p.sessionId ?? "",
          x: p.x,
          y: p.y,
          connected: Boolean(p.connected && p.sessionId),
        }))
      );
      for (const bHit of bossHits) {
        const target = this.players.find((p) => p.sessionId === bHit.sessionId);
        if (!target || !target.connected || this.hurtCooldownBySlot[target.slot] > 0) {
          continue;
        }
        this.hurtCooldownBySlot[target.slot] = 1150;
        const res = this.applyTeamDamage(
          target,
          bHit.halfHeartsCost,
          bHit.source,
          undefined,
          hurtPlayers,
          bHit.knockbackDir
        );
        if (res.transition && !transitionedTo) {
          transitionedTo = res.transition;
        }
        if (res.restored) {
          this.roomBoss.resetForRetry();
          break;
        }
      }
      if (this.roomBoss.isEncounterLocked()) {
        const lockBounds =
          this.roomBoss instanceof KingKipBossAI
            ? this.roomBoss.getArenaLockBounds()
            : { minX: 4200, maxX: 6055 };
        for (const p of this.players) {
          if (p.connected) {
            p.x = Math.max(lockBounds.minX, Math.min(lockBounds.maxX, p.x));
          }
        }
      }
    }

    // 6. Environmental Hazards
    const hazardTransition = this.updateHazards(hurtPlayers);
    if (hazardTransition && !transitionedTo) {
      transitionedTo = hazardTransition;
    }

    // 7. Final demo completion check (Room 13 Horizon Summit Overlook) & Multi-way Transitions
    const exitTransition = this.room.transitions.find((t) => t.id === "exit_portal");
    if (this.room.order === 13) {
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
        if (transition.triggerMode === "interact" || !this.isTransitionUnlocked(transition)) {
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
      stompEvents,
      soundWaves,
      activatedCheckpoint,
      discoveredSecret,
      collectedShards: newlyCollectedShards,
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
      players: [
        { ...this.players[0], roomId: this.roomId },
        { ...this.players[1], roomId: this.roomId },
      ],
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
        collectedShards: Array.from(this.collectedShards),
        worldChanges: Array.from(this.worldChanges),
      },
      droppedShards: this.roomDroppedShards.filter((d) => !this.collectedShards.has(d.id)),
      enemies: this.enemies.map((e) => ({ ...e })),
      boss: this.roomBoss ? this.roomBoss.toSnapshot() : null,
      bossArenaLocked: Boolean(this.roomBoss?.isEncounterLocked()),
      listener: this.listener ? this.listener.getSnapshot() : null,
      sharedHealth: {
        currentHalfHearts: this.sharedHalfHearts,
        maxHalfHearts: this.getMaxHalfHearts(),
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
      trainingTargets: (
        this.room.trainingTargets ??
        (this.room.trainingTarget ? [this.room.trainingTarget] : [])
      ).map((t) => {
        const stat = this.trainingHitsById.get(t.id);
        return {
          id: t.id,
          characterId: t.characterId,
          x: t.x,
          y: t.y,
          hits: stat?.hits ?? 0,
          lastHitTime: stat?.lastHitTime ?? 0,
        };
      }),
      echoResonance: this.room.echoResonancePuzzle
        ? {
            solved: this.hasWorldFlag(this.room.echoResonancePuzzle.flagId),
            amberArmedMs: this.resonanceAmberRemainingMs,
            cyanArmedMs: this.resonanceCyanRemainingMs,
            syncWindowMs: this.room.echoResonancePuzzle.syncWindowMs,
            amberX: this.room.echoResonancePuzzle.amberCrystal.x,
            amberY: this.room.echoResonancePuzzle.amberCrystal.y,
            cyanX: this.room.echoResonancePuzzle.cyanCrystal.x,
            cyanY: this.room.echoResonancePuzzle.cyanCrystal.y,
            centerX: this.room.echoResonancePuzzle.centerX,
            centerY: this.room.echoResonancePuzzle.centerY,
            lastFeedback: this.resonanceFeedback,
            feedbackSeq: this.resonanceFeedbackSeq,
          }
        : null,
      shopState: {
        availableShards: Math.max(0, this.totalShardsCurrency - this.spentEchoShards),
        totalShardsCollected: this.totalShardsCurrency,
        spentShards: this.spentEchoShards,
        purchasedIds: Array.from(this.purchasedShopItems),
        equippedWeaponStyle: this.equippedWeaponStyle,
      },
      trapSync:
        (this.room.movingPlatforms?.length ?? 0) > 0 ||
        (this.room.fallingPlatforms?.length ?? 0) > 0 ||
        (this.room.timedTraps?.length ?? 0) > 0 ||
        (this.room.gearSwitches?.length ?? 0) > 0
          ? {
              simTimeMs: this.roomSimTimeMs,
              fallingStates: Object.fromEntries(this.fallingStates.entries()),
              timedFlags: Object.fromEntries(this.timedFlags.entries()),
            }
          : undefined,
      expeditionComplete: this.expeditionComplete,
    };
  }

  handleShopPurchase(
    sessionId: string,
    rawItemId: unknown
  ): { accepted: boolean; notice?: string; reason?: string } {
    const player = this.players.find((p) => p.sessionId === sessionId);
    if (!player || !player.connected) {
      return { accepted: false, reason: "Player not connected." };
    }
    const isSanctuaryShop = this.roomId === "room_02_shop";
    const isArchivesShop =
      this.room.npc?.id === "r5_shopkeeper" &&
      Math.hypot(player.x - this.room.npc.x, player.y - this.room.npc.y) <=
        this.room.npc.interactRadius + 90;
    if (!isSanctuaryShop && !isArchivesShop) {
      return {
        accepted: false,
        reason: "Speak with a Curio Shopkeeper inside their shop to trade.",
      };
    }
    const itemId = typeof rawItemId === "string" ? rawItemId : "";
    const item = findServerShopItem(itemId);
    if (!item) {
      return { accepted: false, reason: "Item unavailable in shop catalog." };
    }
    if (this.purchasedShopItems.has(item.id)) {
      return { accepted: false, reason: `${item.name} is already owned.` };
    }
    const available = this.totalShardsCurrency - this.spentEchoShards;
    if (available < item.priceShards) {
      return {
        accepted: false,
        reason: `Need ${item.priceShards} Echo Shards (currently have ${available}).`,
      };
    }
    this.spentEchoShards += item.priceShards;
    this.purchasedShopItems.add(item.id);
    this.worldChanges.add(`shop:${item.id}`);
    if (item.id === "echo_sword" || item.id === "echo_dagger") {
      this.equippedWeaponStyle = item.id;
    } else if (item.id === "heart_container") {
      this.sharedHalfHearts = Math.min(this.getMaxHalfHearts(), this.sharedHalfHearts + 2);
    }
    return {
      accepted: true,
      notice: `Purchased ${item.name} (${item.priceShards} Echo Shards)!`,
    };
  }

  handleEquipWeaponStyle(rawStyle: unknown): boolean {
    if (rawStyle === "echo_sword" && this.purchasedShopItems.has("echo_sword")) {
      this.equippedWeaponStyle = "echo_sword";
      return true;
    }
    if (rawStyle === "echo_dagger" && this.purchasedShopItems.has("echo_dagger")) {
      this.equippedWeaponStyle = "echo_dagger";
      return true;
    }
    if (rawStyle === "claw") {
      this.equippedWeaponStyle = "claw";
      return true;
    }
    return false;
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
    this.doorOpen =
      (restored?.doorOpen ?? false) ||
      (targetRoomId === "room_01" && spawnKey === "from_east");
    if (this.doorOpen && targetRoomId === "room_01") {
      this.unlockedPassages.add("door:room_01");
    }
    this.activeCheckpointId = restored?.activeCheckpointId ?? null;
    this.discoveredSecrets = new Set(restored?.discoveredSecrets ?? []);
    this.crystalCooldownMs = 0;
    this.resonanceAmberRemainingMs = 0;
    this.resonanceCyanRemainingMs = 0;
    this.resonanceFeedback = null;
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
    this.roomBoss = this.createBossForRoom(this.roomId);
    this.listener = this.room.listener ? new ListenerAI(this.room.listener) : null;
    this.npcDialogueIndex = 0;
    this.roomSimTimeMs = 0;
    this.fallingStates.clear();
    this.timedFlags.clear();
    this.roomDroppedShards = [];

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
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>,
    knockbackDir?: -1 | 1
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
      hurtPlayers.push({ sessionId: target.sessionId, source, respawn, knockbackDir });
      return { restored: false, transition: null };
    }

    this.sharedHalfHearts = Math.max(0, this.sharedHalfHearts - halfHeartsCost);
    if (this.sharedHalfHearts > 0) {
      hurtPlayers.push({ sessionId: target.sessionId, source, respawn, knockbackDir });
      return { restored: false, transition: null };
    }

    // Shared team health depleted: restore full team hearts & return both players to last activated checkpoint
    this.sharedHalfHearts = this.getMaxHalfHearts();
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
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>,
    stompEvents: Array<{ sessionId: string; enemyId: string; x: number; y: number }>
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
      if (!def || enemy.defeated) {
        continue;
      }
      if (enemy.hitInvulnMs > 0) {
        enemy.hitInvulnMs = Math.max(0, enemy.hitInvulnMs - deltaMs);
      }

      if (enemy.species === "pebble_tumbler") {
        this.tryPlayerStompEnemy(enemy, def, stompEvents);
        const res = this.updatePebbleTumbler(enemy, def, dt, deltaMs, hurtPlayers);
        if (res) return res;
        continue;
      }
      if (enemy.species === "lantern_mite") {
        this.tryPlayerStompEnemy(enemy, def, stompEvents);
        const res = this.updateLanternMite(enemy, def, dt, deltaMs, hurtPlayers);
        if (res) return res;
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
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>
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

    // Timed Traps (retaining deterministic parity with client PassageTrapsView)
    const crusherPaused = (this.timedFlags.get("gear_timed_gate_r3") ?? 0) > 0;
    for (const tr of this.room.timedTraps ?? []) {
      for (const p of this.players) {
        if (!p.connected || !p.sessionId || this.hurtCooldownBySlot[p.slot] > 0) {
          continue;
        }
        let hitKind: string | null = null;
        if (tr.kind === "timed_spikes") {
          const cycle = tr.safeMs + tr.telegraphMs + tr.activeMs;
          const phase = (this.roomSimTimeMs + (tr.phaseOffsetMs ?? 0)) % cycle;
          if (
            phase >= tr.safeMs + tr.telegraphMs &&
            p.x >= tr.x &&
            p.x <= tr.x + tr.width &&
            p.y >= tr.y &&
            p.y <= tr.y + tr.height + 16
          ) {
            hitKind = "timed_spikes";
          }
        } else if (tr.kind === "crushing_gate" && !crusherPaused) {
          const cycle = tr.openMs + tr.warningMs + tr.slamMs + tr.retractMs;
          const phase = (this.roomSimTimeMs + (tr.phaseOffsetMs ?? 0)) % cycle;
          if (
            phase >= tr.openMs + tr.warningMs &&
            phase < tr.openMs + tr.warningMs + tr.slamMs &&
            p.x >= tr.x &&
            p.x <= tr.x + tr.width &&
            p.y >= tr.y &&
            p.y <= tr.closedY + 14
          ) {
            hitKind = "crushing_gate";
          }
        } else if (tr.kind === "rotating_blade") {
          const period = Math.max(500, tr.periodMs);
          const phase = ((this.roomSimTimeMs + (tr.phaseOffsetMs ?? 0)) % period) / period;
          const alpha = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
          const bx = tr.x + (tr.endX - tr.x) * alpha;
          const by = tr.y + (tr.endY - tr.y) * alpha;
          if (Math.hypot(p.x - bx, p.y - 24 - by) <= tr.radius + 10) {
            hitKind = "rotating_blade";
          }
        } else if (tr.kind === "water_jet" || tr.kind === "spore_burst") {
          const cycle = tr.idleMs + tr.telegraphMs + tr.activeMs;
          const phase = (this.roomSimTimeMs + (tr.phaseOffsetMs ?? 0)) % cycle;
          if (
            phase >= tr.idleMs + tr.telegraphMs &&
            p.x >= tr.x &&
            p.x <= tr.x + tr.width &&
            p.y >= tr.y &&
            p.y <= tr.y + tr.height + 14
          ) {
            hitKind = tr.kind;
          }
        }

        if (hitKind) {
          this.hurtCooldownBySlot[p.slot] = 1400;
          const respawn = activeCp
            ? p.slot === 1
              ? activeCp.spawnA
              : activeCp.spawnB
            : p.slot === 1
            ? fallbackSpawn.spawnA
            : fallbackSpawn.spawnB;
          const res = this.applyTeamDamage(p, 1, hitKind, respawn, hurtPlayers);
          if (res.restored) {
            return res.transition;
          }
        }
      }
    }
    return teamResetTransition;
  }

  private isInsideAnyZone(x: number, y: number, zones: ZoneDef[]): boolean {
    return zones.some((z) => {
      let topOffset =
        z.drainedFlagId && this.hasWorldFlag(z.drainedFlagId)
          ? z.drainedTopOffset ?? z.height
          : 0;
      if (z.oscillateMs && z.oscillateOffset) {
        const wave = 0.5 - 0.5 * Math.cos((this.roomSimTimeMs / z.oscillateMs) * Math.PI * 2);
        topOffset += z.oscillateOffset * wave;
      }
      const top = z.y + topOffset;
      const bottom = z.y + z.height;
      if (top >= bottom) {
        return false;
      }
      return x >= z.x && x <= z.x + z.width && y >= top && y <= bottom;
    });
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

  private findNearestGroundY(x: number, fromY: number): number {
    let bestTop = fromY + 24;
    let found = false;
    for (const s of this.room.groundSurfaces ?? []) {
      if (x >= s.left + 8 && x <= s.left + s.width - 8 && s.top >= fromY - 8) {
        if (!found || s.top < bestTop) {
          bestTop = s.top;
          found = true;
        }
      }
    }
    return bestTop;
  }

  private spawnEnemyEchoShardDrops(enemy: SyncedEnemyState, def?: EnemySpawnDef): void {
    const dropFlag = `enemy_drop:${enemy.id}`;
    if (this.worldChanges.has(dropFlag)) {
      return;
    }
    const count =
      enemy.species === "pebble_tumbler" ? 2 : enemy.species === "lantern_mite" ? 1 : 0;
    if (count <= 0) {
      return;
    }
    this.worldChanges.add(dropFlag);
    const minX = def?.minX ?? enemy.x - 80;
    const maxX = def?.maxX ?? enemy.x + 80;
    const spawnY = enemy.species === "pebble_tumbler" ? enemy.y - 68 : enemy.y - 24;

    for (let i = 0; i < count; i += 1) {
      const id = `${enemy.id}_drop_${i + 1}`;
      if (this.collectedShards.has(id)) {
        continue;
      }
      const coinSpawnY =
        enemy.species === "pebble_tumbler" ? enemy.y - (i === 0 ? 56 : 70) : enemy.y - 24;
      const offsetX =
        count === 2
          ? i === 0
            ? -44
            : 44
          : enemy.id.charCodeAt(enemy.id.length - 1) % 2 === 0
            ? 36
            : -36;
      const targetX = Math.max(minX + 16, Math.min(maxX - 16, enemy.x + offsetX));
      const groundTop = this.findNearestGroundY(targetX, coinSpawnY);
      this.roomDroppedShards.push({
        id,
        x: targetX,
        y: groundTop - 18,
        spawnX: enemy.x,
        spawnY: coinSpawnY,
        pickupGraceMs: 850,
      });
    }
  }

  private tryPlayerStompEnemy(
    enemy: SyncedEnemyState,
    def: EnemySpawnDef,
    stompEvents: Array<{ sessionId: string; enemyId: string; x: number; y: number }>
  ): void {
    if (enemy.defeated || enemy.animState === "stomp_stun") {
      return;
    }
    for (const p of this.players) {
      if (!p.connected || p.isHidden || !p.sessionId || this.stompCooldownBySlot[p.slot] > 0) {
        continue;
      }
      if (p.vy <= 20) {
        continue;
      }
      const horizOk = Math.abs(p.x - enemy.x) <= def.hitRadius;
      const vertOk =
        enemy.species === "pebble_tumbler"
          ? p.y >= enemy.y - 108 && p.y <= enemy.y - 42
          : p.y >= enemy.y - 58 && p.y <= enemy.y + 8;
      if (horizOk && vertOk) {
        this.stompCooldownBySlot[p.slot] = 340;
        this.hurtCooldownBySlot[p.slot] = Math.max(this.hurtCooldownBySlot[p.slot], 340);
        enemy.animState = "stomp_stun";
        enemy.mode = "stunned";
        enemy.stunRemainingMs = 1350;
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.flashActive = false;
        enemy.stompSeq = (enemy.stompSeq ?? 0) + 1;
        stompEvents.push({
          sessionId: p.sessionId,
          enemyId: enemy.id,
          x: enemy.x,
          y: enemy.species === "pebble_tumbler" ? enemy.y - 60 : enemy.y - 16,
        });
        return;
      }
    }
  }

  private createEnemiesForRoom(room: ServerRoomBlueprint): SyncedEnemyState[] {
    return room.enemies.map((def: EnemySpawnDef) => {
      const species = def.species ?? "sentinel";
      const maxHp = def.maxHp ?? (species === "pebble_tumbler" ? 4 : species === "lantern_mite" ? 3 : 0);
      return {
        id: def.id,
        species,
        x: def.startX,
        y: def.y,
        vx: def.speed,
        vy: 0,
        facing: 1,
        mode: "patrol",
        stunRemainingMs: 0,
        hp: maxHp,
        maxHp,
        animState: species === "lantern_mite" ? "fly" : "walk",
        hitSeq: 0,
        flashActive: false,
        stateTimerMs: 1200,
        hitInvulnMs: 0,
        rollDistance: 0,
        baseY: def.y,
        dashVx: 0,
        dashVy: 0,
        attackCooldownMs: 0,
        stompSeq: 0,
        defeated: false,
      };
    });
  }

  private distPointToSegment(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
    if (l2 <= 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }

  private isSegmentBlockedBySolid(x1: number, y1: number, x2: number, y2: number): boolean {
    const steps = 6;
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      for (const wall of this.room.shortcutWalls) {
        const isLockedArenaGate = wall.id === "r4_east_gate" && Boolean(this.roomBoss?.isEncounterLocked());
        if (wall.kind === "echo_bridge" || (!isLockedArenaGate && this.hasWorldFlag(wall.flagId))) continue;
        const left = wall.x - wall.width / 2;
        const top = wall.y;
        if (sx >= left && sx <= left + wall.width && sy >= top && sy <= top + wall.height) {
          return true;
        }
      }
    }
    return false;
  }

  private findClosestLivingPlayer(x: number, y: number, maxRange: number): SyncedPlayerState | null {
    let best: SyncedPlayerState | null = null;
    let bestDist = maxRange;
    for (const p of this.players) {
      if (!p.connected || p.isHidden || !p.sessionId) continue;
      const d = Math.hypot(p.x - x, p.y - 24 - y);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  private updatePebbleTumbler(
    enemy: SyncedEnemyState,
    def: EnemySpawnDef,
    dt: number,
    deltaMs: number,
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>
  ) {
    enemy.flashActive = false;
    if (enemy.attackCooldownMs > 0) {
      enemy.attackCooldownMs = Math.max(0, enemy.attackCooldownMs - deltaMs);
    }

    if (enemy.animState === "hurt" || enemy.animState === "stomp_stun") {
      enemy.vx = 0;
      enemy.stunRemainingMs = Math.max(0, enemy.stunRemainingMs - deltaMs);
      if (enemy.stunRemainingMs === 0) {
        enemy.mode = "patrol";
        enemy.animState = "walk";
        enemy.stateTimerMs = 900;
      }
      return null;
    }

    // Close-range Ground Slam sequence
    if (enemy.animState === "slam_warn") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "slam_impact";
        enemy.stateTimerMs = 280;
        enemy.rollDistance = 0; // tracks whether impact damage already fired
      }
      return null;
    }

    if (enemy.animState === "slam_impact") {
      enemy.vx = 0;
      if (enemy.rollDistance === 0) {
        enemy.rollDistance = 1;
        for (const p of this.players) {
          if (!p.connected || p.isHidden || !p.sessionId || this.hurtCooldownBySlot[p.slot] > 0) {
            continue;
          }
          if (Math.abs(p.x - enemy.x) <= 90 && Math.abs(p.y - enemy.y) <= 65) {
            this.hurtCooldownBySlot[p.slot] = 1400;
            const kbDir: -1 | 1 = p.x >= enemy.x ? 1 : -1;
            const res = this.applyTeamDamage(p, 1, "pebble_tumbler", undefined, hurtPlayers, kbDir);
            if (res.restored) return res.transition;
          }
        }
      }
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "slam_recover";
        enemy.stateTimerMs = 380;
      }
      return null;
    }

    if (enemy.animState === "slam_recover") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "walk";
        enemy.mode = "patrol";
        enemy.attackCooldownMs = 1350;
        enemy.stateTimerMs = 1400;
      }
      return null;
    }

    // Far-range Rolling Attack sequence
    if (enemy.animState === "detect") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "curl";
        enemy.stateTimerMs = 450;
      }
      return null;
    }

    if (enemy.animState === "curl") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "roll";
        enemy.mode = "alert";
        enemy.rollDistance = 0;
      }
      return null;
    }

    if (enemy.animState === "roll") {
      const rollSpeed = 240;
      enemy.vx = enemy.facing * rollSpeed;
      const stepX = enemy.vx * dt;
      enemy.x += stepX;
      enemy.rollDistance += Math.abs(stepX);

      // Check player collision during roll
      for (const p of this.players) {
        if (!p.connected || p.isHidden || !p.sessionId || this.hurtCooldownBySlot[p.slot] > 0) {
          continue;
        }
        const dist = Math.hypot(p.x - enemy.x, p.y - 24 - (enemy.y - 28));
        if (dist <= def.hitRadius) {
          this.hurtCooldownBySlot[p.slot] = 1400;
          const kbDir: -1 | 1 = enemy.facing;
          enemy.vx = 0;
          enemy.animState = "roll_hit";
          enemy.mode = "alert";
          enemy.stateTimerMs = 520;
          const res = this.applyTeamDamage(p, 1, "pebble_tumbler", undefined, hurtPlayers, kbDir);
          if (res.restored) return res.transition;
          return null;
        }
      }

      // Check solid wall collision (territory boundary wall)
      let hitWall = false;
      if (enemy.x <= def.minX) {
        enemy.x = def.minX;
        hitWall = true;
      } else if (enemy.x >= def.maxX) {
        enemy.x = def.maxX;
        hitWall = true;
      }
      if (hitWall) {
        enemy.vx = 0;
        enemy.animState = "wall_crash";
        enemy.stateTimerMs = 260;
        enemy.mode = "stunned";
        return null;
      }

      // Missed player without hitting wall -> brake & pop up (NO confused animation!)
      if (enemy.rollDistance >= 175) {
        enemy.animState = "roll_miss";
        enemy.stateTimerMs = 220;
        enemy.mode = "alert";
        return null;
      }
      return null;
    }

    if (enemy.animState === "roll_hit") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "walk";
        enemy.mode = "patrol";
        enemy.attackCooldownMs = 1150;
        enemy.stateTimerMs = 1400;
      }
      return null;
    }

    if (enemy.animState === "roll_miss") {
      const brakeRatio = enemy.stateTimerMs / 220;
      enemy.vx = enemy.facing * (120 * brakeRatio);
      enemy.x = Math.max(def.minX, Math.min(def.maxX, enemy.x + enemy.vx * dt));
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.vx = 0;
        enemy.animState = "roll_recover";
        enemy.stateTimerMs = 480;
      }
      return null;
    }

    if (enemy.animState === "roll_recover") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "walk";
        enemy.mode = "patrol";
        enemy.attackCooldownMs = 700;
        enemy.stateTimerMs = 1400;
      }
      return null;
    }

    // Wall-only Crash -> Tumble -> Sitting Confused -> Shake Head -> Wake
    if (enemy.animState === "wall_crash") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "wall_tumble";
        enemy.stateTimerMs = 320;
      }
      return null;
    }

    if (enemy.animState === "wall_tumble") {
      enemy.vx = -enemy.facing * 45;
      enemy.x = Math.max(def.minX, Math.min(def.maxX, enemy.x + enemy.vx * dt));
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.vx = 0;
        enemy.animState = "wall_confused";
        enemy.stateTimerMs = 1400;
      }
      return null;
    }

    if (enemy.animState === "wall_confused") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "wall_wake";
        enemy.stateTimerMs = 520;
      }
      return null;
    }

    if (enemy.animState === "wall_wake") {
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "walk";
        enemy.mode = "patrol";
        enemy.attackCooldownMs = 1100;
        enemy.stateTimerMs = 1500;
      }
      return null;
    }

    // Idle / Walk Patrol + Distance-Based Attack Selection
    enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
    if (enemy.attackCooldownMs <= 0) {
      const target = this.findClosestLivingPlayer(enemy.x, enemy.y - 24, 240);
      if (target && Math.abs(target.y - enemy.y) <= 75) {
        enemy.facing = target.x >= enemy.x ? 1 : -1;
        enemy.vx = 0;
        const distX = Math.abs(target.x - enemy.x);
        if (distX <= 95) {
          enemy.animState = "slam_warn";
          enemy.mode = "alert";
          enemy.stateTimerMs = 560;
        } else {
          enemy.animState = "detect";
          enemy.mode = "alert";
          enemy.stateTimerMs = 200;
        }
        return null;
      }
    }

    if (enemy.animState === "idle") {
      enemy.vx = 0;
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "walk";
        enemy.stateTimerMs = 2400;
      }
    } else {
      enemy.animState = "walk";
      enemy.vx = enemy.facing * def.speed;
      enemy.x += enemy.vx * dt;
      if (enemy.x <= def.minX) {
        enemy.x = def.minX;
        enemy.facing = 1;
      } else if (enemy.x >= def.maxX) {
        enemy.x = def.maxX;
        enemy.facing = -1;
      }
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "idle";
        enemy.stateTimerMs = 950;
      }
    }
    return null;
  }

  private updateLanternMite(
    enemy: SyncedEnemyState,
    def: EnemySpawnDef,
    dt: number,
    deltaMs: number,
    hurtPlayers: Array<{ sessionId: string; source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }>
  ) {
    if (enemy.attackCooldownMs > 0) {
      enemy.attackCooldownMs = Math.max(0, enemy.attackCooldownMs - deltaMs);
    }

    if (enemy.animState === "hurt" || enemy.animState === "stomp_stun") {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.flashActive = false;
      enemy.stunRemainingMs = Math.max(0, enemy.stunRemainingMs - deltaMs);
      if (enemy.stunRemainingMs === 0) {
        enemy.mode = "patrol";
        enemy.animState = "fly";
        enemy.stateTimerMs = 800;
      }
      return null;
    }

    // Crystal pulse stun (external puzzle interaction only, never triggered by attacks)
    if (enemy.animState === "dizzy") {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.flashActive = false;
      enemy.stunRemainingMs = Math.max(0, enemy.stunRemainingMs - deltaMs);
      if (enemy.stunRemainingMs === 0) {
        enemy.animState = "fly";
        enemy.mode = "patrol";
        enemy.stateTimerMs = 1000;
      }
      return null;
    }

    // STATE B — TARGET ACQUISITION
    if (enemy.animState === "acquire") {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.flashActive = false;
      const target = this.findClosestLivingPlayer(enemy.x, enemy.y, 310);
      if (target) {
        enemy.facing = target.x >= enemy.x ? 1 : -1;
      }
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        if (target) {
          enemy.animState = "charge";
          enemy.mode = "alert";
          enemy.flashActive = true;
          enemy.stateTimerMs = 620;
          enemy.dashVx = 0;
          enemy.dashVy = 0;
        } else {
          enemy.animState = "fly";
          enemy.mode = "patrol";
          enemy.stateTimerMs = 900;
        }
      }
      return null;
    }

    // STATE C — CHARGE (steps slightly back, intensifies glow, tracks target until final 180ms)
    if (enemy.animState === "charge") {
      enemy.flashActive = true;
      const target = this.findClosestLivingPlayer(enemy.x, enemy.y, 340);
      if (target) {
        enemy.facing = target.x >= enemy.x ? 1 : -1;
        // Back up slightly to create readable attack spacing
        enemy.vx = -enemy.facing * 42;
        enemy.x = Math.max(def.minX, Math.min(def.maxX, enemy.x + enemy.vx * dt));
        if (enemy.stateTimerMs > 180 || (enemy.dashVx === 0 && enemy.dashVy === 0)) {
          const dx = target.x - enemy.x;
          const dy = (target.y - 26) - enemy.y;
          const len = Math.max(1, Math.hypot(dx, dy));
          enemy.dashVx = (dx / len) * 365;
          enemy.dashVy = (dy / len) * 365;
        }
      } else if (enemy.dashVx === 0 && enemy.dashVy === 0) {
        enemy.dashVx = enemy.facing * 365;
        enemy.dashVy = 0;
      }
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.animState = "dash";
        enemy.flashActive = false;
        enemy.stateTimerMs = 520;
        enemy.rollDistance = 0; // tracks whether dash already dealt damage
      }
      return null;
    }

    // STATE D — DASH ATTACK (swept collision, once per dash, transitions to retreat on hit or miss)
    if (enemy.animState === "dash") {
      enemy.flashActive = false;
      const prevX = enemy.x;
      const prevY = enemy.y;
      enemy.vx = enemy.dashVx;
      enemy.vy = enemy.dashVy;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;

      let hitWall = false;
      if (enemy.x <= def.minX) {
        enemy.x = def.minX;
        hitWall = true;
      } else if (enemy.x >= def.maxX) {
        enemy.x = def.maxX;
        hitWall = true;
      }
      const minDashY = enemy.baseY - 85;
      const maxDashY = enemy.baseY + 145;
      if (enemy.y < minDashY) {
        enemy.y = minDashY;
        hitWall = true;
      } else if (enemy.y > maxDashY) {
        enemy.y = maxDashY;
        hitWall = true;
      }

      if (enemy.rollDistance === 0) {
        for (const p of this.players) {
          if (!p.connected || p.isHidden || !p.sessionId || this.hurtCooldownBySlot[p.slot] > 0) {
            continue;
          }
          const dist = this.distPointToSegment(p.x, p.y - 24, prevX, prevY, enemy.x, enemy.y);
          if (dist <= def.hitRadius + 4) {
            enemy.rollDistance = 1;
            this.hurtCooldownBySlot[p.slot] = 1400;
            const kbDir: -1 | 1 = enemy.vx >= 0 ? 1 : -1;
            const res = this.applyTeamDamage(p, 1, "lantern_mite", undefined, hurtPlayers, kbDir);
            enemy.vx = 0;
            enemy.vy = 0;
            enemy.animState = "dash_impact";
            enemy.mode = "alert";
            enemy.stateTimerMs = 160;
            if (res.restored) return res.transition;
            return null;
          }
        }
      }

      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (hitWall || enemy.stateTimerMs === 0) {
        this.beginLanternMiteRetreat(enemy);
      }
      return null;
    }

    if (enemy.animState === "dash_impact") {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        this.beginLanternMiteRetreat(enemy);
      }
      return null;
    }

    // STATE E — RETREAT (deliberate evasive flight backwards & upward away from player)
    if (enemy.animState === "retreat") {
      enemy.flashActive = false;
      const progress = 1 - enemy.stateTimerMs / 520;
      const ease = Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI);
      enemy.vx = enemy.dashVx * ease;
      enemy.vy = enemy.dashVy * ease;
      enemy.x = Math.max(def.minX, Math.min(def.maxX, enemy.x + enemy.vx * dt));
      enemy.y = Math.max(enemy.baseY - 75, Math.min(enemy.baseY + 95, enemy.y + enemy.vy * dt));
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        enemy.vx = 0;
        enemy.vy = 0;
        enemy.animState = "reposition";
        enemy.mode = "alert";
        enemy.stateTimerMs = 750;
        enemy.attackCooldownMs = 750;
      }
      return null;
    }

    // STATE F — REPOSITION & RECHARGE
    if (enemy.animState === "reposition") {
      enemy.flashActive = false;
      const target = this.findClosestLivingPlayer(enemy.x, enemy.y, 310);
      if (target) {
        enemy.facing = target.x >= enemy.x ? 1 : -1;
      }
      const hoverY = enemy.baseY + Math.sin(this.roomSimTimeMs * 0.004 + def.startX * 0.01) * 16;
      enemy.vy = (hoverY - enemy.y) * 3.0;
      enemy.y += enemy.vy * dt;
      enemy.vx = 0;
      enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
      if (enemy.stateTimerMs === 0) {
        if (target) {
          enemy.animState = "charge";
          enemy.mode = "alert";
          enemy.flashActive = true;
          enemy.stateTimerMs = 620;
          enemy.dashVx = 0;
          enemy.dashVy = 0;
        } else {
          enemy.animState = "fly";
          enemy.mode = "patrol";
          enemy.stateTimerMs = 900;
        }
      }
      return null;
    }

    // STATE A — HOVER / PATROL
    enemy.flashActive = false;
    enemy.animState = "fly";
    enemy.mode = "patrol";
    enemy.vx = enemy.facing * def.speed;
    enemy.x += enemy.vx * dt;
    const patrolY = enemy.baseY + Math.sin(this.roomSimTimeMs * 0.0032 + def.startX * 0.01) * 22;
    enemy.y += (patrolY - enemy.y) * Math.min(1, dt * 3.5);
    if (enemy.x <= def.minX) {
      enemy.x = def.minX;
      enemy.facing = 1;
    } else if (enemy.x >= def.maxX) {
      enemy.x = def.maxX;
      enemy.facing = -1;
    }
    enemy.stateTimerMs = Math.max(0, enemy.stateTimerMs - deltaMs);
    if (enemy.stateTimerMs === 0 && enemy.attackCooldownMs <= 0) {
      const target = this.findClosestLivingPlayer(enemy.x, enemy.y, 270);
      if (target) {
        enemy.facing = target.x >= enemy.x ? 1 : -1;
        enemy.animState = "acquire";
        enemy.mode = "alert";
        enemy.stateTimerMs = 340;
      } else {
        enemy.stateTimerMs = 500;
      }
    }
    return null;
  }

  private beginLanternMiteRetreat(enemy: SyncedEnemyState): void {
    const target = this.findClosestLivingPlayer(enemy.x, enemy.y, 400);
    const awayDirX = target ? (enemy.x >= target.x ? 1 : -1) : -enemy.facing;
    enemy.facing = target ? (target.x >= enemy.x ? 1 : -1) : enemy.facing;
    const dyToBase = enemy.baseY - 12 - enemy.y;
    const len = Math.max(1, Math.hypot(awayDirX * 180, dyToBase));
    enemy.dashVx = ((awayDirX * 180) / len) * 240;
    enemy.dashVy = (dyToBase / len) * 240;
    enemy.animState = "retreat";
    enemy.mode = "alert";
    enemy.stateTimerMs = 520;
    enemy.flashActive = false;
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
