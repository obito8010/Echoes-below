type OnlineCountListener = (count: number) => void;

/**
 * Tracks active connected sessions across server rooms so the Main Menu
 * and Lobby always display an immediate, accurate online player count.
 * Disconnected sessions are removed immediately so dropped players are
 * never counted indefinitely.
 */
class OnlineTrackerImpl {
  private readonly activeSessions = new Set<string>();
  private readonly listeners = new Set<OnlineCountListener>();

  add(sessionId: string): number {
    const had = this.activeSessions.has(sessionId);
    this.activeSessions.add(sessionId);
    const total = this.activeSessions.size;
    if (!had) {
      this.notify(total);
    }
    return total;
  }

  remove(sessionId: string): number {
    const deleted = this.activeSessions.delete(sessionId);
    const total = this.activeSessions.size;
    if (deleted) {
      this.notify(total);
    }
    return total;
  }

  count(): number {
    return this.activeSessions.size;
  }

  subscribe(listener: OnlineCountListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(total: number): void {
    for (const listener of this.listeners) {
      listener(total);
    }
  }
}

export const OnlineTracker = new OnlineTrackerImpl();
