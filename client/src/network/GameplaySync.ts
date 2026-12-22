import type { Room } from "@colyseus/sdk";
import type { CharacterAnimState } from "../animation/AnimationTypes";
import type { CharacterSlotId } from "../lobby/TeamSession";

export type SoundKind =
  | "footstep"
  | "run"
  | "jump"
  | "land"
  | "metal"
  | "splash"
  | "pebble";

export type ListenerState =
  | "sleeping"
  | "wandering"
  | "listening"
  | "investigating"
  | "searching"
  | "chasing"
  | "attacking"
  | "retreating";

export type SyncedListenerSnapshot = {
  id: string;
  x: number;
  y: number;
  vx: number;
  facing: -1 | 1;
  state: ListenerState;
  suspicion: number;
  targetX: number | null;
  lastSoundKind: SoundKind | null;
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

export type OutgoingPlayerSync = {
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
  animState: CharacterAnimState;
};

export type SyncedPlayerSnapshot = {
  slot: 1 | 2;
  sessionId: string | null;
  characterId: CharacterSlotId;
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
  animState: CharacterAnimState;
  atExitGate: boolean;
};

export type SyncedEnemySnapshot = {
  id: string;
  species?: "sentinel" | "pebble_tumbler" | "lantern_mite";
  x: number;
  y: number;
  vx: number;
  vy?: number;
  facing: -1 | 1;
  mode: "patrol" | "alert" | "stunned";
  stunRemainingMs: number;
  hp?: number;
  maxHp?: number;
  animState?: string;
  hitSeq?: number;
  stompSeq?: number;
  flashActive?: boolean;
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

export type EchoClawDirection = "left" | "right" | "up" | "down";

export type EchoResonanceFeedbackKind =
  | "amber_armed"
  | "cyan_armed"
  | "solved"
  | "missed"
  | "wrong_character";

export type EchoClawSwingBroadcast = {
  bySessionId: string;
  characterId: CharacterSlotId;
  direction: EchoClawDirection;
  x: number;
  y: number;
  hits: Array<{
    targetId: string;
    kind:
      | "training_target"
      | "sentinel"
      | "shortcut"
      | "resonance_amber"
      | "resonance_cyan";
    x: number;
    y: number;
  }>;
};

export type BossStateName =
  | "dormant"
  | "entrance"
  | "idle"
  | "stalking"
  | "attack_windup"
  | "cleave"
  | "leap"
  | "slam"
  | "projectile_charge"
  | "projectile_release"
  | "melee_attack"
  | "charge_attack"
  | "thunder_attack"
  | "spin_attack"
  | "leap_attack"
  | "overload_attack"
  | "summon_windup"
  | "summoning"
  | "recovery"
  | "phase_transition"
  | "staggered"
  | "defeated";

export type BossAttackKind =
  | "none"
  | "void_stalk"
  | "crimson_cleave"
  | "falling_ruin"
  | "ember_rend"
  | "predators_fury"
  | "royal_sceptre_strike"
  | "frenzied_charge"
  | "thunder_summon"
  | "sunfire_spin"
  | "royal_cataclysm"
  | "echo_overload_burst"
  | "summon_corrupted_sprouts"
  | "sovereigns_wrath";

export type SyncedBossProjectile = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind?: "ember" | "echo_spit";
};

export type SyncedThunderStrike = {
  id: string;
  x: number;
  y: number;
  phase: "telegraph" | "strike";
  timerMs: number;
};

export type SyncedBossPortal = {
  id: string;
  x: number;
  y: number;
  kind: "echo_glider" | "ember_stalker";
  phase: "forming" | "open";
  timerMs: number;
};

export type SyncedBossMinion = {
  id: string;
  kind: "echo_glider" | "ember_stalker";
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  state:
    | "idle"
    | "move"
    | "dive_windup"
    | "dive_attack"
    | "spit_windup"
    | "spit_attack"
    | "melee_windup"
    | "melee_attack"
    | "defeated";
  hitSeq: number;
};

export type SyncedBossSnapshot = {
  id: string;
  name: string;
  title: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  state: BossStateName;
  attackKind: BossAttackKind;
  stateTimerMs: number;
  targetLandingX?: number;
  targetLandingY?: number;
  shockwaveX?: number;
  shockwaveRadius?: number;
  overloadRadius?: number;
  thunderStrikes?: SyncedThunderStrike[];
  summonPortals?: SyncedBossPortal[];
  minions?: SyncedBossMinion[];
  hitSeq: number;
  attackSeq: number;
  vulnerable: boolean;
  projectiles: SyncedBossProjectile[];
};

export type DroppedShardSnapshot = {
  id: string;
  x: number;
  y: number;
  spawnX: number;
  spawnY: number;
};

export type WorldSnapshot = {
  serverTime: number;
  roomId: string;
  regionId: string;
  roomOrder: number;
  roomTitle: string;
  players: [SyncedPlayerSnapshot, SyncedPlayerSnapshot];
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
  droppedShards?: DroppedShardSnapshot[];
  enemies: SyncedEnemySnapshot[];
  boss?: SyncedBossSnapshot | null;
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
    characterId?: CharacterSlotId;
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

export type RoomTransitionPayload = {
  roomId: string;
  roomTitle: string;
  spawnKey: string;
  spawnA: { x: number; y: number };
  spawnB: { x: number; y: number };
  transitionSeq: number;
};

export type CoopHeadPatBroadcast = {
  ashSessionId: string;
  frostSessionId: string;
  ashFacing: -1 | 1;
  frostFacing: -1 | 1;
  frostX: number;
  frostY: number;
};

export type GameplaySyncCallbacks = {
  onSnapshot: (snapshot: WorldSnapshot) => void;
  onHurt: (payload: { source: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }) => void;
  onStompBounce?: (payload: { enemyId: string; x: number; y: number }) => void;
  onInteractionEffect: (effect: string) => void;
  onEchoClawSwing?: (swing: EchoClawSwingBroadcast) => void;
  onCoopHeadPat?: (event: CoopHeadPatBroadcast) => void;
  onSoundWave: (wave: SoundWaveBroadcast) => void;
  onPebbleThrown: (pebble: PebbleThrowBroadcast) => void;
  onCheckpointActivated: (checkpointId: string) => void;
  onSecretDiscovered: (secretId: string) => void;
  onEchoShardCollected?: (payload: {
    shardId: string;
    roomId: string;
    collectedCount: number;
    roomShardCount: number;
  }) => void;
  onRoomTransition: (payload: RoomTransitionPayload) => void;
  onShopOpened?: (payload: { npcName: string; greeting: string }) => void;
  onShopReaction?: (kind: string) => void;
  onPartnerConnection: (info: {
    connected: boolean;
    reconnecting: boolean;
    message: string;
  }) => void;
  onNotice: (message: string) => void;
  onDisconnected: () => void;
};

const ACTIVE_SEND_INTERVAL_MS = 55;
const IDLE_HEARTBEAT_MS = 250;

/**
 * Manages throttled client->server player state sync and authoritative
 * server->client world snapshots across all connected rooms.
 */
export class GameplaySync {
  private readonly unsubscribers: Array<() => void> = [];
  private timeSinceSendMs = 0;
  private lastSent: OutgoingPlayerSync | null = null;
  private leavingIntentionally = false;

  constructor(
    private readonly room: Room,
    private readonly callbacks: GameplaySyncCallbacks
  ) {
    this.unsubscribers.push(
      this.room.onMessage("world_snapshot", (snapshot: WorldSnapshot) => {
        this.callbacks.onSnapshot(snapshot);
      })
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "player_hurt",
        (payload: { source?: string; respawn?: { x: number; y: number }; knockbackDir?: -1 | 1 }) => {
          this.callbacks.onHurt({
            source: payload?.source ?? "hazard",
            respawn: payload?.respawn,
            knockbackDir: payload?.knockbackDir,
          });
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "player_stomp_bounce",
        (payload: { enemyId?: string; x?: number; y?: number }) => {
          this.callbacks.onStompBounce?.({
            enemyId: payload?.enemyId ?? "",
            x: payload?.x ?? 0,
            y: payload?.y ?? 0,
          });
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "interaction_event",
        (payload: { effect?: string }) => {
          this.callbacks.onInteractionEffect(payload?.effect ?? "crystal_pulse");
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage("sound_wave", (wave: SoundWaveBroadcast) => {
        this.callbacks.onSoundWave(wave);
      })
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "echo_claw_swing",
        (swing: EchoClawSwingBroadcast) => {
          this.callbacks.onEchoClawSwing?.(swing);
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "coop_head_pat",
        (event: CoopHeadPatBroadcast) => {
          this.callbacks.onCoopHeadPat?.(event);
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage("pebble_thrown", (pebble: PebbleThrowBroadcast) => {
        this.callbacks.onPebbleThrown(pebble);
      })
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "checkpoint_activated",
        (payload: { checkpointId?: string }) => {
          if (payload?.checkpointId) {
            this.callbacks.onCheckpointActivated(payload.checkpointId);
          }
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "secret_discovered",
        (payload: { secretId?: string }) => {
          if (payload?.secretId) {
            this.callbacks.onSecretDiscovered(payload.secretId);
          }
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "echo_shard_collected",
        (payload: {
          shardId?: string;
          roomId?: string;
          collectedCount?: number;
          roomShardCount?: number;
        }) => {
          if (payload?.shardId) {
            this.callbacks.onEchoShardCollected?.({
              shardId: payload.shardId,
              roomId: payload.roomId ?? "",
              collectedCount: payload.collectedCount ?? 1,
              roomShardCount: payload.roomShardCount ?? 3,
            });
          }
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage("room_transition", (payload: RoomTransitionPayload) => {
        this.callbacks.onRoomTransition(payload);
      })
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "shop_opened",
        (payload: { npcName?: string; greeting?: string }) => {
          this.callbacks.onShopOpened?.({
            npcName: payload?.npcName ?? "Bramble the Collector",
            greeting: payload?.greeting ?? "Quiet steps, little Kips. Care to trade Echo Shards for woven charms?",
          });
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage(
        "partner_connection",
        (info: {
          connected: boolean;
          reconnecting: boolean;
          message: string;
        }) => {
          this.callbacks.onPartnerConnection(info);
        }
      )
    );

    this.unsubscribers.push(
      this.room.onMessage("room_notice", (payload: { message?: string }) => {
        if (payload?.message) {
          this.callbacks.onNotice(payload.message);
        }
      })
    );

    this.unsubscribers.push(
      this.room.onMessage("shop_reaction", (payload: { kind?: string }) => {
        if (payload?.kind) {
          this.callbacks.onShopReaction?.(payload.kind);
        }
      })
    );

    const handleLeave = () => {
      if (!this.leavingIntentionally) {
        this.callbacks.onDisconnected();
      }
    };
    this.room.onLeave(handleLeave);
    this.unsubscribers.push(() => {
      this.room.onLeave.remove(handleLeave);
    });

    this.room.send("request_world_snapshot");
  }

  sendLocalState(deltaMs: number, state: OutgoingPlayerSync): void {
    this.timeSinceSendMs += deltaMs;

    const discreteEvent =
      state.justJumped ||
      state.justLanded ||
      this.lastSent === null ||
      this.lastSent.animState !== state.animState ||
      this.lastSent.facing !== state.facing ||
      this.lastSent.isGrounded !== state.isGrounded;

    const moving =
      Math.abs(state.vx) > 4 ||
      Math.abs(state.vy) > 4 ||
      Math.abs((this.lastSent?.x ?? state.x) - state.x) > 1.5 ||
      Math.abs((this.lastSent?.y ?? state.y) - state.y) > 1.5;

    const interval = moving ? ACTIVE_SEND_INTERVAL_MS : IDLE_HEARTBEAT_MS;

    if (!discreteEvent && this.timeSinceSendMs < interval) {
      return;
    }

    this.timeSinceSendMs = 0;
    this.lastSent = { ...state };
    this.room.send("player_sync", {
      ...state,
      x: Math.round(state.x * 10) / 10,
      y: Math.round(state.y * 10) / 10,
      vx: Math.round(state.vx),
      vy: Math.round(state.vy),
    });
  }

  sendInteractionRequest(): void {
    this.room.send("interact_request");
  }

  sendThrowPebble(): void {
    this.room.send("throw_pebble");
  }

  sendEchoClawAttack(direction: EchoClawDirection): void {
    this.room.send("echo_claw_attack", { direction });
  }

  sendShopPurchase(itemId: string): void {
    this.room.send("shop_purchase_request", { itemId });
  }

  sendShopEquipStyle(style: "claw" | "echo_sword" | "echo_dagger"): void {
    this.room.send("shop_equip_style", { style });
  }

  sendDevInvulnerable(enabled: boolean): void {
    this.room.send("set_dev_invulnerable", { enabled });
  }

  sendEchoThreadAttempt(): void {
    this.room.send("echo_thread_attempt");
  }

  sendRestoreDiscovery(payload: {
    discoveredRegions: string[];
    exploredTransitions: string[];
    activatedShelters: string[];
  }): void {
    this.room.send("restore_discovery", payload);
  }

  markIntentionalLeave(): void {
    this.leavingIntentionally = true;
  }

  dispose(): void {
    for (const off of this.unsubscribers) {
      off();
    }
    this.unsubscribers.length = 0;
  }
}
