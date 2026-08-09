/**
 * Fonctions de chiffrement v1 (clé de conversation statique).
 *
 * Conservées uniquement pour :
 *   * déchiffrer les messages envoyés avant la v2 (`crypto_version = 1`) ;
 *   * compatibilité des tests existants.
 *
 * Les nouveaux messages passent obligatoirement par le protocole v2
 * (voir `conversation.ts`).
 */
import {
  base64ToBytes,
  bytesToBase64,
  decryptBytes,
  encryptBytes,
  NONCE_LENGTH,
  randomBytes,
} from './primitives';

export interface LegacyPayload {
  ciphertext: string;
  iv: string;
}

/** Chiffre un texte avec la clé de conversation v1 (sans AAD, comme en v1). */
export async function encryptText(key: Uint8Array, text: string): Promise<LegacyPayload> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const ciphertext = encryptBytes(key, nonce, new TextEncoder().encode(text));
  return { ciphertext: bytesToBase64(ciphertext), iv: bytesToBase64(nonce) };
}

/** Déchiffre un texte v1 ; null si clé absente ou ciphertext altéré. */
export function decryptText(key: Uint8Array, ciphertextB64: string, ivB64: string): string | null {
  try {
    const plain = decryptBytes(key, base64ToBytes(ivB64), base64ToBytes(ciphertextB64));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/** Chiffre une clé de fichier avec la clé de conversation v1 (enveloppe). */
export async function wrapFileKey(key: Uint8Array, fileKey: Uint8Array): Promise<LegacyPayload> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const wrapped = encryptBytes(key, nonce, fileKey);
  return { ciphertext: bytesToBase64(wrapped), iv: bytesToBase64(nonce) };
}

export function unwrapFileKey(key: Uint8Array, encB64: string, ivB64: string): Uint8Array | null {
  try {
    return decryptBytes(key, base64ToBytes(ivB64), base64ToBytes(encB64));
  } catch {
    return null;
  }
}
