import { normalizeEmail } from './validation';
import type { EncryptedPayload } from '../types';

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

// ---------------------------------------------------------------------------
// End-to-End Encryption (Per-Room Ephemeral ECDH P-256 + AES-256-GCM)
// ---------------------------------------------------------------------------

interface StoredRoomKeyPair {
  pub: string;
  priv: JsonWebKey;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function keyStorageName(uid: string, roomId: string): string {
  return `kesher_e2ee_${uid}_${roomId}`;
}

function stripToPublicJwk(raw: JsonWebKey): string {
  const clean = {
    kty: raw.kty,
    crv: raw.crv,
    x: raw.x,
    y: raw.y,
  };
  return JSON.stringify(clean);
}

function parsePeerPublicJwk(json: string): JsonWebKey {
  const parsed = JSON.parse(json) as JsonWebKey;
  if (
    !parsed ||
    parsed.kty !== 'EC' ||
    parsed.crv !== 'P-256' ||
    typeof parsed.x !== 'string' ||
    typeof parsed.y !== 'string' ||
    'd' in parsed
  ) {
    throw new Error('מפתח הצפנה ציבורי אינו תקין.');
  }
  return { kty: 'EC', crv: 'P-256', x: parsed.x, y: parsed.y };
}

/**
 * Loads or generates an ephemeral ECDH P-256 keypair scoped to a single room and tab session.
 * Private keys stay strictly in browser memory/sessionStorage and are NEVER sent to Firestore.
 */
export async function getOrCreateRoomKeyPair(
  uid: string,
  roomId: string,
): Promise<{ privateKey: CryptoKey; publicKeyJson: string }> {
  const storageKey = keyStorageName(uid, roomId);

  try {
    const rawStored = sessionStorage.getItem(storageKey);
    if (rawStored) {
      const parsed = JSON.parse(rawStored) as StoredRoomKeyPair;
      if (parsed?.pub && parsed?.priv) {
        parsePeerPublicJwk(parsed.pub);
        const privateKey = await crypto.subtle.importKey(
          'jwk',
          parsed.priv,
          { name: 'ECDH', namedCurve: 'P-256' },
          false,
          ['deriveKey'],
        );
        return { privateKey, publicKeyJson: parsed.pub };
      }
    }
  } catch {
    // Regenerate cleanly if sessionStorage is unavailable or corrupted
  }

  const pair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey'],
  );
  const rawPub = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const rawPriv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicKeyJson = stripToPublicJwk(rawPub);

  try {
    const record: StoredRoomKeyPair = { pub: publicKeyJson, priv: rawPriv };
    sessionStorage.setItem(storageKey, JSON.stringify(record));
  } catch {
    // Continue with in-memory key if sessionStorage is blocked
  }

  // Re-import as non-extractable for runtime operations
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    rawPriv,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveKey'],
  );

  return { privateKey, publicKeyJson };
}

export function clearRoomKeyPair(uid: string, roomId: string): void {
  try {
    sessionStorage.removeItem(keyStorageName(uid, roomId));
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Derives a shared non-extractable 256-bit AES-GCM key via ECDH P-256.
 */
export async function deriveRoomAesKey(
  myPrivateKey: CryptoKey,
  peerPublicKeyJson: string,
): Promise<CryptoKey> {
  const peerJwk = parsePeerPublicJwk(peerPublicKeyJson);
  const peerPublicKey = await crypto.subtle.importKey(
    'jwk',
    peerJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );

  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Computes a short human-verifiable fingerprint (e.g. "4A9F-12C0-88E3")
 * shared identically by both computers once keys are exchanged.
 */
export async function computeSafetyFingerprint(pubA: string, pubB: string): Promise<string> {
  const material = [pubA, pubB].sort().join('|');
  const encoded = new TextEncoder().encode(material);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hex = Array.from(new Uint8Array(digest).subarray(0, 6))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

/**
 * Encrypts a message payload ({ text, tokens }) using AES-256-GCM with a unique 96-bit random IV.
 */
export async function encryptRoomPayload(
  aesKey: CryptoKey,
  payload: EncryptedPayload,
): Promise<{ ciphertext: string; iv: string }> {
  const ivBytes = new Uint8Array(12);
  crypto.getRandomValues(ivBytes);
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    aesKey,
    plaintextBytes,
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(ivBytes),
  };
}

/**
 * Decrypts a Base64 AES-256-GCM payload back into { text, tokens }.
 */
export async function decryptRoomPayload(
  aesKey: CryptoKey,
  ciphertextB64: string,
  ivB64: string,
): Promise<EncryptedPayload> {
  const ciphertextBytes = base64ToBytes(ciphertextB64);
  const ivBytes = base64ToBytes(ivB64);
  const decryptedBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(ivBytes),
    },
    aesKey,
    new Uint8Array(ciphertextBytes),
  );
  const rawText = new TextDecoder().decode(decryptedBuf);
  const parsed = JSON.parse(rawText) as Partial<EncryptedPayload>;
  return {
    text: typeof parsed.text === 'string' ? parsed.text : '',
    tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
  };
}
