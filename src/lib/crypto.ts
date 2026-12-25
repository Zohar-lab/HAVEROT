import { normalizeEmail } from './validation';

/**
 * Computes a lowercase SHA-256 hex digest of a normalized organizational email.
 * Used for exact-match lookup in emailDirectory without exposing or listing emails.
 */
export async function sha256Email(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const encoded = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates a readable 6-character pairing code (excludes confusing 0/O/1/I).
 */
export function generateStationCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += PAIRING_ALPHABET[bytes[i] % PAIRING_ALPHABET.length];
  }
  return code;
}

/**
 * Generates a safe alphanumeric document ID matching ^[a-zA-Z0-9_-]+$.
 */
export function generateDocId(prefix = 'id'): string {
  const bytes = new Uint8Array(10);
  crypto.getRandomValues(bytes);
  const suffix = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${suffix}`;
}
