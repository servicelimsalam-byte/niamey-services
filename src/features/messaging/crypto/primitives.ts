/**
 * Primitives cryptographiques de la messagerie.
 *
 * Référence : docs/security/messaging-encryption.md
 *
 * Aucune cryptographie maison : X25519, HKDF-SHA256 et AES-256-GCM proviennent
 * des bibliothèques auditées `@noble/*` (versions 1.x, modules CJS+ESM
 * compatibles Expo SDK 56 et Jest). L'aléa provient du CSPRNG système via
 * `expo-crypto`.
 */
import { getRandomBytesAsync } from 'expo-crypto';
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
  return new Uint8Array(await getRandomBytesAsync(length));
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
// HKDF-SHA256
// ---------------------------------------------------------------------------

/** Clé de conversation (32 octets) dérivée d'un secret partagé + mission. */
export function deriveConversationKey(sharedSecret: Uint8Array, missionId: string): Uint8Array {
  const salt = sha256(new TextEncoder().encode(missionId));
  return hkdf(sha256, sharedSecret, salt, new TextEncoder().encode(IDENTITY_INFO), KEY_LENGTH);
}

// ---------------------------------------------------------------------------
// AES-256-GCM
// ---------------------------------------------------------------------------

export function encryptBytes(key: Uint8Array, nonce: Uint8Array, plaintext: Uint8Array): Uint8Array {
  return gcm(key, nonce).encrypt(plaintext);
}

/** Lève une erreur si le tag d'authentification est invalide (altération). */
export function decryptBytes(key: Uint8Array, nonce: Uint8Array, ciphertext: Uint8Array): Uint8Array {
  return gcm(key, nonce).decrypt(ciphertext);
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
