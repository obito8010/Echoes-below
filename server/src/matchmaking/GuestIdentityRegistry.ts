import { randomBytes } from "node:crypto";

export type GuestIdentity = {
  guestId: string;
  guestLabel: string;
};

/**
 * Issues and validates temporary guest identities on the server
 * without any accounts, emails, or passwords.
 */
class GuestIdentityRegistryImpl {
  private readonly issuedGuests = new Map<string, GuestIdentity>();

  issue(): GuestIdentity {
    const idBytes = randomBytes(8).toString("hex");
    const suffix = randomBytes(2).toString("hex").toUpperCase();
    const identity: GuestIdentity = {
      guestId: `guest_${idBytes}`,
      guestLabel: `Explorer-${suffix}`,
    };
    this.issuedGuests.set(identity.guestId, identity);
    return identity;
  }

  resolveOrIssue(rawGuestId: unknown): GuestIdentity {
    if (typeof rawGuestId === "string") {
      const existing = this.issuedGuests.get(rawGuestId);
      if (existing) {
        return existing;
      }
    }
    return this.issue();
  }
}

export const GuestIdentityRegistry = new GuestIdentityRegistryImpl();
