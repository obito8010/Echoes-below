import { Room, ServerError, type Client } from "colyseus";
import {
  CoopSimulation,
  type ClientPlayerSyncPayload,
} from "../gameplay/CoopSimulation.js";
import { GuestIdentityRegistry } from "../matchmaking/GuestIdentityRegistry.js";
import { OnlineTracker } from "../matchmaking/OnlineTracker.js";
import { TeamCodeRegistry } from "../matchmaking/TeamCodeRegistry.js";

export type CharacterSlotId = "character_a" | "character_b";

export type TeamSlotState = {
  slot: 1 | 2;
  sessionId: string | null;
  guestId: string | null;
  guestLabel: string | null;
  connected: boolean;
  reconnecting: boolean;
  isHost: boolean;
  ready: boolean;
  characterId: CharacterSlotId;
};

export type TeamWaitingState = {
  roomId: string;
  mode: "private" | "random";
  teamCode: string;
  phase: "waiting" | "started";
  waitingMessage: string;
  players: [TeamSlotState, TeamSlotState];
};

type JoinTeamOptions = {
  mode?: "private" | "random";
  guestId?: string;
};

const RECONNECT_WINDOW_SECONDS = 20;
const SIM_TICK_MS = 50; // 20 Hz server simulation & snapshot broadcast

/**
 * Authoritative 2-player team room.
 * Coordinates the Waiting Room and transitions into live 20 Hz
 * cooperative gameplay synchronization via CoopSimulation.
 */
export class TeamRoom extends Room {
  private mode: "private" | "random" = "private";
  private teamCode = "";
  private phase: "waiting" | "started" = "waiting";
  private simulation: CoopSimulation | null = null;

  private slots: [TeamSlotState, TeamSlotState] = [
    {
      slot: 1,
      sessionId: null,
      guestId: null,
      guestLabel: null,
      connected: false,
      reconnecting: false,
      isHost: false,
      ready: false,
      characterId: "character_a",
    },
    {
      slot: 2,
      sessionId: null,
      guestId: null,
      guestLabel: null,
      connected: false,
      reconnecting: false,
      isHost: false,
      ready: false,
      characterId: "character_b",
    },
  ];

  override async onCreate(options: JoinTeamOptions = {}): Promise<void> {
    this.maxClients = 2;
    this.mode = options.mode === "random" ? "random" : "private";
    await this.setPrivate(true);

    this.onMessage(
      "select_character",
      (client, payload: { characterId?: unknown }) => {
        this.handleSelectCharacter(client, payload?.characterId);
      }
    );

    this.onMessage("toggle_ready", (client) => {
      this.handleToggleReady(client);
    });

    this.onMessage("start_expedition", (client) => {
      void this.handleStartExpedition(client);
    });

    this.onMessage("request_state", (client) => {
      client.send("waiting_state", this.buildWaitingState());
    });

    // Gameplay synchronization messages
    this.onMessage(
      "player_sync",
      (client, payload: Partial<ClientPlayerSyncPayload>) => {
        if (this.phase === "started" && this.simulation && payload) {
          this.simulation.applyPlayerSync(client.sessionId, payload);
        }
      }
    );

    this.onMessage("interact_request", (client) => {
      if (this.phase !== "started" || !this.simulation) {
        return;
      }
      const result = this.simulation.handleInteractionRequest(client.sessionId);
      if (result.accepted) {
        if (result.transitionedTo) {
          this.broadcast("room_transition", result.transitionedTo);
          this.broadcast("world_snapshot", this.simulation.buildSnapshot());
        } else {
          this.broadcast("interaction_event", {
            bySessionId: client.sessionId,
            effect: result.effect ?? "crystal_pulse",
          });
          if (result.effect === "shop_open" && result.shopGreeting) {
            client.send("shop_opened", result.shopGreeting);
          }
          if (result.notice) {
            this.broadcast("room_notice", { message: result.notice });
          }
        }
      } else if (result.reason) {
        client.send("room_notice", { message: result.reason });
      }
    });

    this.onMessage(
      "shop_purchase_request",
      (client, payload: { itemId?: unknown }) => {
        if (this.phase !== "started" || !this.simulation) {
          return;
        }
        const res = this.simulation.handleShopPurchase(
          client.sessionId,
          payload?.itemId
        );
        if (res.accepted) {
          this.broadcast("world_snapshot", this.simulation.buildSnapshot());
          this.broadcast("shop_reaction", { kind: "purchase_success" });
          if (res.notice) {
            this.broadcast("room_notice", { message: res.notice });
          }
        } else if (res.reason) {
          this.broadcast("shop_reaction", { kind: "purchase_fail" });
          client.send("room_notice", { message: res.reason });
        }
      }
    );

    this.onMessage(
      "shop_equip_style",
      (_client, payload: { style?: unknown }) => {
        if (this.phase !== "started" || !this.simulation) {
          return;
        }
        if (this.simulation.handleEquipWeaponStyle(payload?.style)) {
          this.broadcast("world_snapshot", this.simulation.buildSnapshot());
        }
      }
    );

    this.onMessage("request_world_snapshot", (client) => {
      if (this.phase === "started" && this.simulation) {
        client.send("world_snapshot", this.simulation.buildSnapshot());
      }
    });

    this.onMessage(
      "restore_discovery",
      (
        client,
        payload: {
          discoveredRegions?: unknown;
          exploredTransitions?: unknown;
          activatedShelters?: unknown;
        }
      ) => {
        if (this.phase !== "started" || !this.simulation || !payload) {
          return;
        }
        const changed = this.simulation.restoreDiscovery(
          payload.discoveredRegions,
          payload.exploredTransitions,
          payload.activatedShelters
        );
        if (changed) {
          this.broadcast("world_snapshot", this.simulation.buildSnapshot());
        } else {
          client.send("world_snapshot", this.simulation.buildSnapshot());
        }
      }
    );

    this.onMessage("throw_pebble", (client) => {
      if (this.phase !== "started" || !this.simulation) {
        return;
      }
      const res = this.simulation.handleThrowPebble(client.sessionId);
      if (res.accepted && res.pebble) {
        this.broadcast("pebble_thrown", res.pebble);
      }
    });

    this.onMessage(
      "echo_claw_attack",
      (client, payload: { direction?: unknown }) => {
        if (this.phase !== "started" || !this.simulation) {
          return;
        }
        const res = this.simulation.handleEchoClawAttack(
          client.sessionId,
          payload?.direction
        );
        if (res.accepted) {
          this.broadcast("echo_claw_swing", {
            bySessionId: res.bySessionId,
            characterId: res.characterId,
            direction: res.direction,
            x: res.x,
            y: res.y,
            hits: res.hits ?? [],
          });
          if (res.shortcutOpenedNotice) {
            this.broadcast("room_notice", { message: res.shortcutOpenedNotice });
          }
          this.broadcast("world_snapshot", this.simulation.buildSnapshot());
        }
      }
    );

    this.onMessage(
      "set_dev_invulnerable",
      (_client, payload: { enabled?: unknown }) => {
        if (this.phase !== "started" || !this.simulation) {
          return;
        }
        this.simulation.setDevInvulnerable(Boolean(payload?.enabled));
        this.broadcast("world_snapshot", this.simulation.buildSnapshot());
      }
    );

    this.onMessage("echo_thread_attempt", (client) => {
      if (this.phase !== "started" || !this.simulation) {
        return;
      }
      const res = this.simulation.handleEchoThreadAttempt();
      client.send("room_notice", { message: res.reason });
    });

    if (this.mode === "private") {
      this.teamCode = TeamCodeRegistry.allocate(this.roomId).formatted;
    }

    this.setSimulationInterval((deltaMs) => {
      if (this.phase !== "started" || !this.simulation) {
        return;
      }
      const stepResult = this.simulation.step(deltaMs);
      this.broadcast("world_snapshot", stepResult.snapshot);

      for (const wave of stepResult.soundWaves) {
        this.broadcast("sound_wave", wave);
      }

      for (const hurt of stepResult.hurtPlayers) {
        const target = this.clients.find((c) => c.sessionId === hurt.sessionId);
        target?.send("player_hurt", {
          source: hurt.source,
          respawn: hurt.respawn,
          knockbackDir: hurt.knockbackDir,
        });
      }

      for (const stomp of stepResult.stompEvents) {
        const target = this.clients.find((c) => c.sessionId === stomp.sessionId);
        target?.send("player_stomp_bounce", {
          enemyId: stomp.enemyId,
          x: stomp.x,
          y: stomp.y,
        });
      }

      if (stepResult.activatedCheckpoint) {
        this.broadcast("checkpoint_activated", {
          checkpointId: stepResult.activatedCheckpoint,
        });
      }

      if (stepResult.discoveredSecret) {
        this.broadcast("secret_discovered", {
          secretId: stepResult.discoveredSecret,
        });
      }

      for (const shardEvt of stepResult.collectedShards) {
        this.broadcast("echo_shard_collected", shardEvt);
      }

      if (stepResult.headPatEvent) {
        this.broadcast("coop_head_pat", stepResult.headPatEvent);
      }

      if (stepResult.transitionedTo) {
        this.broadcast("room_transition", stepResult.transitionedTo);
      }

      const restoreNotice = this.simulation.consumePendingRestoreNotice();
      if (restoreNotice) {
        this.broadcast("room_notice", { message: restoreNotice });
      }
    }, SIM_TICK_MS);
  }

  override onAuth(_client: Client, options: JoinTeamOptions = {}): boolean {
    if (this.phase === "started") {
      throw new ServerError(409, "Team has already started.");
    }

    const occupiedCount = this.slots.filter(
      (s) => s.connected || s.reconnecting
    ).length;
    if (occupiedCount >= 2 || this.clients.length >= 2) {
      throw new ServerError(409, "Team is full (2/2 players).");
    }

    if (
      typeof options.guestId === "string" &&
      this.slots.some(
        (s) => (s.connected || s.reconnecting) && s.guestId === options.guestId
      )
    ) {
      throw new ServerError(409, "This guest session is already in the room.");
    }

    return true;
  }

  override async onJoin(client: Client, options: JoinTeamOptions = {}): Promise<void> {
    const openSlot = this.slots.find((s) => !s.connected && !s.reconnecting);
    if (!openSlot) {
      throw new ServerError(409, "Team is full (2/2 players).");
    }

    const guest = GuestIdentityRegistry.resolveOrIssue(options.guestId);
    const otherSlot = this.slots.find((s) => s.slot !== openSlot.slot);
    const hasHost = this.slots.some(
      (s) => (s.connected || s.reconnecting) && s.isHost
    );

    openSlot.sessionId = client.sessionId;
    openSlot.guestId = guest.guestId;
    openSlot.guestLabel = guest.guestLabel;
    openSlot.connected = true;
    openSlot.reconnecting = false;
    openSlot.isHost = !hasHost;
    openSlot.ready = false;

    if (otherSlot && (otherSlot.connected || otherSlot.reconnecting)) {
      openSlot.characterId =
        otherSlot.characterId === "character_a" ? "character_b" : "character_a";
    } else {
      openSlot.characterId =
        openSlot.slot === 1 ? "character_a" : "character_b";
    }

    OnlineTracker.add(client.sessionId);

    if (this.slots.every((s) => s.connected || s.reconnecting)) {
      await this.lock();
    }

    client.send("guest_identity", guest);
    this.broadcastWaitingState();
  }

  override onDrop(client: Client): void {
    OnlineTracker.remove(client.sessionId);

    const slot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!slot) {
      return;
    }

    slot.connected = false;
    slot.reconnecting = true;
    if (this.phase === "waiting") {
      slot.ready = false;
    }

    this.simulation?.setPlayerConnection(client.sessionId, false, true);
    this.broadcastWaitingState();

    if (this.phase === "started") {
      this.broadcast("partner_connection", {
        connected: false,
        reconnecting: true,
        message: "Teammate dropped. Holding expedition for 20s reconnection...",
      });
    }

    this.allowReconnection(client, RECONNECT_WINDOW_SECONDS).catch(() => {
      // Timed out or rejected; Colyseus triggers onLeave automatically.
    });
  }

  override onReconnect(client: Client): void {
    const slot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!slot) {
      return;
    }

    slot.connected = true;
    slot.reconnecting = false;
    OnlineTracker.add(client.sessionId);

    this.simulation?.setPlayerConnection(client.sessionId, true, false);

    if (slot.guestId && slot.guestLabel) {
      client.send("guest_identity", {
        guestId: slot.guestId,
        guestLabel: slot.guestLabel,
      });
    }

    this.broadcastWaitingState();

    if (this.phase === "started" && this.simulation) {
      client.send("world_snapshot", this.simulation.buildSnapshot());
      this.broadcast("partner_connection", {
        connected: true,
        reconnecting: false,
        message: "Teammate reconnected.",
      });
    }
  }

  override async onLeave(client: Client): Promise<void> {
    OnlineTracker.remove(client.sessionId);

    const leavingSlot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!leavingSlot) {
      return;
    }

    this.simulation?.setPlayerConnection(client.sessionId, false, false);

    const wasHost = leavingSlot.isHost;
    leavingSlot.sessionId = null;
    leavingSlot.guestId = null;
    leavingSlot.guestLabel = null;
    leavingSlot.connected = false;
    leavingSlot.reconnecting = false;
    leavingSlot.isHost = false;
    leavingSlot.ready = false;

    const remainingSlot = this.slots.find(
      (s) => s.connected || s.reconnecting
    );
    if (remainingSlot) {
      if (wasHost) {
        remainingSlot.isHost = true;
      }
      if (this.phase === "waiting") {
        remainingSlot.ready = false;
      }
    }

    if (this.phase === "waiting") {
      await this.unlock();
    } else {
      this.broadcast("partner_connection", {
        connected: false,
        reconnecting: false,
        message: "Teammate left the expedition.",
      });
    }

    this.broadcastWaitingState();
  }

  override onDispose(): void {
    TeamCodeRegistry.releaseByRoomId(this.roomId);
  }

  private handleSelectCharacter(client: Client, rawCharacterId: unknown): void {
    if (this.phase !== "waiting") {
      return;
    }
    if (rawCharacterId !== "character_a" && rawCharacterId !== "character_b") {
      return;
    }

    const mySlot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!mySlot || !mySlot.connected) {
      return;
    }

    if (mySlot.characterId === rawCharacterId) {
      return;
    }

    const otherSlot = this.slots.find((s) => s.slot !== mySlot.slot);
    if (
      otherSlot &&
      (otherSlot.connected || otherSlot.reconnecting) &&
      otherSlot.characterId === rawCharacterId
    ) {
      if (otherSlot.ready) {
        client.send("room_notice", {
          message:
            "Your teammate is already READY with that character. Ask them to unready first to swap.",
        });
        return;
      }
      otherSlot.characterId = mySlot.characterId;
    }

    mySlot.characterId = rawCharacterId;
    mySlot.ready = false;
    this.broadcastWaitingState();
  }

  private handleToggleReady(client: Client): void {
    if (this.phase !== "waiting") {
      return;
    }
    const mySlot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!mySlot || !mySlot.connected) {
      return;
    }

    mySlot.ready = !mySlot.ready;
    this.broadcastWaitingState();
  }

  private async handleStartExpedition(client: Client): Promise<void> {
    if (this.phase !== "waiting") {
      return;
    }

    const senderSlot = this.slots.find((s) => s.sessionId === client.sessionId);
    if (!senderSlot || !senderSlot.isHost) {
      client.send("room_notice", {
        message: "Only the team host can start the expedition.",
      });
      return;
    }

    const bothConnected = this.slots.every((s) => s.connected);
    if (!bothConnected) {
      client.send("room_notice", {
        message: "Waiting for a second player before starting.",
      });
      return;
    }

    const bothReady = this.slots.every((s) => s.ready);
    if (!bothReady) {
      client.send("room_notice", {
        message: "Both players must press READY before starting.",
      });
      return;
    }

    this.phase = "started";
    TeamCodeRegistry.markStarted(this.roomId);
    await this.lock();

    this.simulation = new CoopSimulation(
      {
        sessionId: this.slots[0].sessionId,
        characterId: this.slots[0].characterId,
      },
      {
        sessionId: this.slots[1].sessionId,
        characterId: this.slots[1].characterId,
      }
    );

    this.broadcastWaitingState();
    this.broadcast("expedition_started", {
      roomId: this.roomId,
      currentRoomId: this.simulation.getRoomId(),
      players: this.slots.map((s) => ({
        slot: s.slot,
        sessionId: s.sessionId,
        guestLabel: s.guestLabel,
        characterId: s.characterId,
      })),
    });
  }

  private buildWaitingState(): TeamWaitingState {
    const connectedCount = this.slots.filter((s) => s.connected).length;
    const reconnectingCount = this.slots.filter((s) => s.reconnecting).length;
    const bothReady = connectedCount === 2 && this.slots.every((s) => s.ready);

    let waitingMessage = "Waiting for another player to join...";
    if (reconnectingCount > 0) {
      waitingMessage =
        "Teammate disconnected. Waiting up to 20s for them to reconnect...";
    } else if (connectedCount === 2 && !bothReady) {
      waitingMessage =
        "Both explorers connected. Choose your character and press READY.";
    } else if (bothReady) {
      waitingMessage =
        "Both explorers are READY! Host can now start the expedition.";
    }

    return {
      roomId: this.roomId,
      mode: this.mode,
      teamCode: this.teamCode,
      phase: this.phase,
      waitingMessage,
      players: [{ ...this.slots[0] }, { ...this.slots[1] }],
    };
  }

  private broadcastWaitingState(): void {
    this.broadcast("waiting_state", this.buildWaitingState());
  }
}
