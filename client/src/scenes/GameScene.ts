import Phaser from "phaser";
import type { AttackAnimState } from "../animation/AnimationStateMachine";
import type { CharacterAnimState } from "../animation/AnimationTypes";
import { CharacterAnimator } from "../animation/CharacterAnimator";
import { resolveCharacterManifest } from "../animation/CharacterAssetManifests";
import { HeadPatCoordinator } from "../animation/HeadPatCoordinator";
import { AmbientSoundEvents } from "../audio/AmbientSoundEvents";
import { GameSoundEffects, type SurfaceKind } from "../audio/GameSoundEffects";
import { MenuMusicManager } from "../audio/MenuMusicManager";
import { RoomAudioManager } from "../audio/RoomAudioManager";
import { SoundEngine } from "../audio/SoundEngine";
import { FollowCamera } from "../camera/FollowCamera";
import {
  combatRectsOverlap,
  computeLocalClawHitbox,
  spawnEchoClawSlashFX,
  spawnHeadPatSparkle,
} from "../combat/EchoClawFX";
import {
  isMobileDebugHudEnabled,
  isMobileTouchUiEnabled,
} from "../controls/DeviceDetection";
import {
  KeyboardInput,
  type ExtendedControlsSnapshot,
  type SingleCharacterControls,
} from "../controls/KeyboardInput";
import { TouchInputController } from "../controls/TouchInputController";
import { spawnPebbleArcVisual, spawnSoundWaveVisual } from "../enemies/ListenerView";
import { PebbleTumblerView } from "../enemies/PebbleTumblerView";
import { LanternMiteView } from "../enemies/LanternMiteView";
import { BossHealthBar } from "../ui/BossHealthBar";
import { KingKipBossView } from "../enemies/KingKipBossView";
import { spawnFloatingShardValue } from "../interactions/CoopObjectsView";
import { getEchoShardValueByVariant, type RectBounds, type RoomBlueprint, type WaterZoneSpec } from "../levels/LevelTypes";
import { RoomManager, type LoadedRoom } from "../levels/RoomManager";
import {
  TeamSession,
  type CharacterSlotId,
  type ExpeditionStartedPayload,
} from "../lobby/TeamSession";
import {
  PlayerController,
  type MovementEnvironmentMode,
  type MovementInput,
  type PlayerMotionState,
} from "../movement/PlayerController";
import {
  GameplaySync,
  type EchoClawDirection,
  type EchoResonanceFeedbackKind,
  type ListenerState,
  type RoomTransitionPayload,
  type SyncedPlayerSnapshot,
  type WorldSnapshot,
} from "../network/GameplaySync";
import { ServerConnection } from "../network/ServerConnection";
import {
  CRAWL_BODY_SIZE,
  PlatformCollision,
  STANDING_BODY_SIZE,
} from "../physics/PlatformCollision";
import { mobileOrientationGuard } from "../ui/MobileOrientationGuard";
import { SettingsStore } from "../ui/SettingsStore";
import { ShopOverlay, type WeaponStyleId } from "../ui/ShopOverlay";
import { WorldDiscoveryStorage } from "../levels/WorldDiscoveryStorage";
import { WorldMapOverlay } from "../ui/WorldMapOverlay";
import { getShopCharmItem } from "../shop/ShopCatalog";

type GameSceneData = {
  teamSession?: TeamSession;
  expedition?: ExpeditionStartedPayload;
  roomId?: string;
  spawnKey?: string;
  localTwoPlayerTest?: boolean;
};

type LocalCharacterActor = {
  id: CharacterSlotId;
  slot: 1 | 2;
  controller: PlayerController;
  animator: CharacterAnimator;
  isClimbing: boolean;
  isCrawlHitboxActive: boolean;
  standOffsetX: number;
  standOffsetY: number;
  wasInWater: boolean;
  lastFacing: -1 | 1;
  lastSafePos: { x: number; y: number };
};

type RemotePartnerActor = {
  id: CharacterSlotId;
  slot: 1 | 2;
  sprite: Phaser.Physics.Arcade.Sprite;
  animator: CharacterAnimator;
  target: SyncedPlayerSnapshot | null;
  pendingJustJumped: boolean;
  pendingJustLanded: boolean;
  pendingLandingSpeed: number;
};

const IDLE_INPUT: MovementInput = {
  moveX: 0,
  jumpPressed: false,
  jumpHeld: false,
  jumpJustReleased: false,
};

/**
 * Unified gameplay scene powered by RoomManager across all 10 connected locations.
 * Handles efficient room loading/unloading and multiplayer-safe transitions without
 * duplicating level logic.
 */
export class GameScene extends Phaser.Scene {
  private teamSession: TeamSession | null = null;
  private expeditionData: ExpeditionStartedPayload | null = null;
  private currentRoomId = "room_01";
  private initialSpawnKey = "default";
  private isRoomReady = false;
  private isTransitioning = false;
  private lastTransitionSeq = 0;

  private keyboardInput!: KeyboardInput;
  private collision!: PlatformCollision;
  private followCamera!: FollowCamera;
  private soundEvents!: AmbientSoundEvents;
  private roomAudio!: RoomAudioManager;
  private roomManager!: RoomManager;

  // Synchronized 2-player actors (or solo fallback)
  private localActor: LocalCharacterActor | null = null;
  private remotePartner: RemotePartnerActor | null = null;
  private soloSecondaryActor: LocalCharacterActor | null = null;
  private gameplaySync: GameplaySync | null = null;

  private pendingServerHurt = false;
  private pendingLocalHurtBySlot: Record<1 | 2, boolean> = { 1: false, 2: false };
  private pendingServerInteract = false;
  private lastListenerState: ListenerState | null = null;
  private listenerCueCooldownMs = 0;
  private wasExpeditionComplete = false;
  private localCameraFocusSlot: 1 | 2 = 1;
  private localDoorOpen = false;
  private localCheckpointId: string | null = null;
  private localDiscoveredSecrets = new Set<string>();
  private localCollectedShards = new Set<string>();
  private localDroppedShards: Array<{ id: string; x: number; y: number; spawnX: number; spawnY: number; pickupGraceMs: number }> = [];
  private localShardCurrency = 0;
  private localSpentShards = 0;
  private localPurchasedShopItems = new Set<string>();
  private localEquippedWeaponStyle: WeaponStyleId = "claw";
  private localDiscoveredRegions = new Set<string>(["awakening"]);
  private localOpenedFlags = new Set<string>();
  private localOpenDoors = new Set<string>();
  private localActivatedShelters = new Set<string>();
  private localExploredTransitions = new Set<string>();
  private lastSavedDiscoverySig = "";
  private localCaretakerLine = 0;
  private latestWorldSnapshot: WorldSnapshot | null = null;
  private worldMapOverlay: WorldMapOverlay | null = null;
  private shopOverlay: ShopOverlay | null = null;
  private bossHealthBar: BossHealthBar | null = null;
  private lastBossBannerState: string = "dormant";
  private latestDynamicHazards: Array<{
    kind: "spikes" | "crushing_gate" | "rotating_blade" | "water_jet" | "spore_burst";
    hitbox: RectBounds;
  }> = [];

  // Stage 4 shared team health (5 hearts = 10 half-hearts), Echo meter, combat & personality timers
  private localSharedHalfHearts = 10;
  private localEchoMeter = 0;
  private localHurtCooldownMs = 0;
  private localAttackCooldownBySlot: Record<1 | 2, number> = { 1: 0, 2: 0 };
  private localTrainingHits = 0;
  private localLastTrainingHitTime = 0;
  private localTrainingById = new Map<string, { hits: number; lastHitTime: number }>();
  private localResonanceAmberMs = 0;
  private localResonanceCyanMs = 0;
  private localResonanceFeedback: EchoResonanceFeedbackKind | null = null;
  private localResonanceFeedbackSeq = 0;
  private localTransitionLockMs = 0;
  private localLastCheckpointPos: {
    roomId: string;
    checkpointId: string | null;
    spawnA: { x: number; y: number };
    spawnB: { x: number; y: number };
  } | null = null;
  private readonly headPatCoordinator = new HeadPatCoordinator();
  private pendingHeadPatBySlot: Record<1 | 2, "pat" | "react" | null> = {
    1: null,
    2: null,
  };
  private onlineHeadPatNoticeCooldownMs = 0;

  // HUD & overlays
  private hudRoot: HTMLDivElement | null = null;
  private hudHeaderTitleEl: HTMLSpanElement | null = null;
  private hudAnimStateEl: HTMLSpanElement | null = null;
  private hudHeadPatDiagEl: HTMLSpanElement | null = null;
  private hudListenerEl: HTMLSpanElement | null = null;
  private hudPartnerBadgeEl: HTMLSpanElement | null = null;
  private hudHeartsEl: HTMLDivElement | null = null;
  private hudEchoFillEl: HTMLDivElement | null = null;
  private hudEchoValEl: HTMLSpanElement | null = null;
  private hudShardsEl: HTMLSpanElement | null = null;
  private hudShardsPillEl: HTMLElement | null = null;
  private lastDisplayedWallet = -1;
  private hudDevBadgeEl: HTMLSpanElement | null = null;
  private hudPromptEl: HTMLDivElement | null = null;
  private hudBannerEl: HTMLDivElement | null = null;
  private hudTitleCardEl: HTMLDivElement | null = null;
  private audioModalEl: HTMLDivElement | null = null;
  private reconnectOverlayEl: HTMLDivElement | null = null;
  private reconnectBtnEl: HTMLButtonElement | null = null;
  private pauseModalEl: HTMLDivElement | null = null;
  private bannerTimer: number | null = null;
  private titleCardTimer: number | null = null;
  private unsubscribeAudioSettings: (() => void) | null = null;
  private unsubscribeUiSettings: (() => void) | null = null;
  private unsubscribeOrientationGuard: (() => void) | null = null;
  private isMobileUi = false;
  private isMobilePaused = false;
  private isPortraitBlocked = false;
  private isExitingToMenu = false;
  private touchInput: TouchInputController | null = null;
  private readonly onViewportChange = (): void => {
    this.syncResponsiveUiState();
  };

  constructor() {
    super({ key: "GameScene" });
  }

  create(data?: GameSceneData): void {
    this.teamSession = data?.teamSession ?? null;
    this.expeditionData = data?.expedition ?? null;
    this.currentRoomId =
      data?.roomId ?? data?.expedition?.currentRoomId ?? "room_01";
    this.initialSpawnKey = data?.spawnKey ?? "default";
    this.isRoomReady = false;
    this.isTransitioning = false;
    this.lastTransitionSeq = 0;

    this.localActor = null;
    this.remotePartner = null;
    this.soloSecondaryActor = null;
    this.gameplaySync = null;
    this.pendingServerHurt = false;
    this.pendingServerInteract = false;
    this.lastListenerState = null;
    this.listenerCueCooldownMs = 0;
    this.wasExpeditionComplete = false;
    this.localCameraFocusSlot = 1;
    this.localDoorOpen = false;
    this.localCheckpointId = null;
    this.localDiscoveredSecrets.clear();
    this.localDroppedShards = [];
    this.localCollectedShards.clear();
    this.localShardCurrency = 0;
    this.localSpentShards = 0;
    this.lastDisplayedWallet = -1;
    this.localPurchasedShopItems.clear();
    this.localEquippedWeaponStyle = "claw";
    const savedDiscovery = WorldDiscoveryStorage.load();
    this.localDiscoveredRegions = new Set<string>([
      "awakening",
      ...savedDiscovery.discoveredRegions,
    ]);
    this.localOpenedFlags.clear();
    this.localOpenDoors.clear();
    this.localActivatedShelters = new Set<string>(savedDiscovery.activatedShelters);
    this.localExploredTransitions = new Set<string>(savedDiscovery.exploredTransitions);
    this.lastSavedDiscoverySig = "";
    this.latestWorldSnapshot = null;
    this.localCaretakerLine = 0;
    this.localSharedHalfHearts = 10;
    this.localEchoMeter = 0;
    this.localHurtCooldownMs = 0;
    this.localAttackCooldownBySlot = { 1: 0, 2: 0 };
    this.localTrainingHits = 0;
    this.localLastTrainingHitTime = 0;
    this.localTrainingById.clear();
    this.localResonanceAmberMs = 0;
    this.localResonanceCyanMs = 0;
    this.localResonanceFeedback = null;
    this.localResonanceFeedbackSeq = 0;
    this.localTransitionLockMs = 0;
    this.localLastCheckpointPos = null;
    this.headPatCoordinator.reset();
    this.pendingHeadPatBySlot = { 1: null, 2: null };
    this.onlineHeadPatNoticeCooldownMs = 0;
    SoundEngine.installGestureUnlock();
    MenuMusicManager.fadeOut(1.1);

    this.keyboardInput = new KeyboardInput(this);
    this.collision = new PlatformCollision(this);
    this.followCamera = new FollowCamera(this, 3200, 960);
    this.soundEvents = new AmbientSoundEvents(this);
    this.roomAudio = new RoomAudioManager();
    this.roomManager = new RoomManager(
      this,
      this.collision,
      this.followCamera,
      this.roomAudio
    );

    const isMultiplayer = Boolean(this.teamSession && this.expeditionData);
    this.isMobileUi = isMobileTouchUiEnabled();
    this.isMobilePaused = false;
    this.isPortraitBlocked = mobileOrientationGuard.sync();
    this.isExitingToMenu = false;
    this.createHud("Loading...", isMultiplayer);
    if (this.isMobileUi) {
      this.touchInput = new TouchInputController(document.body);
    }
    this.worldMapOverlay = new WorldMapOverlay(() => {
      this.worldMapOverlay?.setOpen(false);
    });
    this.shopOverlay = new ShopOverlay({
      parent: this.hudRoot ?? document.body,
      onPurchase: (itemId) => this.handleShopPurchase(itemId),
      onSelectItem: (itemId) => {
        this.roomManager.getActiveRoom()?.triggerInteractionEffect(`select_${itemId}`);
      },
      onEquipWeaponStyle: (style) => {
        this.localEquippedWeaponStyle = style;
        this.gameplaySync?.sendShopEquipStyle(style);
        this.roomManager.getActiveRoom()?.triggerInteractionEffect(`select_${style}`);
      },
      getEquippedWeaponStyle: () =>
        this.latestWorldSnapshot?.shopState?.equippedWeaponStyle ??
        this.localEquippedWeaponStyle,
      onAdviceOpened: () => {
        this.roomManager.getActiveRoom()?.triggerInteractionEffect("select_echo_amplifier");
      },
      onBrowseOpened: () => {
        this.roomManager.getActiveRoom()?.triggerInteractionEffect("shop_open");
      },
      onClose: () => {
        this.shopOverlay?.close();
        this.roomManager.setShopOpen(false);
        this.roomManager.getActiveRoom()?.triggerInteractionEffect("shop_close");
      },
    });
    this.unsubscribeUiSettings = SettingsStore.subscribe(() => {
      this.isMobileUi = isMobileTouchUiEnabled();
      this.syncResponsiveUiState();
    });
    this.unsubscribeOrientationGuard = mobileOrientationGuard.subscribe(() => {
      this.syncResponsiveUiState();
    });
    if (typeof window !== "undefined") {
      window.addEventListener("orientationchange", this.onViewportChange);
      window.addEventListener("resize", this.onViewportChange);
    }
    this.syncResponsiveUiState();

    void this.initializeWorld(isMultiplayer);

    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
  }

  override update(time: number, delta: number): void {
    const activeRoom = this.roomManager.getActiveRoom();
    if (!this.isRoomReady || !activeRoom || !this.localActor) {
      return;
    }

    const focusActor =
      !this.gameplaySync &&
      this.localCameraFocusSlot === 2 &&
      this.soloSecondaryActor
        ? this.soloSecondaryActor
        : this.localActor;
    const localSprite = this.localActor.controller.getSprite();
    const focusSprite = focusActor.controller.getSprite();
    const focusBody = focusSprite.body as Phaser.Physics.Arcade.Body | null;
    const partnerPos =
      this.remotePartner && this.remotePartner.target?.connected
        ? { x: this.remotePartner.sprite.x, y: this.remotePartner.sprite.y }
        : this.soloSecondaryActor
        ? {
            x: this.soloSecondaryActor.controller.getSprite().x,
            y: this.soloSecondaryActor.controller.getSprite().y,
          }
        : null;

    activeRoom.updateVisuals(
      time,
      delta,
      { x: localSprite.x, y: localSprite.y },
      partnerPos
    );

    if (activeRoom.blueprint.roomId === "room_04") {
      const zone =
        localSprite.y > 1090
          ? "depths"
          : localSprite.x >= 4180
            ? "arena"
            : localSprite.x >= 2700 && localSprite.x <= 3460
              ? "greenhouse"
              : Math.abs(localSprite.x - 1475) < 220 ||
                  Math.abs(localSprite.x - 2475) < 180 ||
                  Math.abs(localSprite.x - 3520) < 160
                ? "waterfall"
                : "forest";
      this.roomAudio.setHollowBloomZone(zone);
    }

    if (!this.isTransitioning) {
      this.latestDynamicHazards = activeRoom.trapsView.update(
        delta,
        [
          localSprite,
          this.soloSecondaryActor ? this.soloSecondaryActor.controller.getSprite() : null,
        ],
        Boolean(this.gameplaySync)
      );
      this.followCamera.update(
        delta,
        focusBody?.velocity.x ?? 0,
        focusBody?.velocity.y ?? 0
      );
    }

    if (this.listenerCueCooldownMs > 0) {
      this.listenerCueCooldownMs = Math.max(0, this.listenerCueCooldownMs - delta);
    }
    if (this.localHurtCooldownMs > 0) {
      this.localHurtCooldownMs = Math.max(0, this.localHurtCooldownMs - delta);
    }
    if (this.onlineHeadPatNoticeCooldownMs > 0) {
      this.onlineHeadPatNoticeCooldownMs = Math.max(
        0,
        this.onlineHeadPatNoticeCooldownMs - delta
      );
    }
    for (const s of [1, 2] as const) {
      if (this.localAttackCooldownBySlot[s] > 0) {
        this.localAttackCooldownBySlot[s] = Math.max(
          0,
          this.localAttackCooldownBySlot[s] - delta
        );
      }
    }
    if (this.localTransitionLockMs > 0) {
      this.localTransitionLockMs = Math.max(0, this.localTransitionLockMs - delta);
    }

    this.syncResponsiveUiState();

    if (this.gameplaySync) {
      this.updateMultiplayerFrame(delta, activeRoom);
    } else {
      this.updateSoloFrame(delta, activeRoom);
    }
  }

  private async initializeWorld(isMultiplayer: boolean): Promise<void> {
    const loaded = await this.roomManager.loadRoom(this.currentRoomId);
    if (!this.scene.isActive()) {
      return;
    }

    const bp = loaded.blueprint;
    const defaultSpawn = bp.spawns[this.initialSpawnKey] ?? bp.spawns.default;
    if (this.hudHeaderTitleEl) {
      this.hudHeaderTitleEl.textContent = bp.title;
    }

    if (isMultiplayer && this.teamSession && this.expeditionData) {
      const myEntry =
        this.expeditionData.players.find(
          (p) => p.sessionId === this.teamSession?.mySessionId
        ) ?? this.expeditionData.players[0];

      const partnerEntry =
        this.expeditionData.players.find(
          (p) => p.sessionId !== myEntry.sessionId
        ) ?? this.expeditionData.players[1];

      const mySpawn =
        myEntry.slot === 1 ? defaultSpawn.spawnA : defaultSpawn.spawnB;
      const partnerSpawn =
        partnerEntry.slot === 1 ? defaultSpawn.spawnA : defaultSpawn.spawnB;

      this.localActor = this.createLocalActor(
        myEntry.characterId,
        myEntry.slot,
        mySpawn.x,
        mySpawn.y,
        myEntry.characterId === "character_a" ? 0x38bdf8 : 0x2dd4bf
      );

      this.remotePartner = this.createRemotePartner(
        partnerEntry.characterId,
        partnerEntry.slot,
        partnerSpawn.x,
        partnerSpawn.y,
        partnerEntry.characterId === "character_a" ? 0x38bdf8 : 0x2dd4bf
      );

      this.followCamera.follow(this.localActor.controller.getSprite(), true);

      this.gameplaySync = new GameplaySync(this.teamSession.getRoom(), {
        onSnapshot: (snapshot) => this.handleWorldSnapshot(snapshot),
        onHurt: (payload) => {
          this.pendingServerHurt = true;
          const listenerX = this.localActor?.controller.getSprite().x ?? 0;
          GameSoundEffects.playHurt(listenerX, listenerX);
          if (payload.respawn && this.localActor) {
            this.localActor.controller.resetPosition(
              payload.respawn.x,
              payload.respawn.y
            );
          } else if (payload.knockbackDir && this.localActor) {
            const sp = this.localActor.controller.getSprite();
            const body = sp.body as Phaser.Physics.Arcade.Body | null;
            if (body) {
              body.setVelocity(payload.knockbackDir * 195, -165);
            }
            sp.setTint(0xfca5a5);
            this.time.delayedCall(180, () => {
              if (sp.active) sp.clearTint();
            });
          }
        },
        onStompBounce: (payload) => {
          if (this.localActor) {
            const sp = this.localActor.controller.getSprite();
            const body = sp.body as Phaser.Physics.Arcade.Body | null;
            if (body) {
              body.setVelocityY(-460);
            }
            GameSoundEffects.playDoubleJump(payload.x || sp.x, sp.x);
          }
        },
        onInteractionEffect: (effect) => {
          this.pendingServerInteract = true;
          const active = this.roomManager.getActiveRoom();
          const listenerX = this.localActor?.controller.getSprite().x;
          active?.triggerInteractionEffect(effect, listenerX);
          if (effect === "npc_talk" && active?.blueprint.npc) {
            GameSoundEffects.playCaretakerChime(
              active.blueprint.npc.x,
              listenerX ?? active.blueprint.npc.x
            );
          } else if (effect === "echo_nest_heal" && active?.blueprint.crystal) {
            GameSoundEffects.playEchoNestRest(
              active.blueprint.crystal.x,
              listenerX ?? active.blueprint.crystal.x
            );
          } else if (effect === "lever_pulled") {
            this.showBanner("Ancient Mechanism Activated");
          } else if (effect === "shortcut_opened") {
            this.showBanner("Shortcut Opened");
          }
        },
        onShopOpened: (payload) => {
          const active = this.roomManager.getActiveRoom();
          const listenerX = this.localActor?.controller.getSprite().x;
          active?.triggerInteractionEffect("shop_open", listenerX);
          if (active?.blueprint.npc) {
            GameSoundEffects.playCaretakerChime(
              active.blueprint.npc.x,
              listenerX ?? active.blueprint.npc.x
            );
          }
          const npcId = active?.blueprint.npc?.id;
          this.roomManager.setShopOpen(true);
          this.shopOverlay?.open(
            this.latestWorldSnapshot,
            payload.greeting,
            npcId === "r5_shopkeeper" ? "archives" : "sanctuary"
          );
        },
        onShopReaction: (kind) => {
          this.roomManager.getActiveRoom()?.triggerInteractionEffect(kind);
        },
        onCheckpointActivated: () => {
          const listenerX = this.localActor?.controller.getSprite().x ?? 0;
          GameSoundEffects.playCheckpointLit(listenerX, listenerX);
          this.showBanner("Sanctuary Checkpoint Lit");
        },
        onSecretDiscovered: () => {
          this.showBanner("Secret Path Discovered");
        },
        onEchoShardCollected: (evt) => {
          this.showBanner(
            `Echo Shard Collected! (${evt.collectedCount} / ${evt.roomShardCount})`
          );
        },
        onRoomTransition: (payload) => {
          void this.handleServerRoomTransition(payload);
        },
        onPartnerConnection: (info) => {
          this.updatePartnerBadge(
            info.connected
              ? "Partner: Connected"
              : info.reconnecting
              ? "Partner: Reconnecting..."
              : "Partner: Left"
          );
          this.showBanner(info.message);
        },
        onNotice: (message) => {
          this.showBanner(message);
        },
        onSoundWave: (wave) => {
          spawnSoundWaveVisual(this, wave);
        },
        onCoopHeadPat: (ev) => {
          if (this.localActor && this.localActor.slot) {
            if (ev.ashSessionId === this.teamSession?.mySessionId) {
              this.pendingHeadPatBySlot[this.localActor.slot] = "pat";
              this.localActor.lastFacing = ev.ashFacing;
            } else if (ev.frostSessionId === this.teamSession?.mySessionId) {
              this.pendingHeadPatBySlot[this.localActor.slot] = "react";
              this.localActor.lastFacing = ev.frostFacing;
            }
          }
          if (this.remotePartner) {
            const partnerSlot = this.remotePartner.slot;
            if (partnerSlot && ev.ashSessionId !== this.teamSession?.mySessionId) {
              this.pendingHeadPatBySlot[partnerSlot] = "pat";
            } else if (partnerSlot) {
              this.pendingHeadPatBySlot[partnerSlot] = "react";
            }
          }
          spawnHeadPatSparkle(this, ev.frostX, ev.frostY, ev.ashFacing);
          this.updateHeadPatDiag("triggered (online sync)");
        },
        onEchoClawSwing: (swing) => {
          const isMe = swing.bySessionId === this.teamSession?.mySessionId;
          const listenerX = this.localActor?.controller.getSprite().x ?? swing.x;
          const isAmber = swing.characterId === "character_a";
          if (!isMe) {
            GameSoundEffects.playClawSlash(isAmber, swing.x, listenerX);
            spawnEchoClawSlashFX(
              this,
              swing.characterId,
              swing.x,
              swing.y,
              swing.direction,
              swing.hits
            );
          } else if (swing.hits.length > 0) {
            spawnEchoClawSlashFX(
              this,
              swing.characterId,
              swing.x,
              swing.y,
              swing.direction,
              swing.hits
            );
          }
          if (swing.hits.length > 0) {
            GameSoundEffects.playClawHit(isAmber, swing.hits[0].x, listenerX);
            const active = this.roomManager.getActiveRoom();
            if (swing.hits.some((h) => h.kind === "training_target")) {
              active?.objectsView.triggerTrainingHit(
                isAmber ? 0xfbbf24 : 0x67e8f9
              );
            }
          }
        },
        onPebbleThrown: (pebble) => {
          spawnPebbleArcVisual(this, pebble);
          const localX = this.localActor?.controller.getSprite().x ?? pebble.impactX;
          window.setTimeout(() => {
            if (this.scene.isActive()) {
              GameSoundEffects.playPebbleImpact(pebble.soundKind, pebble.impactX, localX);
            }
          }, 310);
        },
        onDisconnected: () => {
          this.showDisconnectOverlay();
        },
      });
      if (WorldDiscoveryStorage.hasSavedProgress()) {
        this.gameplaySync.sendRestoreDiscovery(WorldDiscoveryStorage.load());
      }
    } else {
      const urlParams = new URLSearchParams(window.location.search);
      const qx = Number(urlParams.get("testX"));
      const qy = Number(urlParams.get("testY"));
      const hasCustomSpawn =
        Number.isFinite(qx) &&
        Number.isFinite(qy) &&
        qx > 60 &&
        qx < bp.worldWidth - 60 &&
        qy > 60 &&
        qy < bp.worldHeight - 40;
      const sxA = hasCustomSpawn ? qx : defaultSpawn.spawnA.x;
      const syA = hasCustomSpawn ? qy : defaultSpawn.spawnA.y;
      const sxB = hasCustomSpawn ? Math.min(bp.worldWidth - 80, qx + 58) : defaultSpawn.spawnB.x;
      const syB = hasCustomSpawn ? qy : defaultSpawn.spawnB.y;
      this.localActor = this.createLocalActor(
        "character_a",
        1,
        sxA,
        syA,
        0x38bdf8
      );
      this.soloSecondaryActor = this.createLocalActor(
        "character_b",
        2,
        sxB,
        syB,
        0x2dd4bf
      );
      this.followCamera.follow(this.localActor.controller.getSprite(), true);
      this.localDiscoveredRegions.add(bp.regionId ?? bp.roomId);
      this.persistDiscovery();
      if (this.soloSecondaryActor) {
        this.updateLocalCoopWorld(loaded, this.localActor, this.soloSecondaryActor);
      }
      if (typeof window !== "undefined") {
        const qp = new URLSearchParams(window.location.search);
        const testShards = Number(qp.get("testShards") ?? "0");
        if (Number.isFinite(testShards) && testShards > 0) {
          this.localShardCurrency = Math.floor(testShards);
          this.updateVitalsHud();
        }
        if (qp.get("testShopOpen") === "1" && bp.npc?.id === "r2_shopkeeper") {
          this.roomManager.setShopOpen(true);
          loaded.triggerInteractionEffect("shop_open", sxA);
          this.shopOverlay?.open(this.latestWorldSnapshot, undefined, "sanctuary");
        }
      }
    }

    this.isRoomReady = true;
    this.cameras.main.fadeIn(420, 3, 7, 10);
    this.followCamera.playEntranceFraming();
    this.showRoomTitleCard(bp.title, bp.order);
  }

  private fadeCameraOut(durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      if (!this.scene.isActive()) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) {
          return;
        }
        settled = true;
        resolve();
      };
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done);
      this.cameras.main.fadeOut(durationMs, 3, 7, 10);
      window.setTimeout(done, durationMs + 80);
    });
  }

  private async handleServerRoomTransition(
    payload: RoomTransitionPayload
  ): Promise<void> {
    if (
      this.isTransitioning ||
      payload.transitionSeq <= this.lastTransitionSeq
    ) {
      return;
    }

    this.isTransitioning = true;
    this.lastTransitionSeq = payload.transitionSeq;
    this.shopOverlay?.close();

    try {
      GameSoundEffects.playShopDoor();
      await this.fadeCameraOut(240);
      if (!this.scene.isActive()) {
        return;
      }

      const loaded = await this.roomManager.loadRoom(payload.roomId);
      if (!this.scene.isActive()) {
        return;
      }

      this.currentRoomId = loaded.blueprint.roomId;
      this.lastListenerState = null;
      if (this.hudHeaderTitleEl) {
        this.hudHeaderTitleEl.textContent = payload.roomTitle;
      }

      if (this.localActor) {
        const myPos =
          this.localActor.slot === 1 ? payload.spawnA : payload.spawnB;
        this.localActor.isClimbing = false;
        this.applyStandingHitbox(this.localActor);
        this.localActor.wasInWater = false;
        this.localActor.lastSafePos = { x: myPos.x, y: myPos.y };
        this.localActor.controller.resetPosition(myPos.x, myPos.y);
        this.followCamera.follow(this.localActor.controller.getSprite(), true);
      }

      if (this.remotePartner) {
        const partnerPos =
          this.remotePartner.slot === 1 ? payload.spawnA : payload.spawnB;
        this.remotePartner.target = null;
        this.remotePartner.sprite.setPosition(partnerPos.x, partnerPos.y);
      }

      this.followCamera.playEntranceFraming();
      this.cameras.main.fadeIn(360, 3, 7, 10);
      this.showRoomTitleCard(payload.roomTitle, loaded.blueprint.order);
    } finally {
      this.isTransitioning = false;
    }
  }

  private handleWorldSnapshot(snapshot: WorldSnapshot): void {
    if (
      snapshot.roomId !== this.currentRoomId &&
      !this.isTransitioning
    ) {
      void this.handleServerRoomTransition({
        roomId: snapshot.roomId,
        roomTitle: snapshot.roomTitle,
        spawnKey: "default",
        spawnA: snapshot.checkpointPos.spawnA,
        spawnB: snapshot.checkpointPos.spawnB,
        transitionSeq: this.lastTransitionSeq + 1,
      });
      return;
    }

    if (this.hudHeaderTitleEl) {
      this.hudHeaderTitleEl.textContent = snapshot.roomTitle;
    }

    const prevPurchasedCount =
      this.latestWorldSnapshot?.shopState?.purchasedIds?.length ?? 0;
    this.latestWorldSnapshot = snapshot;
    if (snapshot.sharedHealth) {
      this.localSharedHalfHearts = snapshot.sharedHealth.currentHalfHearts;
    }
    if (snapshot.echoMeter) {
      this.localEchoMeter = snapshot.echoMeter.current;
    }
    if (
      prevPurchasedCount >= 0 &&
      snapshot.shopState &&
      snapshot.shopState.purchasedIds.length > prevPurchasedCount
    ) {
      GameSoundEffects.playShopPurchase();
    }
    this.updateVitalsHud();
    this.persistDiscovery(
      snapshot.worldState.discoveredRegions,
      snapshot.worldState.exploredTransitions,
      snapshot.worldState.activatedShelters
    );
    const localX = this.localActor?.controller.getSprite().x;
    this.roomManager.applySnapshot(snapshot, localX);
    this.bossHealthBar?.sync(snapshot.boss ?? null);
    if (snapshot.boss) {
      const isKingKip = snapshot.boss.id === "boss_r6_king_kip";
      if (snapshot.boss.state === "entrance" && this.lastBossBannerState === "dormant") {
        this.showBanner(
          isKingKip
            ? "KING KIP — THE ECHO-CORRUPTED MONARCH"
            : "THE CORRUPTED KIP — THE VOID STALKER"
        );
      } else if (
        snapshot.boss.state === "phase_transition" &&
        this.lastBossBannerState !== "phase_transition"
      ) {
        if (isKingKip) {
          this.showBanner(
            snapshot.boss.phase === 3
              ? "PHASE III — THE ECHO-CORRUPTED MONARCH UNLEASHED!"
              : "PHASE II — ECHO UNBOUND!"
          );
        } else {
          this.showBanner(
            snapshot.boss.phase === 3
              ? "VOID FRENZY — CORRUPTION OVERLOAD!"
              : "CORRUPTION AWAKENS — PHASE II!"
          );
        }
      } else if (
        snapshot.boss.state === "defeated" &&
        this.lastBossBannerState !== "defeated"
      ) {
        this.showBanner(
          isKingKip
            ? "KING KIP DEFEATED — The Shattered Canopy Is Freed! (+50 Echo Shards)"
            : "THE CORRUPTED KIP DEFEATED — Bloomwarden Arena Purified! (+25 Echo Shards)"
        );
      }
      this.lastBossBannerState = snapshot.boss.state;
    } else {
      this.lastBossBannerState = "dormant";
    }
    if (this.worldMapOverlay?.isOpen()) {
      this.worldMapOverlay.render(snapshot);
    }
    if (this.shopOverlay?.isOpen()) {
      this.shopOverlay.render(snapshot);
    }

    if (snapshot.listener) {
      const lState = snapshot.listener.state;
      const listenerRefX = localX ?? snapshot.listener.x;
      if (lState !== this.lastListenerState) {
        this.lastListenerState = lState;
        this.listenerCueCooldownMs = 1600;
        GameSoundEffects.playListenerCue(lState, snapshot.listener.x, listenerRefX);
      } else if (
        this.listenerCueCooldownMs <= 0 &&
        (lState === "chasing" || lState === "listening" || lState === "sleeping")
      ) {
        this.listenerCueCooldownMs = lState === "chasing" ? 1300 : 3400;
        GameSoundEffects.playListenerCue(lState, snapshot.listener.x, listenerRefX);
      }
    } else {
      this.lastListenerState = null;
    }

    if (this.localActor) {
      const myCp =
        this.localActor.slot === 1
          ? snapshot.checkpointPos.spawnA
          : snapshot.checkpointPos.spawnB;
      if (snapshot.activeCheckpointId) {
        this.localActor.lastSafePos = { x: myCp.x, y: myCp.y };
      }
    }

    const mySid = this.teamSession?.mySessionId;
    const mySnapshot = snapshot.players.find((p) => p.sessionId === mySid);
    if (this.localActor && mySnapshot) {
      this.localActor.controller
        .getSprite()
        .setAlpha(mySnapshot.isHidden ? 0.52 : 1);
    }

    if (this.hudListenerEl) {
      if (snapshot.listener) {
        const suffix = mySnapshot?.isHidden ? " (Hidden)" : "";
        this.hudListenerEl.textContent = `${snapshot.listener.state}${suffix}`;
      } else {
        this.hudListenerEl.textContent = mySnapshot?.isHidden ? "silent (Hidden)" : "none";
      }
    }

    const remoteState = snapshot.players.find((p) => p.sessionId !== mySid);
    if (remoteState && this.remotePartner) {
      if (remoteState.justJumped) {
        this.remotePartner.pendingJustJumped = true;
      }
      if (remoteState.justLanded) {
        this.remotePartner.pendingJustLanded = true;
        this.remotePartner.pendingLandingSpeed = remoteState.landingSpeed;
      }
      this.remotePartner.target = remoteState;

      this.updatePartnerBadge(
        remoteState.connected
          ? "Partner: Connected"
          : remoteState.reconnecting
          ? "Partner: Reconnecting..."
          : "Partner: Offline"
      );
    }

    if (snapshot.expeditionComplete) {
      if (!this.wasExpeditionComplete) {
        this.wasExpeditionComplete = true;
        GameSoundEffects.playExpeditionComplete();
      }
      this.showBanner(
        "The Other World Reached — Demo Journey Complete! Explore freely or return to Menu."
      );
    }
  }

  private updateMultiplayerFrame(delta: number, activeRoom: LoadedRoom): void {
    if (!this.localActor || !this.gameplaySync || this.isTransitioning) {
      return;
    }

    const bp = activeRoom.blueprint;
    const rawKeyboard = this.keyboardInput.readAll();
    const rawTouch = this.touchInput ? this.touchInput.consumeSnapshot() : null;
    const rawControls = this.mergeExtendedWithTouch(rawKeyboard, rawTouch);
    const shopWasOpen = Boolean(this.shopOverlay?.isOpen());
    if (shopWasOpen && rawControls.mapClosePressed) {
      this.shopOverlay?.close();
    } else {
      const mapWasOpen = Boolean(this.worldMapOverlay?.isOpen());
      if (rawControls.mapTogglePressed || (mapWasOpen && rawControls.mapClosePressed)) {
        this.toggleWorldMap();
      }
    }
    const modalOpen =
      Boolean(this.worldMapOverlay?.isOpen()) ||
      Boolean(this.shopOverlay?.isOpen()) ||
      this.isMobilePaused ||
      this.isPortraitBlocked ||
      Boolean(this.audioModalEl && !this.audioModalEl.hidden);
    const controls = modalOpen
      ? {
          movement: IDLE_INPUT,
          verticalMove: 0 as const,
          walkHeld: false,
          crouchHeld: false,
          jumpOffClimbPressed: false,
          interactPressed: false,
          attackPressed: false,
          throwPebblePressed: false,
          hurtTestPressed: false,
          soundTestPressed: false,
          switchPressed: false,
          mapTogglePressed: false,
          mapClosePressed: false,
        }
      : rawControls;
    const sprite = this.localActor.controller.getSprite();

    const activeFlags = this.getActiveWorldFlags();
    const inWater = this.isInsideWaterZone(sprite.x, sprite.y - 20, bp, activeFlags);
    this.updateActorClimbState(
      this.localActor,
      controls.verticalMove,
      controls.jumpOffClimbPressed,
      bp
    );
    const effectiveCrawling = this.updateActorCrawlHitbox(
      this.localActor,
      controls.crouchHeld,
      !this.localActor.isClimbing && !inWater
    );

    let envMode: MovementEnvironmentMode = "normal";
    if (this.localActor.isClimbing) {
      envMode = "climbing";
    } else if (inWater) {
      envMode = "swimming";
    } else if (effectiveCrawling) {
      envMode = "crawling";
    }

    const motion = this.localActor.controller.update(delta, {
      ...controls.movement,
      environmentMode: envMode,
    });
    this.applyCurrentZoneForce(sprite, bp, activeFlags, delta);

    const surface = this.detectSurface(sprite.x, sprite.y, bp);
    if (!this.localActor.wasInWater && inWater) {
      GameSoundEffects.playWaterEntry(sprite.x, sprite.x);
    }
    this.localActor.wasInWater = inWater;

    if (motion.justDoubleJumped) {
      GameSoundEffects.playDoubleJump(sprite.x, sprite.x);
      this.spawnDoubleJumpRipple(sprite.x, sprite.y - 4);
    } else if (motion.justJumped) {
      GameSoundEffects.playJump(surface, sprite.x, sprite.x);
    }
    if (motion.justLanded) {
      GameSoundEffects.playLanding(surface, motion.landingSpeed, sprite.x, sprite.x);
    }
    if (envMode === "swimming" && (Math.abs(motion.velocityX) > 35 || Math.abs(motion.velocityY) > 35)) {
      GameSoundEffects.playSwimStroke(sprite.x, sprite.x);
    } else if (
      motion.isGrounded &&
      Math.abs(motion.velocityX) > 28 &&
      envMode !== "crawling"
    ) {
      GameSoundEffects.playFootstep(
        surface,
        sprite.x,
        sprite.x,
        Math.abs(motion.velocityX) > 155,
        false
      );
    }

    if (controls.interactPressed) {
      this.gameplaySync.sendInteractionRequest();
    }
    if (controls.throwPebblePressed) {
      GameSoundEffects.playPebbleThrow(sprite.x, sprite.x);
      this.gameplaySync.sendThrowPebble();
    }

    let attackRequested: AttackAnimState | null = null;
    if (
      controls.attackPressed &&
      !this.localActor.isClimbing &&
      envMode !== "swimming" &&
      this.localAttackCooldownBySlot[this.localActor.slot] <= 0
    ) {
      this.localAttackCooldownBySlot[this.localActor.slot] = 260;
      const dir = this.resolveAttackDirection(
        controls.movement.moveX,
        controls.verticalMove,
        motion.facing
      );
      attackRequested = this.toAttackAnimState(dir);
      const isAmber = this.localActor.id === "character_a";
      GameSoundEffects.playClawSlash(isAmber, sprite.x, sprite.x);
      spawnEchoClawSlashFX(
        this,
        this.localActor.id,
        sprite.x,
        sprite.y,
        dir
      );
      this.gameplaySync.sendEchoClawAttack(dir);
    }

    const partnerReadyPos =
      this.remotePartner && this.remotePartner.target?.connected
        ? { x: this.remotePartner.sprite.x, y: this.remotePartner.sprite.y }
        : null;
    const partnerRelDir: -1 | 0 | 1 =
      partnerReadyPos && Math.abs(partnerReadyPos.x - sprite.x) < 260
        ? partnerReadyPos.x >= sprite.x
          ? 1
          : -1
        : 0;

    // Live proximity diagnostic for online co-op (actual pat trigger comes cleanly from server coop_head_pat)
    if (this.remotePartner && this.remotePartner.target?.connected && !modalOpen) {
      const localBody = sprite.body as Phaser.Physics.Arcade.Body | null;
      const localBusy =
        this.localActor.isClimbing ||
        envMode === "swimming" ||
        envMode === "crawling" ||
        Boolean(attackRequested) ||
        this.pendingServerHurt ||
        this.pendingServerInteract;
      const diag = this.headPatCoordinator.update(
        delta,
        {
          characterId: this.localActor.id,
          x: sprite.x,
          y: sprite.y,
          vx: motion.velocityX,
          vy: motion.velocityY,
          grounded: Boolean(localBody && (localBody.blocked.down || localBody.touching.down)),
          busy: localBusy,
        },
        {
          characterId: this.remotePartner.id,
          x: this.remotePartner.sprite.x,
          y: this.remotePartner.sprite.y,
          vx: this.remotePartner.target.vx,
          vy: this.remotePartner.target.vy,
          grounded: this.remotePartner.target.isGrounded,
          busy:
            this.remotePartner.target.isClimbing ||
            this.remotePartner.target.isCrawling ||
            this.remotePartner.target.isSwimming ||
            this.remotePartner.target.animState === "hurt" ||
            this.remotePartner.target.animState === "interaction" ||
            this.remotePartner.target.animState.startsWith("attack_"),
        },
        this.latestWorldSnapshot?.listener?.state !== "chasing" &&
          this.latestWorldSnapshot?.listener?.state !== "attacking"
      );
      if (diag.triggered) {
        this.updateHeadPatDiag("triggered (awaiting sync)");
      } else {
        this.updateHeadPatDiag(
          diag.reason === "dwelling"
            ? `dwelling ${Math.round(diag.dwellProgress * 100)}%`
            : diag.reason
        );
      }
    } else {
      this.headPatCoordinator.reset();
      this.updateHeadPatDiag("partner_missing");
    }

    const headPatMode = this.pendingHeadPatBySlot[this.localActor.slot];
    this.pendingHeadPatBySlot[this.localActor.slot] = null;

    const hurtNow = this.pendingServerHurt;
    const interactNow = this.pendingServerInteract;
    this.pendingServerHurt = false;
    this.pendingServerInteract = false;

    const animState = this.localActor.animator.update(delta, {
      motion,
      isCrawling: envMode === "crawling" && motion.isGrounded,
      isClimbing: this.localActor.isClimbing,
      isClimbingMoving:
        this.localActor.isClimbing &&
        (controls.verticalMove !== 0 || controls.movement.moveX !== 0),
      isSwimming: envMode === "swimming",
      hurtRequested: hurtNow,
      interactRequested: interactNow,
      attackRequested,
      lowHealth: this.localSharedHalfHearts <= 2,
      partnerRelDir,
      headPatRequested: headPatMode === "pat",
      headPatReactRequested: headPatMode === "react",
    });

    if (motion.isGrounded && !inWater) {
      this.localActor.lastSafePos = { x: sprite.x, y: sprite.y - 8 };
    }
    if (sprite.y > bp.pitThresholdY) {
      this.recoverActorInsideRoom(this.localActor, bp);
    }

    this.gameplaySync.sendLocalState(delta, {
      x: sprite.x,
      y: sprite.y,
      vx: motion.velocityX,
      vy: motion.velocityY,
      facing: motion.facing,
      isGrounded: motion.isGrounded,
      isCrawling: envMode === "crawling" && motion.isGrounded,
      isClimbing: this.localActor.isClimbing,
      isSwimming: envMode === "swimming",
      justJumped: motion.justJumped,
      justLanded: motion.justLanded,
      landingSpeed: motion.landingSpeed,
      animState,
    });

    this.updateRemotePartner(delta);

    this.soundEvents.update(delta, sprite.x, sprite.y, (cue) => {
      if (Phaser.Math.Distance.Between(sprite.x, sprite.y, cue.x, cue.y) <= cue.radius) {
        this.localActor?.animator.reactToSound({
          direction: cue.x >= sprite.x ? 1 : -1,
          intensity: cue.intensity,
          wakeSleeping: cue.wakeSleeping,
        });
      }
    });

    if (this.hudAnimStateEl) {
      this.hudAnimStateEl.textContent = animState;
    }

    const body = sprite.body as Phaser.Physics.Arcade.Body;
    if (motion.isGrounded && !inWater && (!this.localActor.isCrawlHitboxActive || this.collision.hasOverheadStandingClearance(body))) {
      this.localActor.lastSafePos = { x: sprite.x, y: sprite.y - 8 };
    }
    if (sprite.y > bp.pitThresholdY) {
      this.recoverActorInsideRoom(this.localActor, bp);
    }

    const snapWs = this.latestWorldSnapshot?.worldState;
    const openedFlags = new Set([
      ...(snapWs?.activatedLevers ?? []),
      ...(snapWs?.openedShortcuts ?? []),
      ...(snapWs?.unlockedPassages ?? []),
    ]);
    const nearPartnerWaiting = Boolean(
      this.latestWorldSnapshot?.players.some(
        (p) => p.sessionId !== this.teamSession?.mySessionId && p.atExitGate
      )
    );
    this.updateContextualPrompt(bp, sprite.x, sprite.y, openedFlags, true, nearPartnerWaiting);
  }

  private updateSoloFrame(delta: number, activeRoom: LoadedRoom): void {
    if (!this.localActor || this.isTransitioning) {
      return;
    }

    const useDualKeyboard = SettingsStore.get().localTestDualControls;
    const rawTouch = this.touchInput ? this.touchInput.consumeSnapshot() : null;

    if (useDualKeyboard && this.soloSecondaryActor) {
      const dual = this.keyboardInput.readLocalTwoPlayer();
      const mergedP1 = this.mergeCharacterControls(dual.player1, rawTouch);
      const shopWasOpen = Boolean(this.shopOverlay?.isOpen());
      if (shopWasOpen && dual.mapClosePressed) {
        this.shopOverlay?.close();
      } else {
        const mapWasOpen = Boolean(this.worldMapOverlay?.isOpen());
        if (dual.mapTogglePressed || (mapWasOpen && dual.mapClosePressed)) {
          this.toggleWorldMap();
        }
      }
      const mapOpen =
        Boolean(this.worldMapOverlay?.isOpen()) ||
        Boolean(this.shopOverlay?.isOpen()) ||
        this.isMobilePaused ||
        this.isPortraitBlocked ||
        Boolean(this.audioModalEl && !this.audioModalEl.hidden);
      const idleChar: SingleCharacterControls = {
        movement: IDLE_INPUT,
        verticalMove: 0,
        crouchHeld: false,
        jumpOffClimbPressed: false,
        interactPressed: false,
        attackPressed: false,
      };

      if (!mapOpen && dual.switchCameraPressed) {
        this.localCameraFocusSlot = this.localCameraFocusSlot === 1 ? 2 : 1;
        const target =
          this.localCameraFocusSlot === 2
            ? this.soloSecondaryActor
            : this.localActor;
        this.followCamera.follow(target.controller.getSprite(), false);
        this.showBanner(`Camera following Player ${this.localCameraFocusSlot}`);
      }

      if (!mapOpen && this.localActor && this.soloSecondaryActor) {
        this.evaluateLocalHeadPatBeforeStep(
          delta,
          this.localActor,
          this.soloSecondaryActor,
          mergedP1,
          dual.player2,
          activeRoom.blueprint
        );
      }

      const p1Anim = this.stepLocalControlledActor(
        this.localActor,
        mapOpen ? idleChar : mergedP1,
        delta,
        activeRoom,
        false,
        this.soloSecondaryActor
      );
      this.stepLocalControlledActor(
        this.soloSecondaryActor,
        mapOpen ? idleChar : dual.player2,
        delta,
        activeRoom,
        false,
        this.localActor
      );

      if (this.hudAnimStateEl) {
        this.hudAnimStateEl.textContent = p1Anim;
      }

      this.updateLocalCoopWorld(activeRoom, this.localActor, this.soloSecondaryActor, delta);
      return;
    }

    const rawKeyboard = this.keyboardInput.readAll();
    const rawControls = this.mergeExtendedWithTouch(rawKeyboard, rawTouch);
    const shopWasOpen = Boolean(this.shopOverlay?.isOpen());
    if (shopWasOpen && rawControls.mapClosePressed) {
      this.shopOverlay?.close();
    } else {
      const mapWasOpen = Boolean(this.worldMapOverlay?.isOpen());
      if (rawControls.mapTogglePressed || (mapWasOpen && rawControls.mapClosePressed)) {
        this.toggleWorldMap();
      }
    }
    const mapOpen =
      Boolean(this.worldMapOverlay?.isOpen()) ||
      Boolean(this.shopOverlay?.isOpen()) ||
      this.isMobilePaused ||
      this.isPortraitBlocked ||
      Boolean(this.audioModalEl && !this.audioModalEl.hidden);
    const controls = mapOpen
      ? {
          movement: IDLE_INPUT,
          verticalMove: 0 as const,
          walkHeld: false,
          crouchHeld: false,
          jumpOffClimbPressed: false,
          interactPressed: false,
          attackPressed: false,
          throwPebblePressed: false,
          hurtTestPressed: false,
          soundTestPressed: false,
          switchPressed: false,
          mapTogglePressed: false,
          mapClosePressed: false,
        }
      : rawControls;

    if (controls.switchPressed && this.soloSecondaryActor) {
      const temp = this.localActor;
      this.localActor = this.soloSecondaryActor;
      this.soloSecondaryActor = temp;
      this.followCamera.follow(this.localActor.controller.getSprite(), false);
    }

    const actors = [this.localActor, this.soloSecondaryActor].filter(
      (a): a is LocalCharacterActor => Boolean(a)
    );

    if (!mapOpen && this.localActor && this.soloSecondaryActor) {
      this.evaluateLocalHeadPatBeforeStep(
        delta,
        this.localActor,
        this.soloSecondaryActor,
        {
          movement: controls.movement,
          verticalMove: controls.verticalMove,
          crouchHeld: controls.crouchHeld,
          jumpOffClimbPressed: controls.jumpOffClimbPressed,
          interactPressed: controls.interactPressed,
          attackPressed: controls.attackPressed,
        },
        {
          movement: IDLE_INPUT,
          verticalMove: 0,
          crouchHeld: false,
          interactPressed: false,
          attackPressed: false,
        },
        activeRoom.blueprint
      );
    }

    for (const actor of actors) {
      const isActive = actor === this.localActor;
      const singleCtrl: SingleCharacterControls = isActive
        ? {
            movement: controls.movement,
            verticalMove: controls.verticalMove,
            crouchHeld: controls.crouchHeld,
            jumpOffClimbPressed: controls.jumpOffClimbPressed,
            interactPressed: controls.interactPressed,
            attackPressed: controls.attackPressed,
          }
        : {
            movement: IDLE_INPUT,
            verticalMove: 0,
            crouchHeld: false,
            interactPressed: false,
            attackPressed: false,
          };

      const animState = this.stepLocalControlledActor(
        actor,
        singleCtrl,
        delta,
        activeRoom,
        isActive && controls.hurtTestPressed,
        actors.find((a) => a !== actor) ?? null
      );

      if (isActive && this.hudAnimStateEl) {
        this.hudAnimStateEl.textContent = animState;
      }
    }

    if (this.soloSecondaryActor) {
      this.updateLocalCoopWorld(activeRoom, this.localActor, this.soloSecondaryActor, delta);
    }
  }

  private stepLocalControlledActor(
    actor: LocalCharacterActor,
    ctrl: SingleCharacterControls,
    delta: number,
    activeRoom: LoadedRoom,
    hurtRequested = false,
    partnerActor: LocalCharacterActor | null = null
  ) {
    const bp = activeRoom.blueprint;
    const sprite = actor.controller.getSprite();
    const activeFlags = this.localOpenedFlags;
    const inWater = this.isInsideWaterZone(sprite.x, sprite.y - 20, bp, activeFlags);
    const wantsJumpOffClimb =
      ctrl.jumpOffClimbPressed ??
      (ctrl.movement.moveX !== 0 && ctrl.movement.jumpPressed);
    this.updateActorClimbState(
      actor,
      ctrl.verticalMove,
      wantsJumpOffClimb,
      bp
    );

    const nearCrystal = bp.crystal
      ? Math.hypot(sprite.x - bp.crystal.x, sprite.y - bp.crystal.y) <= 135
      : false;
    const npcRadius =
      bp.npc?.id === "r2_shopkeeper" || bp.npc?.id === "r5_shopkeeper" ? 185 : 155;
    const nearNpc = bp.npc
      ? Math.hypot(sprite.x - bp.npc.x, sprite.y - bp.npc.y) <= npcRadius
      : false;
    const nearLever = (bp.levers ?? []).find(
      (lv) =>
        !this.localOpenedFlags.has(lv.flagId) &&
        Math.abs(sprite.x - lv.x) <= 72 &&
        Math.abs(sprite.y - lv.y) <= 85
    );
    const nearGearSwitch = (bp.gearSwitches ?? []).find(
      (gs) => Math.hypot(sprite.x - gs.x, sprite.y - gs.y) <= 95
    );
    const nearShortcut = (bp.shortcutWalls ?? []).find(
      (sw) =>
        (sw.kind === "breakable" || sw.kind === "root_barrier") &&
        !this.localOpenedFlags.has(sw.flagId) &&
        Math.abs(sprite.x - sw.x) <= 92 &&
        sprite.y >= sw.y - 24 &&
        sprite.y <= sw.y + sw.height + 28
    );
    const nearInteractDoor =
      this.localTransitionLockMs <= 0
        ? bp.transitions.find(
            (t) =>
              t.triggerMode === "interact" &&
              (!t.requiresDoor || this.localDoorOpen) &&
              (!t.requiredFlag || this.localOpenedFlags.has(t.requiredFlag)) &&
              Math.abs(sprite.x - t.x) <= t.width * 0.7 &&
              sprite.y >= t.y - 12 &&
              sprite.y <= t.y + t.height + 24
          )
        : undefined;

    const triggerInteract = Boolean(
      ctrl.interactPressed &&
        (nearCrystal || nearNpc || nearLever || nearGearSwitch || nearShortcut || nearInteractDoor)
    );

    if (triggerInteract) {
      if (nearInteractDoor) {
        GameSoundEffects.playShopDoor();
        this.localExploredTransitions.add(`${bp.roomId}:${nearInteractDoor.id}`);
        this.persistDiscovery();
        void this.transitionLocalRoom(
          nearInteractDoor.targetRoomId,
          nearInteractDoor.targetSpawnKey
        );
      } else if (nearShortcut) {
        const sideOk =
          !nearShortcut.openFromSide ||
          nearShortcut.openFromSide === "any" ||
          (nearShortcut.openFromSide === "left" && sprite.x < nearShortcut.x) ||
          (nearShortcut.openFromSide === "right" && sprite.x > nearShortcut.x) ||
          (nearShortcut.openFromSide === "above" && sprite.y < nearShortcut.y + nearShortcut.height * 0.5) ||
          (nearShortcut.openFromSide === "below" && sprite.y > nearShortcut.y + nearShortcut.height * 0.5);
        if (sideOk) {
          this.localOpenedFlags.add(nearShortcut.flagId);
          activeRoom.triggerInteractionEffect("shortcut_opened", sprite.x);
          this.showBanner("Shortcut Broken Open!");
        } else {
          this.showBanner("Blocked from this side — find another route.");
        }
      } else if (nearLever) {
        const reqs = nearLever.requiredTimedFlags ?? [];
        const allReady = reqs.every((f) => activeRoom.trapsView.isGearFlagActive(f));
        if (reqs.length > 0 && !allReady) {
          this.showBanner("Awaken both Greenhouse Bloom Resonators first!");
        } else {
          this.localOpenedFlags.add(nearLever.flagId);
          activeRoom.triggerInteractionEffect("lever_pulled", sprite.x);
          this.showBanner(
            nearLever.flagId === "lever_overgrowth_east"
              ? "Three Bloom Resonators Aligned — Eastern Gate Unsealed!"
              : "Ancient Lever Pulled!"
          );
        }
      } else if (nearGearSwitch) {
        const dur = nearGearSwitch.timedDurationMs ?? 11000;
        activeRoom.trapsView.triggerGearSwitchLocal(nearGearSwitch.flagId, dur);
        GameSoundEffects.playCrystalPulse(nearGearSwitch.x, sprite.x);
        this.showBanner(
          nearGearSwitch.flagId.startsWith("bloom_res")
            ? `Bloom Resonator Awakened — ${Math.round(dur / 1000)}s!`
            : "Crusher Disabled — 11 Seconds!"
        );
      } else if (nearNpc && bp.npc) {
        if (bp.npc.id === "r2_shopkeeper" || bp.npc.id === "r5_shopkeeper") {
          activeRoom.triggerInteractionEffect("shop_open", sprite.x);
          GameSoundEffects.playCaretakerChime(bp.npc.x, sprite.x);
          this.roomManager.setShopOpen(true);
          this.shopOverlay?.open(
            this.latestWorldSnapshot,
            undefined,
            bp.npc.id === "r5_shopkeeper" ? "archives" : "sanctuary"
          );
        } else {
          activeRoom.triggerInteractionEffect("npc_talk", sprite.x);
          GameSoundEffects.playCaretakerChime(bp.npc.x, sprite.x);
          const lines = bp.isShelter
            ? [
                "Rest beside the Echo Nest below, little Kips. Its crystal remembers your warmth.",
                "Walk the Ancient Root Courtyard and cool cistern pools before venturing deeper.",
                "High above on the eastern terrace lies Bramble's Curio Shop and two Resonance Crystals — though the lower passage remains open.",
              ]
            : [
                "Rest beneath the amber lantern, little wanderers.",
                "Some paths drop back to earlier depths or open shortcuts.",
                "Look for levers and fractured stone barriers ahead.",
              ];
          this.showBanner(
            `${bp.npc.name}: "${lines[this.localCaretakerLine % lines.length]}"`
          );
          this.localCaretakerLine += 1;
        }
      } else if (nearCrystal && bp.crystal) {
        if (bp.isShelter) {
          this.localSharedHalfHearts = 10;
          const nestCp = bp.checkpoints[0];
          if (nestCp) {
            this.localCheckpointId = nestCp.id;
            this.localLastCheckpointPos = {
              roomId: bp.roomId,
              checkpointId: nestCp.id,
              spawnA: { x: nestCp.x - 36, y: nestCp.y },
              spawnB: { x: nestCp.x + 36, y: nestCp.y },
            };
            this.localActivatedShelters.add(bp.regionId ?? bp.roomId);
          }
          activeRoom.triggerInteractionEffect("echo_nest_heal", sprite.x);
          GameSoundEffects.playEchoNestRest(bp.crystal.x, sprite.x);
          this.showBanner("Rested at the Echo Nest — Team Health & Checkpoint Restored!");
        } else {
          activeRoom.triggerInteractionEffect("crystal_pulse", sprite.x);
        }
      }
    }

    const wantsCrouch =
      ctrl.crouchHeld &&
      !nearCrystal &&
      !nearNpc &&
      !nearLever &&
      !nearGearSwitch &&
      !nearShortcut &&
      !nearInteractDoor;
    const effectiveCrawling = this.updateActorCrawlHitbox(
      actor,
      wantsCrouch,
      !actor.isClimbing && !inWater
    );

    let envMode: MovementEnvironmentMode = "normal";
    if (actor.isClimbing) {
      envMode = "climbing";
    } else if (inWater) {
      envMode = "swimming";
    } else if (effectiveCrawling) {
      envMode = "crawling";
    }

    let attackRequested: AttackAnimState | null = null;
    if (
      ctrl.attackPressed &&
      !actor.isClimbing &&
      envMode !== "swimming" &&
      this.localAttackCooldownBySlot[actor.slot] <= 0
    ) {
      const activeStyle =
        this.localEquippedWeaponStyle === "echo_sword" &&
        this.localPurchasedShopItems.has("echo_sword")
          ? "echo_sword"
          : this.localEquippedWeaponStyle === "echo_dagger" &&
              this.localPurchasedShopItems.has("echo_dagger")
            ? "echo_dagger"
            : "claw";
      const hasAmplifier = this.localPurchasedShopItems.has("echo_amplifier");
      this.localAttackCooldownBySlot[actor.slot] =
        activeStyle === "echo_dagger" ? 165 : activeStyle === "echo_sword" ? 290 : 260;
      const curFacing = actor.lastFacing;
      const dir = this.resolveAttackDirection(
        ctrl.movement.moveX,
        ctrl.verticalMove,
        curFacing
      );
      attackRequested = this.toAttackAnimState(dir);
      const isAmber = actor.id === "character_a";
      GameSoundEffects.playClawSlash(isAmber, sprite.x, sprite.x);

      const baseHitbox = computeLocalClawHitbox(sprite.x, sprite.y, dir, curFacing);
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
      const hits: Array<{ x: number; y: number }> = [];

      const dummies =
        bp.trainingTargets ??
        (bp.trainingTarget ? [bp.trainingTarget] : []);
      for (const dummy of dummies) {
        const dummyBox = {
          left: dummy.x - 28,
          top: dummy.y - 74,
          width: 56,
          height: 74,
        };
        if (combatRectsOverlap(hitbox, dummyBox)) {
          const now = Date.now();
          const prev = this.localTrainingById.get(dummy.id) ?? { hits: 0, lastHitTime: 0 };
          this.localTrainingById.set(dummy.id, { hits: prev.hits + 1, lastHitTime: now });
          this.localTrainingHits += 1;
          this.localLastTrainingHitTime = now;
          this.localEchoMeter = Math.min(100, this.localEchoMeter + 12);
          hits.push({ x: dummy.x, y: dummy.y - 36 });
          activeRoom.objectsView.triggerTrainingHit(
            isAmber ? 0xfbbf24 : 0x67e8f9,
            dummy.id
          );
          GameSoundEffects.playClawHit(isAmber, dummy.x, sprite.x);
        }
      }

      const resonance = bp.echoResonancePuzzle;
      if (resonance && !this.localOpenedFlags.has(resonance.flagId)) {
        const amberBox = {
          left: resonance.amberCrystal.x - 32,
          top: resonance.amberCrystal.y - 78,
          width: 64,
          height: 78,
        };
        const cyanBox = {
          left: resonance.cyanCrystal.x - 32,
          top: resonance.cyanCrystal.y - 78,
          width: 64,
          height: 78,
        };

        if (combatRectsOverlap(hitbox, amberBox)) {
          if (actor.id === "character_a") {
            hits.push({ x: resonance.amberCrystal.x, y: resonance.amberCrystal.y - 38 });
            this.localResonanceAmberMs = resonance.syncWindowMs;
            if (this.localResonanceCyanMs > 0) {
              this.localResonanceAmberMs = 0;
              this.localResonanceCyanMs = 0;
              this.localResonanceFeedback = "solved";
              this.localResonanceFeedbackSeq += 1;
              this.localOpenedFlags.add(resonance.flagId);
              this.localEchoMeter = Math.min(100, this.localEchoMeter + 35);
              this.localSharedHalfHearts = 10;
              this.showBanner(
                "ECHO RESONANCE AWAKENED! Sanctuary Relic Vault Unsealed (+35 Echo & Restored)"
              );
            } else {
              this.localResonanceFeedback = "amber_armed";
              this.localResonanceFeedbackSeq += 1;
            }
          } else {
            this.localResonanceFeedback = "wrong_character";
            this.localResonanceFeedbackSeq += 1;
            this.showBanner("Amber Crystal answers Ash-Kip's Echo Claw!");
          }
        }

        if (
          !this.localOpenedFlags.has(resonance.flagId) &&
          combatRectsOverlap(hitbox, cyanBox)
        ) {
          if (actor.id === "character_b") {
            hits.push({ x: resonance.cyanCrystal.x, y: resonance.cyanCrystal.y - 38 });
            this.localResonanceCyanMs = resonance.syncWindowMs;
            if (this.localResonanceAmberMs > 0) {
              this.localResonanceAmberMs = 0;
              this.localResonanceCyanMs = 0;
              this.localResonanceFeedback = "solved";
              this.localResonanceFeedbackSeq += 1;
              this.localOpenedFlags.add(resonance.flagId);
              this.localEchoMeter = Math.min(100, this.localEchoMeter + 35);
              this.localSharedHalfHearts = 10;
              this.showBanner(
                "ECHO RESONANCE AWAKENED! Sanctuary Relic Vault Unsealed (+35 Echo & Restored)"
              );
            } else {
              this.localResonanceFeedback = "cyan_armed";
              this.localResonanceFeedbackSeq += 1;
            }
          } else {
            this.localResonanceFeedback = "wrong_character";
            this.localResonanceFeedbackSeq += 1;
            this.showBanner("Cyan Crystal answers Frost-Kip's Echo Claw!");
          }
        }
      }

      for (const sw of bp.shortcutWalls ?? []) {
        if ((sw.kind !== "breakable" && sw.kind !== "root_barrier") || this.localOpenedFlags.has(sw.flagId)) {
          continue;
        }
        const wallBox = {
          left: sw.x - sw.width / 2,
          top: sw.y,
          width: sw.width,
          height: sw.height,
        };
        if (combatRectsOverlap(hitbox, wallBox)) {
          const sideOk =
            !sw.openFromSide ||
            sw.openFromSide === "any" ||
            (sw.openFromSide === "right" && sprite.x >= sw.x + 4) ||
            (sw.openFromSide === "left" && sprite.x <= sw.x - 4);
          if (sideOk) {
            this.localOpenedFlags.add(sw.flagId);
            activeRoom.triggerInteractionEffect("shortcut_opened", sprite.x);
            this.showBanner("Shortcut Broken Open!");
            hits.push({ x: sw.x, y: sw.y + sw.height * 0.5 });
            GameSoundEffects.playClawHit(isAmber, sw.x, sprite.x);
          }
        }
      }

      const hitGear = activeRoom.trapsView.checkEchoClawGearSwitch({
        x: hitbox.left,
        y: hitbox.top,
        width: hitbox.width,
        height: hitbox.height,
      });
      if (hitGear) {
        activeRoom.trapsView.triggerGearSwitchLocal(
          hitGear.flagId,
          hitGear.timedDurationMs ?? 11000
        );
        this.localEchoMeter = Math.min(100, this.localEchoMeter + 8);
        this.showBanner("Crusher Disabled — 11 Seconds!");
        hits.push({ x: hitGear.x, y: hitGear.y - 36 });
        GameSoundEffects.playClawHit(isAmber, hitGear.x, sprite.x);
      }

      for (const prop of bp.breakableProps ?? []) {
        const flag = `broken_prop:${prop.id}`;
        if (this.localOpenedFlags.has(flag)) continue;
        const propBox = {
          left: prop.x - prop.width * 0.5,
          top: prop.y - prop.height,
          width: prop.width,
          height: prop.height,
        };
        if (combatRectsOverlap(hitbox, propBox)) {
          this.localOpenedFlags.add(flag);
          hits.push({ x: prop.x, y: prop.y - prop.height * 0.5 });
          GameSoundEffects.playClawHit(isAmber, prop.x, sprite.x);
          for (let s = 0; s < prop.shardDrop; s += 1) {
            const dropId = `${prop.id}_drop_${s + 1}`;
            if (this.localCollectedShards.has(dropId)) continue;
            const offset = prop.shardDrop === 2 ? (s === 0 ? -24 : 24) : 14;
            const dropX = Phaser.Math.Clamp(prop.x + offset, 80, bp.worldWidth - 80);
            let groundTop = prop.y;
            for (const c of bp.colliders) {
              if (dropX >= c.left + 8 && dropX <= c.left + c.width - 8 && c.top >= prop.y - 8 && c.top <= groundTop) {
                groundTop = c.top;
              }
            }
            this.localDroppedShards.push({
              id: dropId,
              x: dropX,
              y: groundTop - 18,
              spawnX: prop.x,
              spawnY: prop.y - 20,
              pickupGraceMs: 850,
            });
          }
          activeRoom.objectsView.syncDroppedShards(
            this.localDroppedShards,
            this.localCollectedShards,
            sprite.x
          );
        }
      }

      for (const enemyView of activeRoom.enemies.values()) {
        if (
          !(enemyView instanceof PebbleTumblerView) &&
          !(enemyView instanceof LanternMiteView)
        ) {
          continue;
        }
        if (enemyView.isDefeated()) {
          continue;
        }
        const eb = enemyView.getHitbox();
        const overlaps =
          hitbox.left < eb.x + eb.width &&
          hitbox.left + hitbox.width > eb.x &&
          hitbox.top < eb.y + eb.height &&
          hitbox.top + hitbox.height > eb.y;
        if (!overlaps) {
          continue;
        }
        const ec = enemyView.getCenter();
        if (this.isLineBlockedByColliders(sprite.x, sprite.y - 24, ec.x, ec.y, bp.colliders)) {
          continue;
        }
        if (enemyView.applyLocalHit(sprite.x)) {
          if (activeStyle === "echo_sword") {
            enemyView.applyLocalHit(sprite.x);
          }
          this.localEchoMeter = Math.min(100, this.localEchoMeter + (hasAmplifier ? 26 : 18));
          hits.push({ x: ec.x, y: ec.y });
          GameSoundEffects.playClawHit(isAmber, ec.x, sprite.x);
        }
      }

      if (activeRoom.bossView && !activeRoom.bossView.isDefeated()) {
        const isKingKip = activeRoom.bossView instanceof KingKipBossView;
        const bossDmg = (activeStyle === "echo_sword" ? 3 : 2) + (hasAmplifier ? 1 : 0);
        const bb = activeRoom.bossView.getHitbox();
        const bossOverlaps =
          hitbox.left < bb.left + bb.width &&
          hitbox.left + hitbox.width > bb.left &&
          hitbox.top < bb.top + bb.height &&
          hitbox.top + hitbox.height > bb.top;
        const bcx = bb.left + bb.width * 0.5;
        const bcy = bb.top + bb.height * 0.5;
        if (
          bossOverlaps &&
          !this.isLineBlockedByColliders(sprite.x, sprite.y - 24, bcx, bcy, bp.colliders)
        ) {
          const bossRes = activeRoom.bossView.applyLocalHit(sprite.x, bossDmg);
          if (bossRes.accepted) {
            this.localEchoMeter = Math.min(100, this.localEchoMeter + (hasAmplifier ? 24 : 16));
            hits.push({ x: bcx, y: bcy });
            GameSoundEffects.playClawHit(isAmber, bcx, sprite.x);
            if (bossRes.defeatedNow) {
              if (isKingKip) {
                this.localOpenedFlags.add("boss_r6_king_kip_defeated");
                if (!this.localOpenedFlags.has("boss_r6_king_kip_rewarded")) {
                  this.localOpenedFlags.add("boss_r6_king_kip_rewarded");
                  this.localShardCurrency += 50;
                }
                this.showBanner("KING KIP DEFEATED — The Shattered Canopy Is Freed! (+50 Echo Shards)");
              } else {
                this.localOpenedFlags.add("boss_r4_corrupted_kip_defeated");
                if (!this.localOpenedFlags.has("boss_r4_corrupted_kip_rewarded")) {
                  this.localOpenedFlags.add("boss_r4_corrupted_kip_rewarded");
                  this.localShardCurrency += 25;
                }
                this.showBanner("THE CORRUPTED KIP DEFEATED — Arena Purified! (+25 Echo Shards)");
              }
            }
          }
        }
        // Check King Kip's summoned minions (Echo-Glider & Ember-Stalker)
        if (activeRoom.bossView instanceof KingKipBossView) {
          const mRes = activeRoom.bossView.applyLocalMinionHit(hitbox, sprite.x, bossDmg);
          if (mRes.hit) {
            this.localEchoMeter = Math.min(100, this.localEchoMeter + 12);
            hits.push({ x: mRes.x, y: mRes.y - 24 });
            GameSoundEffects.playClawHit(isAmber, mRes.x, sprite.x);
            if (mRes.killed) {
              this.localShardCurrency += 1;
            }
          }
        }
      }

      spawnEchoClawSlashFX(this, actor.id, sprite.x, sprite.y, dir, hits);
    }

    const motion = actor.controller.update(delta, {
      ...ctrl.movement,
      environmentMode: envMode,
    });
    this.applyCurrentZoneForce(sprite, bp, activeFlags, delta);
    actor.lastFacing = motion.facing;

    const surface = this.detectSurface(sprite.x, sprite.y, bp);
    if (!actor.wasInWater && inWater) {
      GameSoundEffects.playWaterEntry(sprite.x, sprite.x);
    }
    actor.wasInWater = inWater;
    if (motion.justDoubleJumped) {
      GameSoundEffects.playDoubleJump(sprite.x, sprite.x);
      this.spawnDoubleJumpRipple(sprite.x, sprite.y - 4);
    } else if (motion.justJumped) {
      GameSoundEffects.playJump(surface, sprite.x, sprite.x);
    }
    if (motion.justLanded) {
      GameSoundEffects.playLanding(surface, motion.landingSpeed, sprite.x, sprite.x);
    }
    if (
      motion.isGrounded &&
      Math.abs(motion.velocityX) > 28 &&
      envMode !== "crawling"
    ) {
      GameSoundEffects.playFootstep(
        surface,
        sprite.x,
        sprite.x,
        Math.abs(motion.velocityX) > 155,
        false
      );
    }

    const pSprite = partnerActor?.controller.getSprite() ?? null;
    const partnerRelDir: -1 | 0 | 1 =
      pSprite && Math.abs(pSprite.x - sprite.x) < 260
        ? pSprite.x >= sprite.x
          ? 1
          : -1
        : 0;
    const headPatMode = this.pendingHeadPatBySlot[actor.slot];
    this.pendingHeadPatBySlot[actor.slot] = null;

    const effectiveHurtRequested = hurtRequested || this.pendingLocalHurtBySlot[actor.slot];
    this.pendingLocalHurtBySlot[actor.slot] = false;

    const animState = actor.animator.update(delta, {
      motion,
      isCrawling: envMode === "crawling" && motion.isGrounded,
      isClimbing: actor.isClimbing,
      isClimbingMoving:
        actor.isClimbing &&
        (ctrl.verticalMove !== 0 || ctrl.movement.moveX !== 0),
      isSwimming: envMode === "swimming",
      hurtRequested: effectiveHurtRequested,
      interactRequested: triggerInteract,
      attackRequested,
      lowHealth: this.localSharedHalfHearts <= 2,
      partnerRelDir,
      headPatRequested: headPatMode === "pat",
      headPatReactRequested: headPatMode === "react",
    });

    const body = sprite.body as Phaser.Physics.Arcade.Body;
    if (motion.isGrounded && !inWater && (!actor.isCrawlHitboxActive || this.collision.hasOverheadStandingClearance(body))) {
      actor.lastSafePos = { x: sprite.x, y: sprite.y - 8 };
    }
    if (sprite.y > bp.pitThresholdY) {
      this.recoverActorInsideRoom(actor, bp);
    }

    return animState;
  }

  private isLineBlockedByColliders(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colliders: ReadonlyArray<{ left: number; top: number; width: number; height: number }>
  ): boolean {
    for (let s = 1; s < 6; s += 1) {
      const t = s / 6;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      for (const c of colliders) {
        if (sx >= c.left && sx <= c.left + c.width && sy >= c.top && sy <= c.top + c.height) {
          return true;
        }
      }
    }
    return false;
  }

  private updateLocalCoopWorld(
    activeRoom: LoadedRoom,
    p1: LocalCharacterActor,
    p2: LocalCharacterActor,
    _deltaMs = 16
  ): void {
    const bp = activeRoom.blueprint;
    const s1 = p1.controller.getSprite();
    const s2 = p2.controller.getSprite();

    // Optional Echo Resonance window countdown in Local 2P
    const resPuzzle = bp.echoResonancePuzzle;
    if (resPuzzle && !this.localOpenedFlags.has(resPuzzle.flagId)) {
      const hadAmber = this.localResonanceAmberMs > 0;
      const hadCyan = this.localResonanceCyanMs > 0;
      if (hadAmber) {
        this.localResonanceAmberMs = Math.max(0, this.localResonanceAmberMs - _deltaMs);
      }
      if (hadCyan) {
        this.localResonanceCyanMs = Math.max(0, this.localResonanceCyanMs - _deltaMs);
      }
      if (
        (hadAmber && this.localResonanceAmberMs <= 0) ||
        (hadCyan && this.localResonanceCyanMs <= 0)
      ) {
        this.localResonanceAmberMs = 0;
        this.localResonanceCyanMs = 0;
        this.localResonanceFeedback = "missed";
        this.localResonanceFeedbackSeq += 1;
        this.showBanner(
          "Echo Resonance faded — strike both Amber and Cyan crystals together!"
        );
      }
    }

    // Step local Pebble Tumbler & Lantern Mite enemies in Solo / Local 2P
    const b1 = s1.body as Phaser.Physics.Arcade.Body | null;
    const b2 = s2.body as Phaser.Physics.Arcade.Body | null;
    const localEnemyTargets = [
      { x: s1.x, y: s1.y, vy: b1?.velocity.y ?? 0 },
      ...(s2 !== s1 ? [{ x: s2.x, y: s2.y, vy: b2?.velocity.y ?? 0 }] : []),
    ];
    for (const [enemyId, enemyView] of activeRoom.enemies.entries()) {
      if (enemyView instanceof PebbleTumblerView || enemyView instanceof LanternMiteView) {
        enemyView.stepLocal(
          _deltaMs,
          localEnemyTargets,
          (actorIdx, knockbackDir) => {
            if (this.localHurtCooldownMs > 0) return;
            this.localHurtCooldownMs = 1400;
            const victim = actorIdx === 1 && p2 !== p1 ? p2 : p1;
            this.pendingLocalHurtBySlot[victim.slot] = true;
            const vSprite = victim.controller.getSprite();
            const vBody = vSprite.body as Phaser.Physics.Arcade.Body | null;
            if (vBody) {
              vBody.setVelocity(knockbackDir * 195, -165);
            }
            vSprite.setTint(0xfca5a5);
            this.time.delayedCall(180, () => {
              if (vSprite.active) vSprite.clearTint();
            });
            GameSoundEffects.playHurt(vSprite.x, s1.x);
            if (!SettingsStore.get().devUnlimitedHealth) {
              this.localSharedHalfHearts = Math.max(0, this.localSharedHalfHearts - 1);
            }
            if (this.localSharedHalfHearts <= 0) {
              this.localSharedHalfHearts = 10;
              this.showBanner("Team Health Depleted — Restored at Checkpoint");
              const cp = bp.checkpoints.find((c) => c.id === this.localCheckpointId);
              const fallbackA = cp ? { x: cp.x - 24, y: cp.y } : bp.spawns.default.spawnA;
              const fallbackB = cp ? { x: cp.x + 24, y: cp.y } : bp.spawns.default.spawnB;
              p1.controller.resetPosition(fallbackA.x, fallbackA.y);
              if (p2 !== p1) p2.controller.resetPosition(fallbackB.x, fallbackB.y);
            }
          },
          (actorIdx) => {
            const stomper = actorIdx === 1 && p2 !== p1 ? p2 : p1;
            const sBody = stomper.controller.getSprite().body as Phaser.Physics.Arcade.Body | null;
            if (sBody) {
              sBody.setVelocityY(-460);
            }
            GameSoundEffects.playDoubleJump(stomper.controller.getSprite().x, s1.x);
          }
        );
        if (enemyView.isDefeated() && !this.localOpenedFlags.has(`enemy_drop:${enemyId}`)) {
          this.localOpenedFlags.add(`enemy_drop:${enemyId}`);
          const count = enemyView instanceof PebbleTumblerView ? 2 : 1;
          const center = enemyView.getCenter();
          const spec = bp.enemies.find((e) => e.id === enemyId);
          const minX = spec?.minX ?? center.x - 80;
          const maxX = spec?.maxX ?? center.x + 80;
          for (let i = 0; i < count; i += 1) {
            const dropId = `${enemyId}_drop_${i + 1}`;
            if (this.localCollectedShards.has(dropId)) continue;
            const spawnY =
              enemyView instanceof PebbleTumblerView
                ? center.y - (i === 0 ? 18 : 32)
                : center.y - 24;
            const offsetX =
              count === 2
                ? i === 0
                  ? -44
                  : 44
                : enemyId.charCodeAt(enemyId.length - 1) % 2 === 0
                  ? 36
                  : -36;
            const dropX = Phaser.Math.Clamp(center.x + offsetX, minX + 16, maxX - 16);
            let groundTop = spawnY + 24;
            let found = false;
            for (const c of bp.colliders) {
              if (dropX >= c.left + 8 && dropX <= c.left + c.width - 8 && c.top >= spawnY - 8) {
                if (!found || c.top < groundTop) {
                  groundTop = c.top;
                  found = true;
                }
              }
            }
            this.localDroppedShards.push({
              id: dropId,
              x: dropX,
              y: groundTop - 18,
              spawnX: center.x,
              spawnY,
              pickupGraceMs: 850,
            });
          }
          activeRoom.objectsView.syncDroppedShards(
            this.localDroppedShards,
            this.localCollectedShards,
            s1.x
          );
        }
      }
    }

    // Step Stage 04 Mini-Boss in Local 2P Test
    if (activeRoom.bossView) {
      const bossTargets = [
        { id: p1.id, x: s1.x, y: s1.y },
        ...(p2 !== p1 ? [{ id: p2.id, x: s2.x, y: s2.y }] : []),
      ];
      const bossHits = activeRoom.bossView.stepLocal(_deltaMs, bossTargets);
      for (const bHit of bossHits) {
        if (this.localHurtCooldownMs > 0) continue;
        this.localHurtCooldownMs = 1150;
        const victim = bHit.playerId === p2.id && p2 !== p1 ? p2 : p1;
        this.pendingLocalHurtBySlot[victim.slot] = true;
        const vSprite = victim.controller.getSprite();
        const vBody = vSprite.body as Phaser.Physics.Arcade.Body | null;
        if (vBody) {
          vBody.setVelocity(bHit.knockbackDir * 210, -175);
        }
        vSprite.setTint(0xfca5a5);
        this.time.delayedCall(180, () => {
          if (vSprite.active) vSprite.clearTint();
        });
        GameSoundEffects.playHurt(vSprite.x, s1.x);
        if (!SettingsStore.get().devUnlimitedHealth) {
          this.localSharedHalfHearts = Math.max(0, this.localSharedHalfHearts - bHit.halfHeartsCost);
        }
        if (this.localSharedHalfHearts <= 0) {
          this.localSharedHalfHearts = 10;
          this.showBanner("Team Health Depleted — Restored at Checkpoint");
          const cp = bp.checkpoints.find((c) => c.id === this.localCheckpointId);
          const fallbackA = cp ? { x: cp.x - 24, y: cp.y } : bp.spawns.default.spawnA;
          const fallbackB = cp ? { x: cp.x + 24, y: cp.y } : bp.spawns.default.spawnB;
          p1.controller.resetPosition(fallbackA.x, fallbackA.y);
          if (p2 !== p1) p2.controller.resetPosition(fallbackB.x, fallbackB.y);
          activeRoom.bossView.resetLocalForRetry();
          break;
        }
      }
      const bSnap = activeRoom.bossView.getSnapshot();
      const isKingKip = bSnap.id === "boss_r6_king_kip";
      this.bossHealthBar?.sync(bSnap);
      if (bSnap.state === "entrance" && this.lastBossBannerState === "dormant") {
        this.showBanner(
          isKingKip
            ? "KING KIP — THE ECHO-CORRUPTED MONARCH"
            : "THE CORRUPTED KIP — THE VOID STALKER"
        );
      } else if (bSnap.state === "phase_transition" && this.lastBossBannerState !== "phase_transition") {
        if (isKingKip) {
          this.showBanner(
            bSnap.phase === 3
              ? "PHASE III — THE ECHO-CORRUPTED MONARCH UNLEASHED!"
              : "PHASE II — ECHO UNBOUND!"
          );
        } else {
          this.showBanner(
            bSnap.phase === 3 ? "VOID FRENZY — CORRUPTION OVERLOAD!" : "CORRUPTION AWAKENS — PHASE II!"
          );
        }
      }
      this.lastBossBannerState = bSnap.state;
      activeRoom.hollowBloomArt?.setArenaCorruptedState(
        bSnap.state === "defeated" ? "purified" : bSnap.state === "dormant" ? "dormant" : "active",
        bSnap.phase
      );
      if (bSnap.state !== "dormant" && bSnap.state !== "defeated") {
        const lockMin = isKingKip ? 1940 : 4200;
        const lockMax = isKingKip ? 4660 : 6055;
        for (const actor of [p1, p2]) {
          const sp = actor.controller.getSprite();
          if (sp.x >= lockMin - 40 && sp.x <= lockMax + 40) {
            const clampedX = Math.max(lockMin, Math.min(lockMax, sp.x));
            if (clampedX !== sp.x) {
              actor.controller.resetPosition(clampedX, sp.y);
            }
          }
        }
      }
    } else {
      this.bossHealthBar?.sync(null);
      this.lastBossBannerState = "dormant";
    }

    // Check hazards in Local 2P Test (shared 5-heart team pool + dev invuln toggle)
    const allHazards = [
      ...bp.hazards.map((hz) => ({ kind: hz.kind, x: hz.x, y: hz.y, width: hz.width, height: hz.height })),
      ...this.latestDynamicHazards.map((dh) => ({
        kind: dh.kind,
        x: dh.hitbox.x,
        y: dh.hitbox.y,
        width: dh.hitbox.width,
        height: dh.hitbox.height,
      })),
    ];
    if (this.localHurtCooldownMs <= 0 && allHazards.length > 0) {
      for (const hz of allHazards) {
        const hitP1 =
          s1.x >= hz.x &&
          s1.x <= hz.x + hz.width &&
          s1.y >= hz.y &&
          s1.y <= hz.y + hz.height + 16;
        const hitP2 =
          s2.x >= hz.x &&
          s2.x <= hz.x + hz.width &&
          s2.y >= hz.y &&
          s2.y <= hz.y + hz.height + 16;
        if (hitP1 || hitP2) {
          this.localHurtCooldownMs = 1400;
          const victim = hitP1 ? p1 : p2;
          const vSprite = victim.controller.getSprite();
          GameSoundEffects.playHurt(vSprite.x, s1.x);
          if (!SettingsStore.get().devUnlimitedHealth) {
            this.localSharedHalfHearts = Math.max(0, this.localSharedHalfHearts - 1);
          }
          if (this.localSharedHalfHearts <= 0) {
            this.localSharedHalfHearts = 10;
            const target = this.localLastCheckpointPos;
            this.showBanner("Team Health Depleted — Restored at Checkpoint");
            if (target && target.roomId !== bp.roomId) {
              void this.transitionLocalRoom(target.roomId, "default");
              return;
            }
            const cp = bp.checkpoints.find((c) => c.id === this.localCheckpointId);
            const fallbackA = cp ? { x: cp.x - 24, y: cp.y } : bp.spawns.default.spawnA;
            const fallbackB = cp ? { x: cp.x + 24, y: cp.y } : bp.spawns.default.spawnB;
            p1.controller.resetPosition(fallbackA.x, fallbackA.y);
            p2.controller.resetPosition(fallbackB.x, fallbackB.y);
          } else {
            victim.controller.resetPosition(victim.lastSafePos.x, victim.lastSafePos.y);
          }
          break;
        }
      }
    }

    const onPlate = (
      sx: number,
      sy: number,
      plate: { x: number; y: number; width: number; height: number }
    ) =>
      Math.abs(sx - plate.x) <= plate.width * 0.55 &&
      Math.abs(sy - (plate.y + plate.height)) <= 28;

    const pA = bp.plates[0] ?? null;
    const pB = bp.plates[1] ?? null;
    const plateA = pA ? onPlate(s1.x, s1.y, pA) || onPlate(s2.x, s2.y, pA) : false;
    const plateB = pB ? onPlate(s1.x, s1.y, pB) || onPlate(s2.x, s2.y, pB) : false;
    if (pA && pB && plateA && plateB && bp.door && !this.localDoorOpen) {
      this.localDoorOpen = true;
      this.localOpenDoors.add(bp.roomId);
      this.showBanner("Ancient Seal Unlatched!");
    } else if (pA && pB && plateA && plateB && !bp.door) {
      const target =
        bp.roomId === "room_03"
          ? {
              flag: "shortcut_passage_east",
              banner: "Ancient Pressure Plates Aligned — Eastern Passage Unsealed!",
            }
          : bp.roomId === "room_05"
          ? {
              flag: "shortcut_archives_siphon_door",
              banner: "Siphon Twin Plates Aligned — Archive Floodgate Opened!",
            }
          : bp.roomId === "room_06"
          ? {
              flag: "shortcut_canopy_east_gate",
              banner: "Shattered Canopy Twin Seals Aligned — Sanctum Bridge & Golden Gate Unsealed!",
            }
          : null;
      if (target && !this.localOpenedFlags.has(target.flag)) {
        this.localOpenedFlags.add(target.flag);
        activeRoom.triggerInteractionEffect("shortcut_opened", s1.x);
        this.showBanner(target.banner);
      }
    }

    const regionId = bp.regionId ?? bp.roomId;
    this.localDiscoveredRegions.add(regionId);

    for (const cp of bp.checkpoints) {
      const touched =
        (Math.abs(s1.x - cp.x) <= 52 && Math.abs(s1.y - cp.y) <= 58) ||
        (Math.abs(s2.x - cp.x) <= 52 && Math.abs(s2.y - cp.y) <= 58);
      if (!touched) {
        continue;
      }
      const needsHeal = Boolean(bp.isShelter) && this.localSharedHalfHearts < 10;
      const alreadyLit = this.localCheckpointId === cp.id;
      if (alreadyLit && !needsHeal) {
        continue;
      }
      this.localCheckpointId = cp.id;
      this.localLastCheckpointPos = {
        roomId: bp.roomId,
        checkpointId: cp.id,
        spawnA: { x: cp.x - 36, y: cp.y },
        spawnB: { x: cp.x + 36, y: cp.y },
      };
      if (bp.isShelter || bp.roomId === "room_01") {
        this.localSharedHalfHearts = 10;
      }
      if (bp.isShelter) {
        this.localActivatedShelters.add(regionId);
        this.persistDiscovery();
      }
      if (!alreadyLit) {
        GameSoundEffects.playCheckpointLit(cp.x, s1.x);
        this.showBanner(
          bp.isShelter || bp.roomId === "room_01"
            ? "Echo Nest Lit & Restored"
            : "Sanctuary Checkpoint Lit"
        );
      } else if (needsHeal) {
        activeRoom.triggerInteractionEffect("echo_nest_heal", s1.x);
        GameSoundEffects.playEchoNestRest(cp.x, s1.x);
        this.showBanner("Echo Nest Warmth Restored Team Health!");
      }
    }

    for (const sec of bp.secretPaths) {
      if (this.localDiscoveredSecrets.has(sec.id)) {
        continue;
      }
      const inSec = (sx: number, sy: number) =>
        sx >= sec.x &&
        sx <= sec.x + sec.width &&
        sy >= sec.y &&
        sy <= sec.y + sec.height + 24;
      if (inSec(s1.x, s1.y) || inSec(s2.x, s2.y)) {
        this.localDiscoveredSecrets.add(sec.id);
        this.showBanner("Secret Path Discovered");
      }
    }

    const roomShards = bp.echoShards ?? [];
    for (const shard of roomShards) {
      if (this.localCollectedShards.has(shard.id)) {
        continue;
      }
      const touched =
        Math.hypot(s1.x - shard.x, s1.y - 24 - shard.y) <= 48 ||
        Math.hypot(s2.x - shard.x, s2.y - 24 - shard.y) <= 48;
      if (touched) {
        const shardVal = shard.value ?? getEchoShardValueByVariant(shard.variant);
        this.localCollectedShards.add(shard.id);
        this.localShardCurrency += shardVal;
        this.localEchoMeter = Math.min(100, this.localEchoMeter + 10);
        spawnFloatingShardValue(this, shard.x, shard.y - 26, shardVal);
      }
    }

    for (const drop of this.localDroppedShards) {
      if (this.localCollectedShards.has(drop.id)) {
        continue;
      }
      if (drop.pickupGraceMs > 0) {
        drop.pickupGraceMs = Math.max(0, drop.pickupGraceMs - _deltaMs);
        continue;
      }
      const touched =
        (Math.abs(s1.x - drop.x) <= 28 && Math.abs(s1.y - 24 - drop.y) <= 32) ||
        (Math.abs(s2.x - drop.x) <= 28 && Math.abs(s2.y - 24 - drop.y) <= 32);
      if (touched) {
        this.localCollectedShards.add(drop.id);
        this.localShardCurrency += 1;
        this.localEchoMeter = Math.min(100, this.localEchoMeter + 10);
        activeRoom.objectsView.syncDroppedShards(
          this.localDroppedShards,
          this.localCollectedShards,
          s1.x
        );
      }
    }

    const exitTr = bp.transitions.find((t) => t.id === "exit_portal");
    const inPortal = (
      sx: number,
      sy: number,
      t: { x: number; y: number; width: number; height: number }
    ) => Math.abs(sx - t.x) <= t.width * 0.65 && sy >= t.y && sy <= t.y + t.height + 24;

    const demoSummitComplete =
      bp.order === 13 &&
      Math.abs(s1.x - 2240) <= 130 &&
      Math.abs(s1.y - 560) <= 95 &&
      Math.abs(s2.x - 2240) <= 130 &&
      Math.abs(s2.y - 560) <= 95;

    if (demoSummitComplete) {
      if (!this.wasExpeditionComplete) {
        this.wasExpeditionComplete = true;
        GameSoundEffects.playExpeditionComplete();
      }
      this.showBanner(
        "The Other World Reached — Demo Journey Complete! Explore freely or return to Menu."
      );
    }

    const dummySnap: WorldSnapshot = {
      serverTime: Date.now(),
      roomId: bp.roomId,
      regionId: bp.regionId ?? bp.roomId,
      roomOrder: bp.order,
      roomTitle: bp.title,
      players: [
        {
          slot: 1,
          sessionId: "local_p1",
          characterId: p1.id,
          roomId: bp.roomId,
          connected: true,
          reconnecting: false,
          x: s1.x,
          y: s1.y,
          vx: 0,
          vy: 0,
          facing: 1,
          isGrounded: true,
          isCrawling: false,
          isClimbing: p1.isClimbing,
          isSwimming: false,
          isHidden: false,
          justJumped: false,
          justLanded: false,
          landingSpeed: 0,
          animState: "idle",
          atExitGate: Boolean(
            exitTr &&
              (!exitTr.requiresDoor || this.localDoorOpen) &&
              (!exitTr.requiredFlag || this.localOpenedFlags.has(exitTr.requiredFlag)) &&
              inPortal(s1.x, s1.y, exitTr)
          ),
        },
        {
          slot: 2,
          sessionId: "local_p2",
          characterId: p2.id,
          roomId: bp.roomId,
          connected: true,
          reconnecting: false,
          x: s2.x,
          y: s2.y,
          vx: 0,
          vy: 0,
          facing: 1,
          isGrounded: true,
          isCrawling: false,
          isClimbing: p2.isClimbing,
          isSwimming: false,
          isHidden: false,
          justJumped: false,
          justLanded: false,
          landingSpeed: 0,
          animState: "idle",
          atExitGate: Boolean(
            exitTr &&
              (!exitTr.requiresDoor || this.localDoorOpen) &&
              (!exitTr.requiredFlag || this.localOpenedFlags.has(exitTr.requiredFlag)) &&
              inPortal(s2.x, s2.y, exitTr)
          ),
        },
      ],
      plates: { plateA, plateB },
      doorOpen: this.localDoorOpen,
      crystalActive: true,
      activeCheckpointId: this.localCheckpointId,
      checkpointPos: bp.spawns.default,
      discoveredSecrets: Array.from(this.localDiscoveredSecrets),
      worldState: {
        discoveredRegions: Array.from(this.localDiscoveredRegions),
        exploredTransitions: Array.from(this.localExploredTransitions),
        activatedLevers: Array.from(this.localOpenedFlags),
        openedShortcuts: Array.from(this.localOpenedFlags),
        unlockedPassages: Array.from(this.localOpenedFlags),
        activatedShelters: Array.from(this.localActivatedShelters),
        discoveredSecrets: Array.from(this.localDiscoveredSecrets),
        collectedShards: Array.from(this.localCollectedShards),
        worldChanges: Array.from(this.localOpenedFlags),
      },
      enemies: [],
      listener: null,
      sharedHealth: {
        currentHalfHearts: this.localSharedHalfHearts,
        maxHalfHearts: this.localPurchasedShopItems.has("heart_container") ? 12 : 10,
        invulnerable: SettingsStore.get().devUnlimitedHealth,
      },
      echoMeter: {
        current: this.localEchoMeter,
        max: 100,
        echoThreadUnlocked: false,
      },
      trainingTarget: bp.trainingTarget
        ? {
            id: bp.trainingTarget.id,
            x: bp.trainingTarget.x,
            y: bp.trainingTarget.y,
            hits: this.localTrainingHits,
            lastHitTime: this.localLastTrainingHitTime,
          }
        : null,
      trainingTargets: (
        bp.trainingTargets ?? (bp.trainingTarget ? [bp.trainingTarget] : [])
      ).map((t) => {
        const stat = this.localTrainingById.get(t.id);
        return {
          id: t.id,
          characterId: t.characterId,
          x: t.x,
          y: t.y,
          hits: stat?.hits ?? 0,
          lastHitTime: stat?.lastHitTime ?? 0,
        };
      }),
      echoResonance: bp.echoResonancePuzzle
        ? {
            solved: this.localOpenedFlags.has(bp.echoResonancePuzzle.flagId),
            amberArmedMs: this.localResonanceAmberMs,
            cyanArmedMs: this.localResonanceCyanMs,
            syncWindowMs: bp.echoResonancePuzzle.syncWindowMs,
            amberX: bp.echoResonancePuzzle.amberCrystal.x,
            amberY: bp.echoResonancePuzzle.amberCrystal.y,
            cyanX: bp.echoResonancePuzzle.cyanCrystal.x,
            cyanY: bp.echoResonancePuzzle.cyanCrystal.y,
            centerX: bp.echoResonancePuzzle.centerX,
            centerY: bp.echoResonancePuzzle.centerY,
            lastFeedback: this.localResonanceFeedback,
            feedbackSeq: this.localResonanceFeedbackSeq,
          }
        : null,
      bossArenaLocked: Boolean(
        activeRoom.bossView &&
          activeRoom.bossView.getSnapshot().state !== "dormant" &&
          activeRoom.bossView.getSnapshot().state !== "defeated"
      ),
      expeditionComplete: demoSummitComplete,
      shopState: {
        availableShards: Math.max(0, this.localShardCurrency - this.localSpentShards),
        totalShardsCollected: this.localShardCurrency,
        spentShards: this.localSpentShards,
        purchasedIds: Array.from(this.localPurchasedShopItems),
        equippedWeaponStyle: this.localEquippedWeaponStyle,
      },
    };

    this.latestWorldSnapshot = dummySnap;
    this.updateVitalsHud();
    activeRoom.objectsView.applySnapshot(dummySnap, s1.x);
    activeRoom.onSnapshot?.(dummySnap);
    if (this.worldMapOverlay?.isOpen()) {
      this.worldMapOverlay.render(dummySnap);
    }
    if (this.shopOverlay?.isOpen()) {
      this.shopOverlay.render(dummySnap);
    }
    this.updateContextualPrompt(bp, s1.x, s1.y, this.localOpenedFlags, false, false, s2.x, s2.y);

    if (this.localTransitionLockMs <= 0) {
      for (const tr of bp.transitions) {
        if (tr.triggerMode === "interact") {
          continue;
        }
        if (tr.requiresDoor && !this.localDoorOpen) {
          continue;
        }
        if (tr.requiredFlag && !this.localOpenedFlags.has(tr.requiredFlag)) {
          continue;
        }
        if (inPortal(s1.x, s1.y, tr) && inPortal(s2.x, s2.y, tr)) {
          this.localExploredTransitions.add(`${bp.roomId}:${tr.id}`);
          this.persistDiscovery();
          void this.transitionLocalRoom(tr.targetRoomId, tr.targetSpawnKey);
          break;
        }
      }
    }
  }

  private async transitionLocalRoom(
    targetRoomId: string,
    spawnKey: string
  ): Promise<void> {
    if (this.isTransitioning) {
      return;
    }
    this.isTransitioning = true;
    this.shopOverlay?.close();
    try {
      await this.fadeCameraOut(240);
      if (!this.scene.isActive()) {
        return;
      }
      const loaded = await this.roomManager.loadRoom(targetRoomId);
      if (!this.scene.isActive()) {
        return;
      }
      this.currentRoomId = loaded.blueprint.roomId;
      if (targetRoomId === "room_01" && spawnKey === "from_east") {
        this.localOpenDoors.add("room_01");
      }
      this.localDoorOpen = this.localOpenDoors.has(loaded.blueprint.roomId);
      this.localCheckpointId = null;
      this.localCaretakerLine = 0;
      this.localResonanceAmberMs = 0;
      this.localResonanceCyanMs = 0;
      this.localResonanceFeedback = null;
      this.localTransitionLockMs = 700;
      this.localDiscoveredRegions.add(
        loaded.blueprint.regionId ?? loaded.blueprint.roomId
      );
      this.persistDiscovery();

      if (this.hudHeaderTitleEl) {
        this.hudHeaderTitleEl.textContent = loaded.blueprint.title;
      }

      const spawn =
        loaded.blueprint.spawns[spawnKey] ?? loaded.blueprint.spawns.default;
      if (this.localActor) {
        this.localActor.isClimbing = false;
        this.applyStandingHitbox(this.localActor);
        this.localActor.wasInWater = false;
        this.localActor.lastSafePos = { x: spawn.spawnA.x, y: spawn.spawnA.y };
        this.localActor.controller.resetPosition(spawn.spawnA.x, spawn.spawnA.y);
      }
      if (this.soloSecondaryActor) {
        this.soloSecondaryActor.isClimbing = false;
        this.applyStandingHitbox(this.soloSecondaryActor);
        this.soloSecondaryActor.wasInWater = false;
        this.soloSecondaryActor.lastSafePos = { x: spawn.spawnB.x, y: spawn.spawnB.y };
        this.soloSecondaryActor.controller.resetPosition(spawn.spawnB.x, spawn.spawnB.y);
      }

      const focusActor =
        this.localCameraFocusSlot === 2 && this.soloSecondaryActor
          ? this.soloSecondaryActor
          : this.localActor;
      if (focusActor) {
        this.followCamera.follow(focusActor.controller.getSprite(), true);
      }

      this.followCamera.playEntranceFraming();
      this.cameras.main.fadeIn(360, 3, 7, 10);
      this.showRoomTitleCard(loaded.blueprint.title, loaded.blueprint.order);
    } finally {
      this.isTransitioning = false;
    }
  }

  private updateRemotePartner(deltaMs: number): void {
    const partner = this.remotePartner;
    if (!partner || !partner.target) {
      return;
    }

    const t = partner.target;
    partner.sprite.setAlpha(!t.connected ? 0.45 : t.isHidden ? 0.52 : 1);

    const lerp = Math.min(1, (deltaMs / 1000) * 16);
    const nextX = Phaser.Math.Linear(partner.sprite.x, t.x, lerp);
    const nextY = Phaser.Math.Linear(partner.sprite.y, t.y, lerp);
    partner.sprite.setPosition(nextX, nextY);

    const isRemoteDoubleJump =
      partner.pendingJustJumped &&
      !t.isGrounded &&
      (t.animState === "rising" ||
        t.animState === "falling" ||
        t.animState === "jump_takeoff");

    const motion: PlayerMotionState = {
      isGrounded: t.isGrounded,
      isFalling: !t.isGrounded && t.vy > 40,
      justLanded: partner.pendingJustLanded,
      justJumped: partner.pendingJustJumped,
      justDoubleJumped: isRemoteDoubleJump,
      landingSpeed: partner.pendingLandingSpeed,
      fallDistance: 0,
      facing: t.facing,
      velocityX: t.vx,
      velocityY: t.vy,
    };

    const activeBp = this.roomManager.getActiveRoom()?.blueprint;
    const localX = this.localActor?.controller.getSprite().x ?? t.x;
    const partnerSurface = activeBp
      ? this.detectSurface(t.x, t.y, activeBp)
      : "stone";

    if (isRemoteDoubleJump) {
      GameSoundEffects.playDoubleJump(t.x, localX);
      this.spawnDoubleJumpRipple(partner.sprite.x, partner.sprite.y - 4);
    } else if (partner.pendingJustJumped) {
      GameSoundEffects.playJump(partnerSurface, t.x, localX);
    }
    if (partner.pendingJustLanded) {
      GameSoundEffects.playLanding(
        partnerSurface,
        partner.pendingLandingSpeed,
        t.x,
        localX
      );
    }
    if (t.isGrounded && Math.abs(t.vx) > 28 && !t.isCrawling && t.connected) {
      GameSoundEffects.playFootstep(
        partnerSurface,
        t.x,
        localX,
        Math.abs(t.vx) > 155,
        true
      );
    }

    partner.pendingJustJumped = false;
    partner.pendingJustLanded = false;
    partner.pendingLandingSpeed = 0;

    const partnerHeadPatMode = this.pendingHeadPatBySlot[partner.slot];
    this.pendingHeadPatBySlot[partner.slot] = null;

    const syncedExpressiveStates = new Set<CharacterAnimState>([
      "attack_left",
      "attack_right",
      "attack_up",
      "attack_down",
      "head_pat",
      "head_pat_react",
      "idle_wave",
      "idle_look_partner",
      "idle_stretch",
      "idle_yawn",
      "idle_confused",
      "worried_idle",
    ]);
    const localPos = this.localActor?.controller.getSprite();
    const remotePartnerRelDir: -1 | 0 | 1 =
      localPos && Math.abs(localPos.x - partner.sprite.x) < 260
        ? localPos.x >= partner.sprite.x
          ? 1
          : -1
        : 0;

    partner.animator.update(deltaMs, {
      motion,
      isCrawling: t.isCrawling,
      isClimbing: t.isClimbing,
      isClimbingMoving:
        t.isClimbing && (Math.abs(t.vx) > 4 || Math.abs(t.vy) > 4),
      isSwimming: t.isSwimming,
      hurtRequested: t.animState === "hurt",
      interactRequested: t.animState === "interaction",
      characterId: partner.id,
      partnerRelDir: remotePartnerRelDir,
      headPatRequested: partnerHeadPatMode === "pat",
      headPatReactRequested: partnerHeadPatMode === "react",
      remoteStateOverride:
        !partnerHeadPatMode && syncedExpressiveStates.has(t.animState)
          ? t.animState
          : null,
    });
  }

  private createLocalActor(
    id: CharacterSlotId,
    slot: 1 | 2,
    x: number,
    y: number,
    auraColor: number
  ): LocalCharacterActor {
    const manifest = resolveCharacterManifest(this, id);
    const auraTint = manifest.useEmbeddedArtwork
      ? id === "character_a"
        ? 0xf59e0b
        : 0xbae6fd
      : auraColor;
    const auraAlpha = manifest.useEmbeddedArtwork ? 0.08 : 0.14;

    const aura = this.add.circle(x, y - 24, 34, auraTint, auraAlpha).setDepth(9);
    const sprite = this.physics.add.sprite(x, y, manifest.spritesheetKey, 0);
    sprite.setOrigin(0.5, 1);
    sprite.setDepth(10);

    const standOffsetX = manifest.bodyOffsetX ?? 16;
    const standOffsetY = manifest.bodyOffsetY ?? 14;
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(STANDING_BODY_SIZE.width, STANDING_BODY_SIZE.height, false);
    body.setOffset(standOffsetX, standOffsetY);

    this.collision.bindCharacter(sprite);

    const controller = new PlayerController(sprite);
    const animator = new CharacterAnimator(this, sprite, aura, manifest);

    return {
      id,
      slot,
      controller,
      animator,
      isClimbing: false,
      isCrawlHitboxActive: false,
      standOffsetX,
      standOffsetY,
      wasInWater: false,
      lastFacing: 1,
      lastSafePos: { x, y },
    };
  }

  private createRemotePartner(
    id: CharacterSlotId,
    slot: 1 | 2,
    x: number,
    y: number,
    auraColor: number
  ): RemotePartnerActor {
    const manifest = resolveCharacterManifest(this, id);
    const auraTint = manifest.useEmbeddedArtwork
      ? id === "character_a"
        ? 0xf59e0b
        : 0xbae6fd
      : auraColor;
    const auraAlpha = manifest.useEmbeddedArtwork ? 0.07 : 0.12;

    const aura = this.add.circle(x, y - 24, 34, auraTint, auraAlpha).setDepth(8);
    const sprite = this.physics.add.sprite(x, y, manifest.spritesheetKey, 0);
    sprite.setOrigin(0.5, 1);
    sprite.setDepth(9);

    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setImmovable(true);

    const animator = new CharacterAnimator(this, sprite, aura, manifest);

    return {
      id,
      slot,
      sprite,
      animator,
      target: null,
      pendingJustJumped: false,
      pendingJustLanded: false,
      pendingLandingSpeed: 0,
    };
  }

  private spawnDoubleJumpRipple(x: number, y: number): void {
    const ring = this.add
      .ellipse(x, y, 22, 8, 0x67e8f9, 0.25)
      .setStrokeStyle(1.6, 0x99f6e4, 0.85)
      .setDepth(8);
    this.tweens.add({
      targets: ring,
      scaleX: 2.1,
      scaleY: 1.5,
      alpha: 0,
      duration: 280,
      ease: "Quad.easeOut",
      onComplete: () => ring.destroy(),
    });
  }

  private detectSurface(x: number, y: number, bp: RoomBlueprint): SurfaceKind {
    if (this.isInsideWaterZone(x, y - 10, bp, this.getActiveWorldFlags())) {
      return "water";
    }
    if (this.isInsideAnyZone(x, y, bp.metalZones)) {
      return "metal";
    }
    if (bp.roomId === "room_02" && y <= 635) {
      return "wood";
    }
    const standingCollider = bp.colliders.find(
      (c) =>
        x >= c.left - 8 &&
        x <= c.left + c.width + 8 &&
        Math.abs(y - c.top) <= 16
    );
    if (standingCollider?.mossyTop) {
      return "moss";
    }
    return "stone";
  }

  private applyStandingHitbox(actor: LocalCharacterActor): void {
    const sprite = actor.controller.getSprite();
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    if (actor.isCrawlHitboxActive) {
      body.setSize(STANDING_BODY_SIZE.width, STANDING_BODY_SIZE.height, false);
      body.setOffset(actor.standOffsetX, actor.standOffsetY);
      actor.isCrawlHitboxActive = false;
    }
  }

  private updateActorCrawlHitbox(
    actor: LocalCharacterActor,
    wantsCrouch: boolean,
    canCrawlHere: boolean
  ): boolean {
    const sprite = actor.controller.getSprite();
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    const grounded = body.blocked.down || body.touching.down;
    const deltaH = STANDING_BODY_SIZE.height - CRAWL_BODY_SIZE.height;
    const crawlOffsetX = actor.standOffsetX - 1;
    const crawlOffsetY = actor.standOffsetY + deltaH;

    if (canCrawlHere && wantsCrouch && (grounded || actor.isCrawlHitboxActive)) {
      if (!actor.isCrawlHitboxActive) {
        body.setSize(CRAWL_BODY_SIZE.width, CRAWL_BODY_SIZE.height, false);
        body.setOffset(crawlOffsetX, crawlOffsetY);
        actor.isCrawlHitboxActive = true;
      }
      return true;
    }

    if (actor.isCrawlHitboxActive) {
      const canStand = this.collision.hasOverheadStandingClearance(body);
      if (!canStand) {
        return true;
      }
      body.setSize(STANDING_BODY_SIZE.width, STANDING_BODY_SIZE.height, false);
      body.setOffset(actor.standOffsetX, actor.standOffsetY);
      actor.isCrawlHitboxActive = false;
    }

    return false;
  }

  private updateActorClimbState(
    actor: LocalCharacterActor,
    verticalMove: -1 | 0 | 1,
    jumpOffClimbPressed: boolean,
    bp: RoomBlueprint
  ): void {
    const sprite = actor.controller.getSprite();
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    const grounded = body.blocked.down || body.touching.down;
    const activeZone = bp.climbZones.find(
      (z) =>
        sprite.x >= z.x &&
        sprite.x <= z.x + z.width &&
        sprite.y - 24 >= z.y &&
        sprite.y - 24 <= z.y + z.height
    );

    if (!activeZone) {
      actor.isClimbing = false;
      return;
    }

    if (!actor.isClimbing && verticalMove !== 0) {
      // Pressing Up near the top rim of a climb zone jumps normally instead of grabbing air;
      // pressing Down on solid floor lets players crouch/interact rather than sticking to a ladder.
      const canGrabUp = verticalMove < 0 && sprite.y > activeZone.y + 44;
      const canGrabDown = verticalMove > 0 && !grounded;
      if (canGrabUp || canGrabDown) {
        actor.isClimbing = true;
      }
    }

    if (actor.isClimbing && jumpOffClimbPressed) {
      actor.isClimbing = false;
    } else if (actor.isClimbing && verticalMove > 0 && grounded) {
      actor.isClimbing = false;
    }
  }

  private getActiveWorldFlags(): Set<string> {
    if (this.gameplaySync && this.latestWorldSnapshot?.worldState) {
      const ws = this.latestWorldSnapshot.worldState;
      return new Set([
        ...(ws.activatedLevers ?? []),
        ...(ws.openedShortcuts ?? []),
        ...(ws.unlockedPassages ?? []),
      ]);
    }
    return this.localOpenedFlags;
  }

  private isInsideWaterZone(
    x: number,
    y: number,
    bp: RoomBlueprint,
    flags: Set<string>
  ): boolean {
    const simMs = this.roomManager.getActiveRoom()?.trapsView.getSimTimeMs() ?? 0;
    return bp.waterZones.some((z: WaterZoneSpec) => {
      let topOffset =
        z.drainedFlagId && flags.has(z.drainedFlagId)
          ? z.drainedTopOffset ?? z.height
          : 0;
      if (z.oscillateMs && z.oscillateOffset) {
        const wave = 0.5 - 0.5 * Math.cos((simMs / z.oscillateMs) * Math.PI * 2);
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

  private applyCurrentZoneForce(
    sprite: Phaser.Physics.Arcade.Sprite,
    bp: RoomBlueprint,
    flags: Set<string>,
    deltaMs: number
  ): void {
    const zones = bp.currentZones;
    if (!zones || zones.length === 0) {
      return;
    }
    const body = sprite.body as Phaser.Physics.Arcade.Body | null;
    if (!body) {
      return;
    }
    const dt = Math.min(deltaMs, 50) / 1000;
    for (const cz of zones) {
      if (cz.activeFlagId && !flags.has(cz.activeFlagId)) {
        continue;
      }
      if (
        sprite.x >= cz.x &&
        sprite.x <= cz.x + cz.width &&
        sprite.y - 16 >= cz.y &&
        sprite.y - 16 <= cz.y + cz.height
      ) {
        if (cz.vx !== 0) {
          body.setVelocityX(Phaser.Math.Clamp(body.velocity.x + cz.vx * dt * 3.1, -360, 360));
        }
        if (cz.vy !== 0) {
          const nextVy = Phaser.Math.Linear(body.velocity.y, cz.vy, Math.min(1, dt * 6.5));
          body.setVelocityY(nextVy);
        }
      }
    }
  }

  private isInsideAnyZone(x: number, y: number, zones: RectBounds[]): boolean {
    return zones.some(
      (z) => x >= z.x && x <= z.x + z.width && y >= z.y && y <= z.y + z.height
    );
  }

  private mergeCharacterControls(
    base: SingleCharacterControls,
    touch: SingleCharacterControls | null
  ): SingleCharacterControls {
    if (!touch) {
      return base;
    }
    const jumpHeld = base.movement.jumpHeld || touch.movement.jumpHeld;
    return {
      movement: {
        moveX: touch.movement.moveX !== 0 ? touch.movement.moveX : base.movement.moveX,
        verticalMove:
          touch.movement.verticalMove !== 0
            ? touch.movement.verticalMove
            : base.movement.verticalMove,
        jumpPressed: base.movement.jumpPressed || touch.movement.jumpPressed,
        jumpHeld,
        jumpJustReleased:
          (base.movement.jumpJustReleased || touch.movement.jumpJustReleased) &&
          !jumpHeld,
        speedMultiplier:
          touch.movement.moveX !== 0
            ? touch.movement.speedMultiplier
            : base.movement.speedMultiplier,
      },
      verticalMove: touch.verticalMove !== 0 ? touch.verticalMove : base.verticalMove,
      crouchHeld: base.crouchHeld || touch.crouchHeld,
      jumpOffClimbPressed:
        Boolean(base.jumpOffClimbPressed) || Boolean(touch.jumpOffClimbPressed),
      interactPressed: base.interactPressed || touch.interactPressed,
      attackPressed: Boolean(base.attackPressed) || Boolean(touch.attackPressed),
    };
  }

  private mergeExtendedWithTouch(
    base: ExtendedControlsSnapshot,
    touch: SingleCharacterControls | null
  ): ExtendedControlsSnapshot {
    if (!touch) {
      return base;
    }
    const merged = this.mergeCharacterControls(base, touch);
    return {
      ...base,
      movement: merged.movement,
      verticalMove: merged.verticalMove,
      crouchHeld: merged.crouchHeld,
      jumpOffClimbPressed: Boolean(merged.jumpOffClimbPressed),
      interactPressed: merged.interactPressed,
      attackPressed: Boolean(merged.attackPressed),
    };
  }

  private syncResponsiveUiState(): void {
    const portrait = mobileOrientationGuard.sync();
    this.isPortraitBlocked = portrait;

    if (!this.gameplaySync && this.physics?.world) {
      const shouldPausePhysics = this.isMobilePaused || portrait;
      if (shouldPausePhysics && !this.physics.world.isPaused) {
        this.physics.world.pause();
      } else if (!shouldPausePhysics && this.physics.world.isPaused) {
        this.physics.world.resume();
      }
    }

    if (this.touchInput) {
      const modalOpen =
        Boolean(this.worldMapOverlay?.isOpen()) ||
        Boolean(this.shopOverlay?.isOpen()) ||
        this.isMobilePaused ||
        portrait ||
        Boolean(this.audioModalEl && !this.audioModalEl.hidden) ||
        Boolean(this.reconnectOverlayEl && !this.reconnectOverlayEl.hidden);
      this.touchInput.setVisible(isMobileTouchUiEnabled() && !modalOpen);
    }
  }

  private buildDesktopHudMarkup(
    title: string,
    partnerPill: string,
    controlsText: string
  ): string {
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;pointer-events:auto;align-items:center;">
          <div class="echoes-status-pill" style="gap:8px;padding:6px 12px;" title="Shared Team Hearts">
            <div data-hud="hearts" style="display:flex;gap:4px;align-items:center;font-size:14px;line-height:1;"></div>
            <div style="width:1px;height:14px;background:rgba(148,163,184,0.28);"></div>
            <div style="display:flex;align-items:center;gap:6px;" title="Shared Echo Meter (Echo Thread locked until mini-boss reward)">
              <span style="font-size:11px;letter-spacing:0.08em;color:#67e8f9;">ECHO</span>
              <div style="width:68px;height:7px;border-radius:99px;background:rgba(15,23,42,0.85);border:1px solid rgba(103,232,249,0.4);overflow:hidden;">
                <div data-hud="echo-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#f59e0b,#67e8f9);transition:width 140ms ease;"></div>
              </div>
              <span data-hud="echo-val" style="font-size:11px;font-family:monospace;color:#cbd5e1;">0%</span>
            </div>
            <span data-hud="dev-invuln-badge" hidden style="font-size:10px;padding:1px 6px;border-radius:99px;background:rgba(245,158,11,0.2);color:#fbbf24;border:1px solid rgba(251,191,36,0.5);">DEV INVULN</span>
          </div>
          <div class="echoes-status-pill echoes-wallet-pill" data-hud="shards-pill" title="Echo Shards">
            <img src="assets/items/echo_shard_icon.png" alt="Echo Shard" class="echoes-wallet-icon" />
            <span class="echoes-wallet-value" data-hud="shards">000</span>
          </div>
          <div class="echoes-status-pill">
            <span class="echoes-status-dot is-connected"></span>
            <span class="echoes-status-value" data-hud="title">${title}</span>
          </div>
          ${
            isMobileDebugHudEnabled()
              ? `<div class="echoes-status-pill">
            <span>Anim:</span>
            <span class="echoes-status-value" style="font-family:monospace;" data-hud="anim">idle</span>
          </div>
          <div class="echoes-status-pill" title="Stage 4.1 Ash-Kip Head-Pat Diagnostic">
            <span>Co-op:</span>
            <span class="echoes-status-value" style="font-family:monospace;font-size:11px;" data-hud="headpat-diag">idle</span>
          </div>`
              : ""
          }
          ${partnerPill}
        </div>

        <div style="display:flex;gap:8px;pointer-events:auto;">
          <button type="button" class="echoes-corner-back" style="position:static;" data-hud="map-btn">
            Map (M)
          </button>
          <button type="button" class="echoes-corner-back" style="position:static;" data-hud="audio-btn">
            Audio
          </button>
          <button type="button" class="echoes-corner-back" style="position:static;" data-hud="menu">
            Leave Match
          </button>
        </div>
      </div>

      <div style="position:fixed;top:22%;left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;opacity:0;transition:opacity 420ms ease;" data-hud="title-card">
        <div style="font-size:11px;letter-spacing:0.28em;text-transform:uppercase;color:rgba(153,246,228,0.72);margin-bottom:4px;">Location Discovered</div>
        <div style="font-size:24px;font-weight:600;letter-spacing:0.16em;color:#e6feff;text-shadow:0 2px 16px rgba(4,12,18,0.9);" data-hud="title-card-text"></div>
      </div>

      <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
        <div class="echoes-status-pill" data-hud="prompt" hidden style="display:none;border-color:rgba(103,232,249,0.62);color:#ccf6fb;font-size:12px;"></div>
        <div class="echoes-status-pill" data-hud="banner" hidden style="display:none;border-color:rgba(94,234,212,0.75);color:#e6feff;"></div>
        <div class="echoes-status-pill" style="font-size:12px;opacity:0.92;text-align:center;">
          ${controlsText}
        </div>
      </div>
    `;
  }

  private buildMobileHudMarkup(
    title: string,
    partnerPill: string,
    debugEnabled: boolean
  ): string {
    return `
      <div class="echoes-mobile-topbar" data-testid="mobile-hud-topbar">
        <div class="echoes-mobile-left-col">
          <div class="echoes-mobile-pill" style="gap:7px;" title="Shared Team Hearts & Echo">
            <div data-hud="hearts" style="display:flex;gap:3px;align-items:center;font-size:13px;line-height:1;"></div>
            <div style="width:1px;height:12px;background:rgba(148,163,184,0.28);"></div>
            <div style="display:flex;align-items:center;gap:5px;">
              <span style="font-size:10px;font-weight:600;letter-spacing:0.08em;color:#7ee8ef;">ECHO</span>
              <div style="width:52px;height:6px;border-radius:99px;background:rgba(7,16,22,0.88);border:1px solid rgba(103,232,249,0.42);overflow:hidden;">
                <div data-hud="echo-fill" style="width:0%;height:100%;background:linear-gradient(90deg,#f59e0b,#67e8f9);transition:width 140ms ease;"></div>
              </div>
              <span data-hud="echo-val" style="font-size:10px;font-family:monospace;color:#d6edf2;">0%</span>
            </div>
            <span data-hud="dev-invuln-badge" hidden style="font-size:9px;padding:1px 5px;border-radius:99px;background:rgba(245,158,11,0.2);color:#fbbf24;border:1px solid rgba(251,191,36,0.5);">DEV</span>
          </div>

          <div class="echoes-mobile-pill echoes-wallet-pill" data-hud="shards-pill" title="Echo Shards">
            <img src="assets/items/echo_shard_icon.png" alt="Echo Shard" class="echoes-wallet-icon" />
            <span class="echoes-wallet-value" data-hud="shards">000</span>
          </div>

          <div class="echoes-mobile-debug-row" data-hud="debug-row" ${debugEnabled ? "" : "hidden"}>
            <div class="echoes-mobile-pill">
              <span>Anim:</span>
              <span class="echoes-status-value" style="font-family:monospace;" data-hud="anim">idle</span>
            </div>
            <div class="echoes-mobile-pill">
              <span>Co-op:</span>
              <span class="echoes-status-value" style="font-family:monospace;" data-hud="headpat-diag">idle</span>
            </div>
            ${partnerPill}
          </div>
        </div>

        <div class="echoes-mobile-center-col">
          <div class="echoes-mobile-pill echoes-mobile-area-pill">
            <span class="echoes-status-dot is-connected"></span>
            <span class="echoes-status-value" data-hud="title">${title}</span>
          </div>
        </div>

        <div class="echoes-mobile-right-col">
          <button type="button" class="echoes-mobile-icon-btn" data-hud="map-btn" aria-label="Open World Map">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/>
              <line x1="9" y1="3" x2="9" y2="18"/>
              <line x1="15" y1="6" x2="15" y2="21"/>
            </svg>
          </button>
          <button type="button" class="echoes-mobile-icon-btn" data-hud="audio-btn" aria-label="Open Audio Settings">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
            </svg>
          </button>
          <button type="button" class="echoes-mobile-icon-btn" data-hud="pause-btn" aria-label="Pause Game">
            <svg viewBox="0 0 24 24" fill="currentColor">
              <rect x="7" y="5" width="3.5" height="14" rx="1"/>
              <rect x="13.5" y="5" width="3.5" height="14" rx="1"/>
            </svg>
          </button>
        </div>
      </div>

      <div style="position:fixed;top:22%;left:50%;transform:translateX(-50%);pointer-events:none;text-align:center;opacity:0;transition:opacity 420ms ease;" data-hud="title-card">
        <div style="font-size:10px;letter-spacing:0.26em;text-transform:uppercase;color:rgba(153,246,228,0.72);margin-bottom:4px;">Location Discovered</div>
        <div style="font-size:20px;font-weight:600;letter-spacing:0.14em;color:#e6feff;text-shadow:0 2px 16px rgba(4,12,18,0.9);" data-hud="title-card-text"></div>
      </div>

      <div class="echoes-mobile-bottom-notices">
        <div class="echoes-status-pill" data-hud="prompt" hidden style="display:none;border-color:rgba(103,232,249,0.62);color:#ccf6fb;"></div>
        <div class="echoes-status-pill" data-hud="banner" hidden style="display:none;border-color:rgba(94,234,212,0.75);color:#e6feff;"></div>
      </div>

      <div class="echoes-modal-backdrop" data-hud="pause-modal" hidden style="pointer-events:auto;">
        <section class="echoes-modal echoes-mobile-pause-card" style="text-align:center;">
          <h2 class="echoes-modal-title">Paused</h2>
          <p class="echoes-modal-subtitle">ECHOES BELOW</p>
          <div class="echoes-mobile-pause-actions">
            <button type="button" class="echoes-btn echoes-btn-primary" data-hud="pause-resume">Resume</button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-hud="pause-map">World Map</button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-hud="pause-audio">Audio Mixer</button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-hud="menu">Leave Match</button>
          </div>
        </section>
      </div>
    `;
  }

  private createHud(title: string, isMultiplayer: boolean): void {
    const root = document.createElement("div");
    root.style.position = "fixed";
    root.style.inset = "0";
    root.style.pointerEvents = "none";
    root.style.zIndex = "25";
    root.style.padding = "14px 16px";
    root.style.display = "flex";
    root.style.flexDirection = "column";
    root.style.justifyContent = "space-between";
    root.style.fontFamily = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    if (this.isMobileUi) {
      root.className = "echoes-hud--mobile";
    }

    const partnerPill = isMultiplayer
      ? `<div class="${this.isMobileUi ? "echoes-mobile-pill" : "echoes-status-pill"}"><span class="echoes-status-value" data-hud="partner">Partner: Connected</span></div>
         <div class="${this.isMobileUi ? "echoes-mobile-pill" : "echoes-status-pill"}"><span>Listener:</span><span class="echoes-status-value" style="font-family:monospace;" data-hud="listener">sleeping</span></div>`
      : "";

    const controlsText = isMultiplayer
      ? "A/D: Move &bull; W/Space: Jump &bull; S/Down: Crawl &bull; Q/J/X: Echo Claw &bull; E: Interact &bull; F: Pebble &bull; M: Map"
      : SettingsStore.get().localTestDualControls
      ? "LOCAL 2P TEST &bull; P1: A/D/W/S + Q Attack &bull; P2: H/K/U/J + O Attack &bull; Tab: Camera &bull; M: Map"
      : "A/D: Move &bull; W/Space: Jump &bull; S: Crawl &bull; Q/J/X: Echo Claw &bull; E: Interact &bull; H: Hurt &bull; Tab: Switch &bull; M: Map";

    const mainMarkup = this.isMobileUi
      ? this.buildMobileHudMarkup(title, partnerPill, isMobileDebugHudEnabled())
      : this.buildDesktopHudMarkup(title, partnerPill, controlsText);

    root.innerHTML = `
      ${mainMarkup}

      <div class="echoes-modal-backdrop" data-hud="audio-modal" hidden>
        <section class="echoes-modal">
          <h2 class="echoes-modal-title">Audio Mixer</h2>
          <p class="echoes-modal-subtitle">Adjust Music, Sound Effects, and Cavern Ambience.</p>

          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Master Volume</span>
              <span class="echoes-status-value" data-hud="mix-master-val">75%</span>
            </div>
            <input class="echoes-range" type="range" min="0" max="100" data-hud="mix-master" />
          </div>
          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Music</span>
              <span class="echoes-status-value" data-hud="mix-music-val">70%</span>
            </div>
            <input class="echoes-range" type="range" min="0" max="100" data-hud="mix-music" />
          </div>
          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Sound Effects</span>
              <span class="echoes-status-value" data-hud="mix-sfx-val">85%</span>
            </div>
            <input class="echoes-range" type="range" min="0" max="100" data-hud="mix-sfx" />
          </div>
          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Ambience</span>
              <span class="echoes-status-value" data-hud="mix-amb-val">75%</span>
            </div>
            <input class="echoes-range" type="range" min="0" max="100" data-hud="mix-amb" />
          </div>
          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Mute All</span>
              <button type="button" class="echoes-toggle-btn" data-hud="mix-mute">Off</button>
            </div>
          </div>
          <div class="echoes-setting-row">
            <div class="echoes-setting-header">
              <span>Dev Invulnerability (Default Off)</span>
              <button type="button" class="echoes-toggle-btn" data-hud="mix-dev-invuln">Off</button>
            </div>
          </div>
          <div class="echoes-modal-actions">
            <button type="button" class="echoes-btn echoes-btn-secondary" data-hud="audio-close">
              Close
            </button>
          </div>
        </section>
      </div>

      <div class="echoes-modal-backdrop" data-hud="reconnect-modal" hidden>
        <section class="echoes-modal" style="text-align:center;">
          <h2 class="echoes-modal-title">Connection Lost</h2>
          <p class="echoes-modal-subtitle">
            Temporary network interruption detected. Reconnect within 20 seconds to resume your team chamber.
          </p>
          <div class="echoes-waiting-actions">
            <button type="button" class="echoes-btn echoes-btn-primary" data-hud="reconnect-btn">
              RECONNECT
            </button>
            <button type="button" class="echoes-btn echoes-btn-secondary" data-hud="reconnect-exit-btn">
              Main Menu
            </button>
          </div>
        </section>
      </div>
    `;

    document.body.appendChild(root);
    this.hudRoot = root;
    this.bossHealthBar = new BossHealthBar(root);
    this.hudHeaderTitleEl = root.querySelector('[data-hud="title"]');
    this.hudAnimStateEl = root.querySelector('[data-hud="anim"]');
    this.hudHeadPatDiagEl = root.querySelector('[data-hud="headpat-diag"]');
    this.hudListenerEl = root.querySelector('[data-hud="listener"]');
    this.hudPartnerBadgeEl = root.querySelector('[data-hud="partner"]');
    this.hudHeartsEl = root.querySelector('[data-hud="hearts"]');
    this.hudEchoFillEl = root.querySelector('[data-hud="echo-fill"]');
    this.hudEchoValEl = root.querySelector('[data-hud="echo-val"]');
    this.hudShardsEl = root.querySelector('[data-hud="shards"]');
    this.hudShardsPillEl = root.querySelector('[data-hud="shards-pill"]');
    this.hudDevBadgeEl = root.querySelector('[data-hud="dev-invuln-badge"]');
    this.hudPromptEl = root.querySelector('[data-hud="prompt"]');
    this.hudBannerEl = root.querySelector('[data-hud="banner"]');
    this.hudTitleCardEl = root.querySelector('[data-hud="title-card"]');
    this.audioModalEl = root.querySelector('[data-hud="audio-modal"]');
    this.reconnectOverlayEl = root.querySelector('[data-hud="reconnect-modal"]');
    this.reconnectBtnEl = root.querySelector('[data-hud="reconnect-btn"]');
    this.pauseModalEl = root.querySelector('[data-hud="pause-modal"]');

    const setPauseOpen = (open: boolean) => {
      this.isMobilePaused = open;
      if (this.pauseModalEl) {
        this.pauseModalEl.hidden = !open;
      }
      if (!this.gameplaySync && this.physics?.world) {
        if (open) {
          this.physics.world.pause();
        } else {
          this.physics.world.resume();
        }
      }
      this.syncResponsiveUiState();
    };

    root.querySelector('[data-hud="map-btn"]')?.addEventListener("click", () => {
      this.toggleWorldMap();
      this.syncResponsiveUiState();
    });
    root.querySelector('[data-hud="audio-btn"]')?.addEventListener("click", () => {
      if (this.audioModalEl) {
        this.audioModalEl.hidden = false;
        this.syncResponsiveUiState();
      }
    });
    root.querySelector('[data-hud="audio-close"]')?.addEventListener("click", () => {
      if (this.audioModalEl) {
        this.audioModalEl.hidden = true;
        this.syncResponsiveUiState();
      }
    });
    root.querySelector('[data-hud="pause-btn"]')?.addEventListener("click", () => {
      setPauseOpen(!this.isMobilePaused);
    });
    root.querySelector('[data-hud="pause-resume"]')?.addEventListener("click", () => {
      setPauseOpen(false);
    });
    root.querySelector('[data-hud="pause-map"]')?.addEventListener("click", () => {
      setPauseOpen(false);
      this.toggleWorldMap();
      this.syncResponsiveUiState();
    });
    root.querySelector('[data-hud="pause-audio"]')?.addEventListener("click", () => {
      setPauseOpen(false);
      if (this.audioModalEl) {
        this.audioModalEl.hidden = false;
        this.syncResponsiveUiState();
      }
    });

    this.bindInGameAudioMixer(root);
    this.updateVitalsHud();

    root.querySelector('[data-hud="menu"]')?.addEventListener("click", () => {
      void this.exitToMenu();
    });
    root
      .querySelector('[data-hud="reconnect-exit-btn"]')
      ?.addEventListener("click", () => {
        void this.exitToMenu();
      });
    this.reconnectBtnEl?.addEventListener("click", () => {
      void this.attemptMidGameReconnect();
    });
  }

  private updatePartnerBadge(text: string): void {
    if (this.hudPartnerBadgeEl) {
      this.hudPartnerBadgeEl.textContent = text;
    }
  }

  private showBanner(message: string): void {
    if (!this.hudBannerEl) {
      return;
    }
    this.hudBannerEl.textContent = message;
    this.hudBannerEl.hidden = false;
    this.hudBannerEl.style.display = "inline-flex";

    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
    }
    this.bannerTimer = window.setTimeout(() => {
      if (this.hudBannerEl) {
        this.hudBannerEl.hidden = true;
        this.hudBannerEl.style.display = "none";
      }
      this.bannerTimer = null;
    }, 3600);
  }

  private showRoomTitleCard(roomTitle: string, roomOrder = 1): void {
    GameSoundEffects.playTitleReveal(roomOrder);
    if (!this.hudTitleCardEl) {
      return;
    }
    const textEl = this.hudTitleCardEl.querySelector('[data-hud="title-card-text"]');
    if (textEl) {
      textEl.textContent = roomTitle;
    }
    this.hudTitleCardEl.style.opacity = "1";
    if (this.titleCardTimer !== null) {
      window.clearTimeout(this.titleCardTimer);
    }
    this.titleCardTimer = window.setTimeout(() => {
      if (this.hudTitleCardEl) {
        this.hudTitleCardEl.style.opacity = "0";
      }
      this.titleCardTimer = null;
    }, 2200);
  }

  private showDisconnectOverlay(): void {
    if (this.reconnectOverlayEl) {
      this.reconnectOverlayEl.hidden = false;
    }
  }

  private async attemptMidGameReconnect(): Promise<void> {
    if (!this.reconnectBtnEl) {
      return;
    }
    this.reconnectBtnEl.disabled = true;
    this.reconnectBtnEl.textContent = "RECONNECTING...";

    const connection = new ServerConnection();
    const reconnected = await TeamSession.tryReconnect(
      connection,
      this.teamSession?.reconnectionToken
    );

    if (!this.scene.isActive()) {
      return;
    }

    if (!reconnected) {
      this.reconnectBtnEl.disabled = false;
      this.reconnectBtnEl.textContent = "RECONNECT";
      this.showBanner("Reconnection window expired. Please return to Main Menu.");
      return;
    }

    this.gameplaySync?.markIntentionalLeave();
    this.gameplaySync?.dispose();
    this.gameplaySync = null;

    this.scene.restart({
      teamSession: reconnected,
      expedition: this.expeditionData ?? undefined,
      roomId: this.currentRoomId,
    });
  }

  private async exitToMenu(): Promise<void> {
    if (this.isExitingToMenu) {
      return;
    }
    this.isExitingToMenu = true;
    this.isMobilePaused = false;
    if (this.pauseModalEl) {
      this.pauseModalEl.hidden = true;
    }
    if (this.physics?.world && this.physics.world.isPaused) {
      this.physics.world.resume();
    }
    this.touchInput?.setVisible(false);

    this.gameplaySync?.markIntentionalLeave();
    this.gameplaySync?.dispose();
    this.gameplaySync = null;

    if (this.teamSession) {
      const session = this.teamSession;
      this.teamSession = null;
      await Promise.race([
        session.leave(),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
      ]);
    } else {
      TeamSession.clearReconnectToken();
    }
    this.scene.start("MainMenuScene");
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.followCamera?.handleResize(gameSize.width, gameSize.height);
    this.syncResponsiveUiState();
  }

  private cleanup(): void {
    this.scale.off("resize", this.handleResize, this);
    if (this.physics?.world && this.physics.world.isPaused) {
      this.physics.world.resume();
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("orientationchange", this.onViewportChange);
      window.removeEventListener("resize", this.onViewportChange);
    }
    this.unsubscribeUiSettings?.();
    this.unsubscribeUiSettings = null;
    this.unsubscribeOrientationGuard?.();
    this.unsubscribeOrientationGuard = null;
    this.touchInput?.destroy();
    this.touchInput = null;
    if (this.bannerTimer !== null) {
      window.clearTimeout(this.bannerTimer);
      this.bannerTimer = null;
    }
    if (this.titleCardTimer !== null) {
      window.clearTimeout(this.titleCardTimer);
      this.titleCardTimer = null;
    }

    this.gameplaySync?.dispose();
    this.gameplaySync = null;
    this.followCamera?.destroy();
    this.roomManager?.unloadActiveRoom();
    this.roomAudio?.destroy();
    this.soundEvents?.destroy();

    this.localActor?.animator.destroy();
    this.localActor = null;
    this.remotePartner?.animator.destroy();
    this.remotePartner = null;
    this.soloSecondaryActor?.animator.destroy();
    this.soloSecondaryActor = null;

    if (this.teamSession) {
      void this.teamSession.leave();
      this.teamSession = null;
    }

    this.hudRoot?.remove();
    this.hudRoot = null;
    this.pauseModalEl = null;
    this.worldMapOverlay?.destroy();
    this.worldMapOverlay = null;
    this.shopOverlay?.destroy();
    this.shopOverlay = null;
    this.bossHealthBar?.destroy();
    this.bossHealthBar = null;
    this.unsubscribeAudioSettings?.();
    this.unsubscribeAudioSettings = null;
  }

  private toggleWorldMap(): void {
    if (!this.worldMapOverlay) {
      return;
    }
    const nextOpen = !this.worldMapOverlay.isOpen();
    this.worldMapOverlay.setOpen(nextOpen, this.latestWorldSnapshot);
  }

  private persistDiscovery(
    regions: Iterable<string> = this.localDiscoveredRegions,
    transitions: Iterable<string> = this.localExploredTransitions,
    shelters: Iterable<string> = this.localActivatedShelters
  ): void {
    const r = Array.from(regions).sort();
    const t = Array.from(transitions).sort();
    const s = Array.from(shelters).sort();
    const sig = `${r.join(",")}|${t.join(",")}|${s.join(",")}`;
    if (sig === this.lastSavedDiscoverySig) {
      return;
    }
    const merged = WorldDiscoveryStorage.mergeAndSave({
      discoveredRegions: r,
      exploredTransitions: t,
      activatedShelters: s,
    });
    this.lastSavedDiscoverySig = `${merged.discoveredRegions.sort().join(",")}|${merged.exploredTransitions.sort().join(",")}|${merged.activatedShelters.sort().join(",")}`;
  }

  private recoverActorInsideRoom(
    actor: LocalCharacterActor,
    bp: RoomBlueprint
  ): void {
    this.applyStandingHitbox(actor);
    const safePos =
      actor.lastSafePos && actor.lastSafePos.y <= bp.pitThresholdY - 40
        ? actor.lastSafePos
        : bp.checkpoints[0]
          ? { x: bp.checkpoints[0].x, y: bp.checkpoints[0].y }
          : actor.slot === 1
            ? bp.spawns.default.spawnA
            : bp.spawns.default.spawnB;
    actor.controller.resetPosition(safePos.x, safePos.y);
  }

  private updateContextualPrompt(
    bp: RoomBlueprint,
    x: number,
    y: number,
    openedFlags: Set<string>,
    isMultiplayer: boolean,
    partnerAtExit: boolean,
    p2x?: number,
    p2y?: number
  ): void {
    if (!this.hudPromptEl) {
      return;
    }
    const actKey = isMultiplayer ? "E" : "S / J";
    const atkHint = isMultiplayer ? "Q" : "Q (Ash) / O (Frost)";
    const within = (tx: number, ty: number, r: number) =>
      Math.hypot(x - tx, y - ty) <= r ||
      (p2x !== undefined && p2y !== undefined && Math.hypot(p2x - tx, p2y - ty) <= r);
    let msg: string | null = null;

    const nearLever = (bp.levers ?? []).find(
      (lv) =>
        !openedFlags.has(lv.flagId) &&
        ((Math.abs(x - lv.x) <= 82 && Math.abs(y - lv.y) <= 85) ||
          (p2x !== undefined &&
            p2y !== undefined &&
            Math.abs(p2x - lv.x) <= 82 &&
            Math.abs(p2y - lv.y) <= 85))
    );
    const nearWall = (bp.shortcutWalls ?? []).find(
      (sw) =>
        (sw.kind === "breakable" || sw.kind === "root_barrier") &&
        !openedFlags.has(sw.flagId) &&
        ((Math.abs(x - sw.x) <= 92 && y >= sw.y - 24 && y <= sw.y + sw.height + 28) ||
          (p2x !== undefined &&
            p2y !== undefined &&
            Math.abs(p2x - sw.x) <= 92 &&
            p2y >= sw.y - 24 &&
            p2y <= sw.y + sw.height + 28))
    );

    const resPuzzle = bp.echoResonancePuzzle;
    const nearResAmber =
      resPuzzle &&
      !openedFlags.has(resPuzzle.flagId) &&
      within(resPuzzle.amberCrystal.x, resPuzzle.amberCrystal.y, 82);
    const nearResCyan =
      resPuzzle &&
      !openedFlags.has(resPuzzle.flagId) &&
      within(resPuzzle.cyanCrystal.x, resPuzzle.cyanCrystal.y, 82);
    const trainingTargets =
      bp.trainingTargets ?? (bp.trainingTarget ? [bp.trainingTarget] : []);
    const nearDummy = trainingTargets.find((t) => within(t.x, t.y, 82));
    const nearGear = (bp.gearSwitches ?? []).find((gs) => within(gs.x, gs.y, 92));

    if (nearLever) {
      msg = `[${actKey}] Pull Lever`;
    } else if (nearGear) {
      msg = `Mechanism Gear — [${actKey}] or Echo Claw [${atkHint}] to pause Crusher`;
    } else if (nearWall) {
      const wrongSide =
        (nearWall.openFromSide === "right" && x < nearWall.x) ||
        (nearWall.openFromSide === "left" && x > nearWall.x);
      msg = wrongSide
        ? "Sealed from this side — find another path around"
        : `[${actKey}] Break Shortcut Barrier`;
    } else if (bp.npc && within(bp.npc.x, bp.npc.y, 110)) {
      msg =
        bp.npc.id === "r2_shopkeeper" || bp.npc.id === "r5_shopkeeper"
          ? `[${actKey}] Browse Curios with ${bp.npc.name}`
          : `[${actKey}] Speak with ${bp.npc.name}`;
    } else if (bp.crystal && within(bp.crystal.x, bp.crystal.y, 95)) {
      msg = bp.isShelter
        ? `[${actKey}] Rest & Heal at Echo Nest`
        : `[${actKey}] Resonance Crystal`;
    } else if (nearResAmber) {
      msg = isMultiplayer
        ? "Amber Crystal — Ash-Kip: strike [Q] within 2.5s of Frost-Kip!"
        : "Echo Resonance — Strike Amber [Q] (Ash-Kip) & Cyan [O] (Frost-Kip) within 2.5s!";
    } else if (nearResCyan) {
      msg = isMultiplayer
        ? "Cyan Crystal — Frost-Kip: strike [Q] within 2.5s of Ash-Kip!"
        : "Echo Resonance — Strike Amber [Q] (Ash-Kip) & Cyan [O] (Frost-Kip) within 2.5s!";
    } else if (nearDummy) {
      msg = `Training Ground — Strike dummy with Echo Claw [${atkHint}]`;
    } else {
      const activePortal = bp.transitions.find(
        (t) =>
          (!t.requiresDoor || this.localDoorOpen || Boolean(this.latestWorldSnapshot?.doorOpen)) &&
          (!t.requiredFlag || openedFlags.has(t.requiredFlag)) &&
          ((Math.abs(x - t.x) <= t.width * 0.7 && y >= t.y - 12 && y <= t.y + t.height + 24) ||
            (p2x !== undefined &&
              p2y !== undefined &&
              Math.abs(p2x - t.x) <= t.width * 0.7 &&
              p2y >= t.y - 12 &&
              p2y <= t.y + t.height + 24))
      );
      if (activePortal) {
        if (activePortal.triggerMode === "interact") {
          msg =
            activePortal.id === "shop_entrance"
              ? `[${actKey}] Enter Sanctuary Shop`
              : `[${actKey}] Return to Sanctuary`;
        } else {
          msg = "Both players stand together in doorway to cross";
        }
      } else if (partnerAtExit) {
        msg = "Partner waiting at exit passage";
      }
    }

    if (msg) {
      this.hudPromptEl.textContent = msg;
      this.hudPromptEl.hidden = false;
      this.hudPromptEl.style.display = "inline-flex";
    } else {
      this.hudPromptEl.hidden = true;
      this.hudPromptEl.style.display = "none";
    }
  }

  private bindInGameAudioMixer(root: HTMLDivElement): void {
    const masterIn = root.querySelector<HTMLInputElement>('[data-hud="mix-master"]');
    const musicIn = root.querySelector<HTMLInputElement>('[data-hud="mix-music"]');
    const sfxIn = root.querySelector<HTMLInputElement>('[data-hud="mix-sfx"]');
    const ambIn = root.querySelector<HTMLInputElement>('[data-hud="mix-amb"]');
    const masterVal = root.querySelector<HTMLSpanElement>('[data-hud="mix-master-val"]');
    const musicVal = root.querySelector<HTMLSpanElement>('[data-hud="mix-music-val"]');
    const sfxVal = root.querySelector<HTMLSpanElement>('[data-hud="mix-sfx-val"]');
    const ambVal = root.querySelector<HTMLSpanElement>('[data-hud="mix-amb-val"]');
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-hud="mix-mute"]');
    const devInvulnBtn = root.querySelector<HTMLButtonElement>('[data-hud="mix-dev-invuln"]');

    const sync = () => {
      const s = SettingsStore.get();
      if (masterIn) masterIn.value = String(s.masterVolume);
      if (musicIn) musicIn.value = String(s.musicVolume);
      if (sfxIn) sfxIn.value = String(s.sfxVolume);
      if (ambIn) ambIn.value = String(s.ambienceVolume);
      if (masterVal) masterVal.textContent = `${s.masterVolume}%`;
      if (musicVal) musicVal.textContent = `${s.musicVolume}%`;
      if (sfxVal) sfxVal.textContent = `${s.sfxVolume}%`;
      if (ambVal) ambVal.textContent = `${s.ambienceVolume}%`;
      if (muteBtn) {
        muteBtn.textContent = s.muted ? "On" : "Off";
        muteBtn.classList.toggle("is-active", s.muted);
      }
      if (devInvulnBtn) {
        devInvulnBtn.textContent = s.devUnlimitedHealth ? "On" : "Off";
        devInvulnBtn.classList.toggle("is-active", s.devUnlimitedHealth);
      }
      this.gameplaySync?.sendDevInvulnerable(s.devUnlimitedHealth);
      this.updateVitalsHud();
    };

    masterIn?.addEventListener("input", () =>
      SettingsStore.update({ masterVolume: Number(masterIn.value) })
    );
    musicIn?.addEventListener("input", () =>
      SettingsStore.update({ musicVolume: Number(musicIn.value) })
    );
    sfxIn?.addEventListener("input", () =>
      SettingsStore.update({ sfxVolume: Number(sfxIn.value) })
    );
    ambIn?.addEventListener("input", () =>
      SettingsStore.update({ ambienceVolume: Number(ambIn.value) })
    );
    muteBtn?.addEventListener("click", () => {
      const s = SettingsStore.get();
      SettingsStore.update({ muted: !s.muted });
    });
    devInvulnBtn?.addEventListener("click", () => {
      const s = SettingsStore.get();
      SettingsStore.update({ devUnlimitedHealth: !s.devUnlimitedHealth });
    });

    sync();
    this.unsubscribeAudioSettings = SettingsStore.subscribe(sync);
  }

  private updateHeadPatDiag(text: string): void {
    if (this.hudHeadPatDiagEl) {
      this.hudHeadPatDiagEl.textContent = text;
    }
  }

  private evaluateLocalHeadPatBeforeStep(
    deltaMs: number,
    p1: LocalCharacterActor,
    p2: LocalCharacterActor,
    c1: SingleCharacterControls,
    c2: SingleCharacterControls,
    bp: RoomBlueprint
  ): void {
    const s1 = p1.controller.getSprite();
    const s2 = p2.controller.getSprite();
    const b1 = s1.body as Phaser.Physics.Arcade.Body | null;
    const b2 = s2.body as Phaser.Physics.Arcade.Body | null;

    const p1Busy =
      p1.isClimbing ||
      p1.isCrawlHitboxActive ||
      this.isInsideWaterZone(s1.x, s1.y - 20, bp, this.localOpenedFlags) ||
      Boolean(c1.attackPressed) ||
      Boolean(c1.interactPressed) ||
      c1.movement.jumpPressed ||
      c1.crouchHeld ||
      this.localAttackCooldownBySlot[p1.slot] > 0 ||
      this.localHurtCooldownMs > 1000;
    const p2Busy =
      p2.isClimbing ||
      p2.isCrawlHitboxActive ||
      this.isInsideWaterZone(s2.x, s2.y - 20, bp, this.localOpenedFlags) ||
      Boolean(c2.attackPressed) ||
      Boolean(c2.interactPressed) ||
      c2.movement.jumpPressed ||
      c2.crouchHeld ||
      this.localAttackCooldownBySlot[p2.slot] > 0 ||
      this.localHurtCooldownMs > 1000;

    const evalRes = this.headPatCoordinator.update(
      deltaMs,
      {
        characterId: p1.id,
        x: s1.x,
        y: s1.y,
        vx: b1?.velocity.x ?? 0,
        vy: b1?.velocity.y ?? 0,
        grounded: Boolean(b1 && (b1.blocked.down || b1.touching.down)),
        busy: p1Busy,
      },
      {
        characterId: p2.id,
        x: s2.x,
        y: s2.y,
        vx: b2?.velocity.x ?? 0,
        vy: b2?.velocity.y ?? 0,
        grounded: Boolean(b2 && (b2.blocked.down || b2.touching.down)),
        busy: p2Busy,
      },
      true
    );

    if (evalRes.triggered) {
      const ash = p1.id === "character_a" ? p1 : p2;
      const frost = p1.id === "character_b" ? p1 : p2;
      this.pendingHeadPatBySlot[ash.slot] = "pat";
      this.pendingHeadPatBySlot[frost.slot] = "react";
      ash.lastFacing = evalRes.ashFacing;
      frost.lastFacing = evalRes.frostFacing;
      const fs = frost.controller.getSprite();
      spawnHeadPatSparkle(this, fs.x, fs.y, evalRes.ashFacing);
      console.info(
        `[HeadPat] Ash-Kip pats Frost-Kip (ashFacing=${evalRes.ashFacing}, frostX=${Math.round(fs.x)})`
      );
      this.updateHeadPatDiag("triggered (pat)");
    } else if (evalRes.reason === "dwelling") {
      this.updateHeadPatDiag(`dwelling ${Math.round(evalRes.dwellProgress * 100)}%`);
    } else if (evalRes.reason === "cooldown") {
      this.updateHeadPatDiag(`ready (${Math.ceil(evalRes.cooldownRemainingMs / 1000)}s)`);
    } else {
      this.updateHeadPatDiag(evalRes.reason);
    }
  }

  private resolveAttackDirection(
    moveX: -1 | 0 | 1,
    verticalMove: -1 | 0 | 1,
    facing: -1 | 1
  ): EchoClawDirection {
    if (verticalMove < 0) return "up";
    if (verticalMove > 0) return "down";
    if (moveX < 0) return "left";
    if (moveX > 0) return "right";
    return facing < 0 ? "left" : "right";
  }

  private toAttackAnimState(dir: EchoClawDirection): AttackAnimState {
    switch (dir) {
      case "up":
        return "attack_up";
      case "down":
        return "attack_down";
      case "left":
        return "attack_left";
      case "right":
        return "attack_right";
    }
  }

  private lastHudHeartsKey = "";
  private lastHudEchoPct = -1;
  private lastHudInvuln: boolean | null = null;

  private updateVitalsHud(): void {
    if (this.hudHeartsEl) {
      const halves = this.localSharedHalfHearts;
      const maxHalves =
        this.latestWorldSnapshot?.sharedHealth?.maxHalfHearts ??
        (this.localPurchasedShopItems.has("heart_container") ? 12 : 10);
      const heartsKey = `${halves}/${maxHalves}`;
      if (heartsKey !== this.lastHudHeartsKey) {
        this.lastHudHeartsKey = heartsKey;
        const heartCount = Math.ceil(maxHalves / 2);
        const pieces: string[] = [];
        for (let i = 0; i < heartCount; i += 1) {
          const rem = halves - i * 2;
          if (rem >= 2) {
            pieces.push('<span style="color:#f43f5e;text-shadow:0 0 6px rgba(244,63,94,0.45);">&#9829;</span>');
          } else if (rem === 1) {
            pieces.push('<span style="background:linear-gradient(90deg,#f43f5e 50%,rgba(148,163,184,0.35) 50%);-webkit-background-clip:text;-webkit-text-fill-color:transparent;">&#9829;</span>');
          } else {
            pieces.push('<span style="color:rgba(148,163,184,0.3);">&#9825;</span>');
          }
        }
        this.hudHeartsEl.innerHTML = pieces.join("");
      }
    }
    const echoPct = Math.round(Math.max(0, Math.min(100, this.localEchoMeter)));
    if (echoPct !== this.lastHudEchoPct) {
      this.lastHudEchoPct = echoPct;
      if (this.hudEchoFillEl) {
        this.hudEchoFillEl.style.width = `${echoPct}%`;
      }
      if (this.hudEchoValEl) {
        this.hudEchoValEl.textContent = `${echoPct}%`;
      }
    }
    if (this.hudShardsEl) {
      const wallet =
        this.latestWorldSnapshot?.shopState?.availableShards ??
        Math.max(0, this.localShardCurrency - this.localSpentShards);
      if (wallet !== this.lastDisplayedWallet) {
        this.hudShardsEl.textContent = String(wallet).padStart(3, "0");
        if (this.lastDisplayedWallet >= 0 && wallet > this.lastDisplayedWallet && this.hudShardsPillEl) {
          this.hudShardsPillEl.classList.remove("is-popping");
          void this.hudShardsPillEl.offsetWidth;
          this.hudShardsPillEl.classList.add("is-popping");
        }
        this.lastDisplayedWallet = wallet;
      }
    }
    if (this.hudDevBadgeEl) {
      const invuln =
        this.latestWorldSnapshot?.sharedHealth?.invulnerable ??
        SettingsStore.get().devUnlimitedHealth;
      if (invuln !== this.lastHudInvuln) {
        this.lastHudInvuln = invuln;
        this.hudDevBadgeEl.hidden = !invuln;
      }
    }
  }

  private handleShopPurchase(itemId: string): void {
    if (this.gameplaySync) {
      this.gameplaySync.sendShopPurchase(itemId);
      return;
    }

    const item = getShopCharmItem(itemId);
    if (!item) {
      return;
    }
    if (this.localPurchasedShopItems.has(item.id)) {
      this.shopOverlay?.setStatusMessage(`${item.name} is already attuned to your team.`);
      return;
    }
    const available = Math.max(0, this.localShardCurrency - this.localSpentShards);
    if (available < item.priceShards) {
      const shortage = item.priceShards - available;
      this.roomManager.getActiveRoom()?.triggerInteractionEffect("purchase_fail");
      this.shopOverlay?.setStatusMessage(
        `Finneas: "Hmm, short ${shortage} Echo ${shortage === 1 ? "Shard" : "Shards"} for ${item.name}!"`
      );
      return;
    }

    this.localSpentShards += item.priceShards;
    this.localPurchasedShopItems.add(item.id);
    if (item.id === "echo_sword" || item.id === "echo_dagger") {
      this.localEquippedWeaponStyle = item.id;
    } else if (item.id === "heart_container") {
      this.localSharedHalfHearts = Math.min(12, this.localSharedHalfHearts + 2);
    }
    this.roomManager.getActiveRoom()?.triggerInteractionEffect("purchase_success");
    GameSoundEffects.playShopPurchase();
    this.showBanner(`Acquired ${item.name}!`);
    this.shopOverlay?.setStatusMessage(
      `Finneas: "Splendid! ${item.name} is yours—shared by both Ash-Kip & Frost-Kip."`
    );
    if (this.latestWorldSnapshot) {
      this.latestWorldSnapshot = {
        ...this.latestWorldSnapshot,
        sharedHealth: {
          currentHalfHearts: this.localSharedHalfHearts,
          maxHalfHearts: this.localPurchasedShopItems.has("heart_container") ? 12 : 10,
          invulnerable: SettingsStore.get().devUnlimitedHealth,
        },
        shopState: {
          availableShards: Math.max(0, this.localShardCurrency - this.localSpentShards),
          totalShardsCollected: this.localShardCurrency,
          spentShards: this.localSpentShards,
          purchasedIds: Array.from(this.localPurchasedShopItems),
          equippedWeaponStyle: this.localEquippedWeaponStyle,
        },
      };
      this.shopOverlay?.render(this.latestWorldSnapshot);
      this.updateVitalsHud();
    }
  }
}
