export type ListenerState =
  | "sleeping"
  | "wandering"
  | "listening"
  | "investigating"
  | "searching"
  | "chasing"
  | "attacking"
  | "retreating";

export type SoundKind =
  | "footstep"
  | "run"
  | "jump"
  | "land"
  | "metal"
  | "splash"
  | "pebble";

export type ListenerSoundStimulus = {
  x: number;
  y: number;
  intensity: number; // 0.1 (quiet) .. 1.2 (very loud)
  radius: number;
  kind: SoundKind;
  sourceSessionId?: string;
};

export type ListenerTargetPlayer = {
  sessionId: string | null;
  connected: boolean;
  x: number;
  y: number;
  isHidden: boolean;
  isSilent: boolean;
};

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

export type ListenerSpawnConfig = {
  id: string;
  startX: number;
  y: number;
  minX: number;
  maxX: number;
  initialState?: "sleeping" | "wandering";
};

/**
 * Server-authoritative AI for THE LISTENER.
 * Perceives only sound & vibration stimuli rather than sight; never omnisciently
 * tracks silent or hidden players.
 */
export class ListenerAI {
  private readonly id: string;
  private x: number;
  private y: number;
  private vx = 0;
  private facing: -1 | 1 = -1;
  private state: ListenerState;
  private suspicion = 0;

  private targetX: number | null = null;
  private lastSoundKind: SoundKind | null = null;
  private stateTimerMs = 0;
  private wanderDir: -1 | 1 = -1;
  private searchSweepCount = 0;
  private chaseMemoryMs = 0;
  private attackCooldownMs = 0;
  private attackDidStrike = false;

  private readonly pendingStimuli: ListenerSoundStimulus[] = [];

  constructor(private readonly config: ListenerSpawnConfig) {
    this.id = config.id;
    this.x = config.startX;
    this.y = config.y;
    this.state = config.initialState ?? "sleeping";
    this.stateTimerMs = this.state === "sleeping" ? 999999 : 2600;
  }

  getSnapshot(): SyncedListenerSnapshot {
    return {
      id: this.id,
      x: Math.round(this.x * 10) / 10,
      y: Math.round(this.y * 10) / 10,
      vx: Math.round(this.vx),
      facing: this.facing,
      state: this.state,
      suspicion: Math.round(this.suspicion),
      targetX: this.targetX !== null ? Math.round(this.targetX) : null,
      lastSoundKind: this.lastSoundKind,
    };
  }

  receiveSound(stimulus: ListenerSoundStimulus): void {
    const dist = Math.hypot(stimulus.x - this.x, stimulus.y - this.y);
    if (dist > stimulus.radius) {
      return;
    }

    // Distance attenuation
    const falloff = Math.max(0.2, 1 - dist / stimulus.radius);
    const effective = stimulus.intensity * falloff;

    // Sleeping requires a meaningful vibration to wake up
    if (this.state === "sleeping" && effective < 0.24) {
      this.suspicion = Math.min(30, this.suspicion + effective * 35);
      return;
    }

    this.pendingStimuli.push({
      ...stimulus,
      intensity: effective,
    });
  }

  repel(fromX: number): void {
    this.pendingStimuli.length = 0;
    this.targetX = null;
    this.suspicion = 0;
    this.facing = this.x >= fromX ? 1 : -1;
    this.enterState("retreating", 2600);
  }

  step(
    deltaMs: number,
    players: ListenerTargetPlayer[]
  ): {
    snapshot: SyncedListenerSnapshot;
    struckSessionIds: string[];
  } {
    const dt = Math.min(deltaMs, 100) / 1000;
    const struckSessionIds: string[] = [];

    if (this.attackCooldownMs > 0) {
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - deltaMs);
    }

    this.processStimuli(deltaMs);

    this.stateTimerMs = Math.max(0, this.stateTimerMs - deltaMs);
    if (this.chaseMemoryMs > 0) {
      this.chaseMemoryMs = Math.max(0, this.chaseMemoryMs - deltaMs);
    }

    switch (this.state) {
      case "sleeping": {
        this.vx = 0;
        this.suspicion = Math.max(0, this.suspicion - dt * 5);
        break;
      }

      case "wandering": {
        const speed = 72;
        this.vx = this.wanderDir * speed;
        this.facing = this.wanderDir;
        this.x += this.vx * dt;

        if (this.x <= this.config.minX) {
          this.x = this.config.minX;
          this.wanderDir = 1;
        } else if (this.x >= this.config.maxX) {
          this.x = this.config.maxX;
          this.wanderDir = -1;
        }

        this.suspicion = Math.max(0, this.suspicion - dt * 6);
        if (this.stateTimerMs <= 0) {
          // Randomly pause to listen or occasionally slip back to sleep
          if (Math.random() < 0.24) {
            this.enterState("sleeping", 5000);
          } else {
            this.enterState("listening", 1500 + Math.random() * 1400);
          }
        }
        break;
      }

      case "listening": {
        this.vx = 0;
        this.suspicion = Math.max(0, this.suspicion - dt * 4);
        if (this.stateTimerMs <= 0) {
          this.wanderDir = Math.random() < 0.5 ? -1 : 1;
          this.enterState("wandering", 2400 + Math.random() * 2400);
        }
        break;
      }

      case "investigating": {
        if (this.targetX === null) {
          this.enterState("searching", 2200);
          break;
        }
        const dx = this.targetX - this.x;
        if (Math.abs(dx) <= 18) {
          this.vx = 0;
          this.searchSweepCount = 0;
          this.enterState("searching", 1800);
        } else {
          const dir: -1 | 1 = dx > 0 ? 1 : -1;
          this.facing = dir;
          this.vx = dir * 135;
          this.x = this.clampTerritory(this.x + this.vx * dt);
        }
        break;
      }

      case "searching": {
        // Sweep back and forth around last heard sound coordinate
        const sweepSpeed = 88;
        this.vx = this.facing * sweepSpeed;
        this.x = this.clampTerritory(this.x + this.vx * dt);

        if (this.stateTimerMs <= 0) {
          this.searchSweepCount += 1;
          if (this.searchSweepCount >= 3) {
            this.targetX = null;
            this.suspicion = Math.max(0, this.suspicion - 25);
            this.enterState(
              Math.random() < 0.45 ? "retreating" : "wandering",
              2200
            );
          } else {
            this.facing = this.facing === 1 ? -1 : 1;
            this.stateTimerMs = 1100;
          }
        }
        break;
      }

      case "chasing": {
        if (this.targetX === null || this.chaseMemoryMs <= 0) {
          this.searchSweepCount = 0;
          this.enterState("searching", 1400);
          break;
        }

        const dx = this.targetX - this.x;
        if (Math.abs(dx) <= 38) {
          // Check if an unhidden noisy/exposed target is within strike reach
          const prey = this.findExposedTargetInReach(players, 54);
          if (prey && this.attackCooldownMs <= 0) {
            this.enterState("attacking", 420);
            this.attackDidStrike = false;
            this.vx = 0;
            break;
          }
          // Arrived at sound origin without finding exposed prey -> search
          this.searchSweepCount = 0;
          this.enterState("searching", 1300);
        } else {
          const dir: -1 | 1 = dx > 0 ? 1 : -1;
          this.facing = dir;
          this.vx = dir * 245;
          this.x = this.clampTerritory(this.x + this.vx * dt);

          const prey = this.findExposedTargetInReach(players, 46);
          if (prey && this.attackCooldownMs <= 0) {
            this.enterState("attacking", 420);
            this.attackDidStrike = false;
            this.vx = 0;
          }
        }
        break;
      }

      case "attacking": {
        this.vx = 0;
        // Strike lands midway through the attack telegraph
        if (!this.attackDidStrike && this.stateTimerMs <= 210) {
          this.attackDidStrike = true;
          this.attackCooldownMs = 1800;
          const hit = this.findExposedTargetInReach(players, 66);
          if (hit && hit.sessionId) {
            struckSessionIds.push(hit.sessionId);
          }
        }

        if (this.stateTimerMs <= 0) {
          // Mysterious predator withdraws briefly after lunging
          this.targetX = null;
          this.suspicion = 25;
          this.enterState("retreating", 2100);
        }
        break;
      }

      case "retreating": {
        const homeMid = (this.config.minX + this.config.maxX) / 2;
        const dx = homeMid - this.x;
        if (Math.abs(dx) > 16) {
          const dir: -1 | 1 = dx > 0 ? 1 : -1;
          this.facing = dir;
          this.vx = dir * 165;
          this.x = this.clampTerritory(this.x + this.vx * dt);
        } else {
          this.vx = 0;
        }

        this.suspicion = Math.max(0, this.suspicion - dt * 15);
        if (this.stateTimerMs <= 0) {
          this.enterState("listening", 1500);
        }
        break;
      }
    }

    return {
      snapshot: this.getSnapshot(),
      struckSessionIds,
    };
  }

  private processStimuli(deltaMs: number): void {
    if (this.pendingStimuli.length === 0) {
      this.suspicion = Math.max(0, this.suspicion - (deltaMs / 1000) * 7);
      return;
    }

    // Prioritize strongest sound stimulus (allows pebble diversions to override footsteps!)
    this.pendingStimuli.sort((a, b) => b.intensity - a.intensity);
    const loudest = this.pendingStimuli[0];
    this.pendingStimuli.length = 0;

    if (this.state === "retreating" || this.state === "attacking") {
      return;
    }

    const listenBonus = this.state === "listening" ? 1.35 : 1.0;
    const gain = loudest.intensity * 62 * listenBonus;
    this.suspicion = Math.min(100, this.suspicion + gain);
    this.targetX = this.clampTerritory(loudest.x);
    this.lastSoundKind = loudest.kind;
    this.facing = this.targetX >= this.x ? 1 : -1;

    if (this.state === "sleeping") {
      if (this.suspicion >= 35 || loudest.intensity >= 0.45) {
        this.enterState("listening", 750);
      }
      return;
    }

    // Distraction pebbles always draw investigation unless already lunging
    if (loudest.kind === "pebble") {
      this.chaseMemoryMs = 0;
      this.enterState("investigating", 3200);
      return;
    }

    if (
      this.suspicion >= 72 ||
      (loudest.intensity >= 0.68 && Math.abs(loudest.x - this.x) <= 230)
    ) {
      this.chaseMemoryMs = 2600;
      this.enterState("chasing", 2600);
    } else if (this.suspicion >= 26) {
      this.enterState("investigating", 3000);
    } else if (this.state === "wandering") {
      this.enterState("listening", 1200);
    }
  }

  private findExposedTargetInReach(
    players: ListenerTargetPlayer[],
    reachX: number
  ): ListenerTargetPlayer | null {
    for (const p of players) {
      if (!p.connected || p.isHidden) {
        continue;
      }
      const dx = Math.abs(p.x - this.x);
      const dy = Math.abs(p.y - this.y);
      // Silent crouching players are harder to detect unless bumping directly into it
      const effectiveReach = p.isSilent ? 22 : reachX;
      if (dx <= effectiveReach && dy <= 76) {
        return p;
      }
    }
    return null;
  }

  private enterState(next: ListenerState, durationMs: number): void {
    this.state = next;
    this.stateTimerMs = durationMs;
  }

  private clampTerritory(x: number): number {
    return Math.max(this.config.minX, Math.min(this.config.maxX, x));
  }
}
