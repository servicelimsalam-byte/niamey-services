/**
 * Primitives cryptographiques de la messagerie.
 *
 * Référence : docs/security/messaging-encryption.md
 *
 * Aucune cryptographie maison : X25519, HKDF-SHA256, AES-256-GCM et SHA-256
 * proviennent des bibliothèques auditées `@noble/*` (versions 1.x, modules
 * CJS+ESM compatibles Expo SDK 56 et Jest). L'aléa provient du CSPRNG système
 * via `expo-crypto` (y compris les UUID v4 pour l'idempotence des messages).
 */
import * as Crypto from 'expo-crypto';
import { gcm } from '@noble/ciphers/aes';
import { x25519 } from '@noble/curves/ed25519';
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';

export const KEY_LENGTH = 32; // AES-256
export const NONCE_LENGTH = 12; // 96 bits recommandé pour GCM
export const IDENTITY_INFO = 'niamey-services-e2ee-v1';

// ---------------------------------------------------------------------------
// Aléa cryptographique
// ---------------------------------------------------------------------------

export async function randomBytes(length: number): Promise<Uint8Array> {
  return new Uint8Array(await Crypto.getRandomBytesAsync(length));
}

/** UUID v4 (identifiant de message généré par le client — idempotence/replay). */
export function randomUUID(): string {
  return Crypto.randomUUID();
}

// ---------------------------------------------------------------------------
// X25519
// ---------------------------------------------------------------------------

export interface IdentityKeyPair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
}

export function generateKeyPair(): IdentityKeyPair {
  const privateKey = x25519.utils.randomPrivateKey();
  return { privateKey, publicKey: x25519.getPublicKey(privateKey) };
}

export function publicKeyFromPrivate(privateKey: Uint8Array): Uint8Array {
  return x25519.getPublicKey(privateKey);
}

/** Secret partagé ECDH (symétrique : X25519(privA, pubB) == X25519(privB, pubA)). */
export function deriveSharedSecret(privateKey: Uint8Array, peerPublicKey: Uint8Array): Uint8Array {
  return x25519.getSharedSecret(privateKey, peerPublicKey);
}

// ---------------------------------------------------------------------------
// SHA-256 (fingerprints, sel des dérivations)
// ---------------------------------------------------------------------------

export function sha256Bytes(data: Uint8Array): Uint8Array {
  return sha256(data);
}

/**
 * Fingerprint hexadécimal d'une clé publique (30 octets) — regroupé par 4
 * pour une comparaison visuelle aisée. Déterministe : identique sur les deux
 * appareils pour la même clé.
 */
export function fingerprintOf(publicKey: Uint8Array): string {
  const digest = sha256(publicKey).slice(0, 30);
  const hex = bytesToHex(digest);
  return hex.match(/.{1,4}/g)?.join(' ') ?? hex;
}

/**
 * « Safety number » : déterministe des deux côtés (mêmes deux clés publiques
 * triées) → comparaison vocale/visuelle fiable, indépendante de l'ordre.
 */
export function safetyNumber(a: Uint8Array, b: Uint8Array): string {
  const ha = bytesToHex(a);
  const hb = bytesToHex(b);
  const [lo, hi] = ha <= hb ? [a, b] : [b, a];
  const joined = new Uint8Array(lo.length + hi.length);
  joined.set(lo, 0);
  joined.set(hi, lo.length);
  return fingerprintOf(joined);
}

// ---------------------------------------------------------------------------
// HKDF-SHA256
// ---------------------------------------------------------------------------

/** Clé de conversation (32 octets) dérivée d'un secret partagé + mission. */
export function deriveConversationKey(sharedSecret: Uint8Array, missionId: string): Uint8Array {
  const salt = sha256(new TextEncoder().encode(missionId));
  return hkdf(sha256, sharedSecret, salt, new TextEncoder().encode(IDENTITY_INFO), KEY_LENGTH);
}

/**
 * Dérivation par message (protocole v2 — X3DH-lite) :
 *   ikm = shared_secret_eph_session ∥ shared_secret_identity_session
 *   salt = SHA256(mission_id)
 *   info = "niamey-services-e2ee-v2|<sender_id>|<message_id>|<version>"
 */
export function deriveMessageKey(
  shared1: Uint8Array,
  shared2: Uint8Array,
  missionId: string,
  senderId: string,
  messageId: string,
  version: number,
): Uint8Array {
  const ikm = new Uint8Array(shared1.length + shared2.length);
  ikm.set(shared1, 0);
  ikm.set(shared2, shared1.length);
  const salt = sha256(new TextEncoder().encode(missionId));
  const info = new TextEncoder().encode(`niamey-services-e2ee-v2|${senderId}|${messageId}|${version}`);
  return hkdf(sha256, ikm, salt, info, KEY_LENGTH);
}

// ---------------------------------------------------------------------------
// AES-256-GCM (avec AAD : liaison cryptographique au contexte)
// ---------------------------------------------------------------------------

export function encryptBytes(key: Uint8Array, nonce: Uint8Array, plaintext: Uint8Array, aad?: Uint8Array): Uint8Array {
  return gcm(key, nonce, aad).encrypt(plaintext);
}

/** Lève une erreur si le tag d'authentification est invalide (altération/AAD). */
export function decryptBytes(key: Uint8Array, nonce: Uint8Array, ciphertext: Uint8Array, aad?: Uint8Array): Uint8Array {
  return gcm(key, nonce, aad).decrypt(ciphertext);
}

/** AAD canonique du protocole v2 : lie le ciphertext à (version, mission, message, expéditeur). */
export function buildAad(
  version: number,
  missionId: string,
  messageId: string,
  senderId: string,
): Uint8Array {
  return new TextEncoder().encode(`ns-e2ee-v2|${version}|${missionId}|${messageId}|${senderId}`);
}

// ---------------------------------------------------------------------------
// Encodage (sans Buffer : base64 maison minimaliste, valide pour les 32/64
// octets manipulés et les fichiers chiffrés)
// ---------------------------------------------------------------------------

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] as number;
    const b1 = bytes[i + 1] as number | undefined;
    const b2 = bytes[i + 2] as number | undefined;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)];
    out += b1 === undefined ? '=' : B64_CHARS[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)];
    out += b2 === undefined ? '=' : B64_CHARS[b2 & 63];
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/=+$/, '');
  const out = new Uint8Array(Math.floor((clean.length * 6) / 8));
  let buffer = 0;
  let bits = 0;
  let idx = 0;
  for (const ch of clean) {
    const v = B64_CHARS.indexOf(ch);
    if (v < 0) throw new Error('INVALID_BASE64');
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[idx++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
