export type GuestIdentity = {
  guestId: string;
  guestLabel: string;
};

const STORAGE_KEY = "echoes_below_guest_v1";

/**
 * Manages a temporary per-tab guest identity issued by the server.
 * Uses sessionStorage (not localStorage) so each browser tab gets
 * its own independent guest session without accounts or login.
 */
class GuestIdentityStoreImpl {
  private cached: GuestIdentity | null = this.load();

  getCached(): GuestIdentity | null {
    return this.cached ? { ...this.cached } : null;
  }

  save(identity: GuestIdentity): void {
    this.cached = { ...identity };
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
    } catch {
      // Ignore private mode storage failures
    }
  }

  async ensure(endpoint: string): Promise<GuestIdentity | null> {
    try {
      const existingId = this.cached?.guestId;
      const query = existingId
        ? `?guestId=${encodeURIComponent(existingId)}`
        : "";
      const response = await fetch(`${endpoint}/guest${query}`);
      if (!response.ok) {
        return this.cached;
      }
      const identity = (await response.json()) as GuestIdentity;
      if (identity?.guestId && identity?.guestLabel) {
        this.save(identity);
        return this.getCached();
      }
    } catch {
      // Server may be offline; return cached if available
    }
    return this.cached;
  }

  private load(): GuestIdentity | null {
    try {
      const raw = window.sessionStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw) as Partial<GuestIdentity>;
      if (
        typeof parsed.guestId === "string" &&
        typeof parsed.guestLabel === "string"
      ) {
        return {
          guestId: parsed.guestId,
          guestLabel: parsed.guestLabel,
        };
      }
      return null;
    } catch {
      return null;
    }
  }
}

export const GuestIdentityStore = new GuestIdentityStoreImpl();
