/**
 * Chiffrement de conversation : dérivation de la clé, chiffrement des textes,
 * enveloppe des clés de fichiers et chiffrement des fichiers.
 *
 * Référence : docs/security/messaging-encryption.md
 */
import {
  KEY_LENGTH,
  NONCE_LENGTH,
  base64ToBytes,
  bytesToBase64,
  decryptBytes,
  deriveConversationKey,
  deriveSharedSecret,
  encryptBytes,
  randomBytes,
} from './primitives';
import {
  getLocalConversationKey,
  storeLocalConversationKey,
} from './keychain';

export interface EncryptedPayload {
  /** Base64 du ciphertext AES-256-GCM. */
  ciphertext: string;
  /** Base64 du nonce (12 octets). */
  iv: string;
}

// ---------------------------------------------------------------------------
// Clé de conversation
// ---------------------------------------------------------------------------

/**
 * Clé de conversation pour une mission.
 *
 * - Si la clé publique de l'autre participant est disponible : dérivation
 *   déterministe X25519 + HKDF (les deux côtés obtiennent la même clé).
 * - Sinon : clé aléatoire persistée localement (l'autre ne peut pas
 *   déchiffrer tant qu'il n'a pas publié sa clé — comportement documenté).
 */
export async function getOrCreateConversationKey(
  missionId: string,
  myPrivateKey: Uint8Array,
  otherPublicKey: Uint8Array | null,
): Promise<Uint8Array> {
  if (otherPublicKey) {
    const shared = deriveSharedSecret(myPrivateKey, otherPublicKey);
    return deriveConversationKey(shared, missionId);
  }
  const local = await getLocalConversationKey(missionId);
  if (local && local.length === KEY_LENGTH) return local;
  const fresh = await randomBytes(KEY_LENGTH);
  await storeLocalConversationKey(missionId, fresh);
  return fresh;
}

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------

export async function encryptText(key: Uint8Array, text: string): Promise<EncryptedPayload> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const ciphertext = encryptBytes(key, nonce, new TextEncoder().encode(text));
  return { ciphertext: bytesToBase64(ciphertext), iv: bytesToBase64(nonce) };
}

/** Retourne null si la clé est absente ou si le ciphertext est invalide/altéré. */
export function decryptText(key: Uint8Array, ciphertextB64: string, ivB64: string): string | null {
  try {
    const plain = decryptBytes(key, base64ToBytes(ivB64), base64ToBytes(ciphertextB64));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Enveloppe de clé de fichier
// ---------------------------------------------------------------------------

/** Chiffre une clé de fichier avec la clé de conversation (enveloppe). */
export async function wrapFileKey(key: Uint8Array, fileKey: Uint8Array): Promise<EncryptedPayload> {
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

// ---------------------------------------------------------------------------
// Fichiers (médias)
// ---------------------------------------------------------------------------

export interface EncryptedFile {
  /** Ciphertext prêt pour l'upload (application/octet-stream). */
  ciphertext: Uint8Array;
  iv: string;
}

export async function encryptFile(fileKey: Uint8Array, bytes: Uint8Array): Promise<EncryptedFile> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const ciphertext = encryptBytes(fileKey, nonce, bytes);
  return { ciphertext, iv: bytesToBase64(nonce) };
}

/** Retourne null si la clé est fausse ou si le fichier est altéré. */
export function decryptFile(fileKey: Uint8Array, ciphertext: Uint8Array, ivB64: string): Uint8Array | null {
  try {
    return decryptBytes(fileKey, base64ToBytes(ivB64), ciphertext);
  } catch {
    return null;
  }
}
