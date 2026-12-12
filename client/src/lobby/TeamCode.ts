/**
 * Uses an unambiguous 32-character alphabet (omits 0, O, 1, I)
 * so team codes are easy to read and hard to guess.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const TEAM_CODE_LENGTH = 8;

/**
 * Generates a cryptographically random 8-character team code formatted as XXXX-XXXX.
 */
export function generateTeamCode(): string {
  const bytes = new Uint8Array(TEAM_CODE_LENGTH);
  window.crypto.getRandomValues(bytes);

  let raw = "";
  for (let i = 0; i < TEAM_CODE_LENGTH; i += 1) {
    raw += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }

  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

/**
 * Normalizes user-entered team codes by trimming whitespace, uppercasing,
 * and removing dashes or spaces.
 */
export function normalizeTeamCode(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]+/g, "");
}

/**
 * Formats an 8-character normalized code as XXXX-XXXX for display.
 */
export function formatTeamCode(normalized: string): string {
  if (normalized.length <= 4) {
    return normalized;
  }
  return `${normalized.slice(0, 4)}-${normalized.slice(4, 8)}`;
}

export type TeamCodeValidation =
  | { valid: true; normalized: string; formatted: string }
  | { valid: false; message: string };

/**
 * Validates that a team code has the expected length and allowed characters.
 */
export function validateTeamCode(input: string): TeamCodeValidation {
  const normalized = normalizeTeamCode(input);

  if (normalized.length === 0) {
    return {
      valid: false,
      message: "Enter an 8-character team code to join.",
    };
  }

  if (normalized.length !== TEAM_CODE_LENGTH) {
    return {
      valid: false,
      message: `Team code must be ${TEAM_CODE_LENGTH} characters (example: K7M9-P4QX).`,
    };
  }

  for (const ch of normalized) {
    if (!CODE_ALPHABET.includes(ch)) {
      return {
        valid: false,
        message:
          "Invalid characters. Use letters A–Z and numbers 2–9 (0, 1, O, and I are not used).",
      };
    }
  }

  return {
    valid: true,
    normalized,
    formatted: formatTeamCode(normalized),
  };
}
