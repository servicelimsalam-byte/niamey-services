/**
 * Protocole de chiffrement de conversation — v2 (X3DH-lite par message).
 *
 * Référence : docs/security/messaging-encryption.md
 *
 * Par rapport à la v1 (clé de conversation statique dérivée des clés
 * d'identité), la v2 apporte :
 *   * forward secrecy : chaque message utilise une clé éphémère par message
 *     combinée à la clé de session éphémère de la mission. Compromettre les
 *     clés d'identité (statiques) ne permet pas de déchiffrer les messages
 *     passés.
 *   * AAD : le ciphertext est lié cryptographiquement à
 *     (version, mission, message, expéditeur) — impossible de le déplacer.
 *   * relecture : l'expéditeur conserve la clé de message enveloppée par sa
 *     clé de stockage locale (le serveur ne peut pas l'ouvrir).
 *   * pas de fallback « clé aléatoire locale » : si la clé de session du
 *     destinataire est absente, on NE chiffre PAS (état UI « Sécurisation… »).
 *
 * Aucune cryptographie maison : les primitives proviennent de `primitives.ts`
 * (noble audité + expo-crypto).
 */
import { hkdf } from '@noble/hashes/hkdf';
import { sha256 } from '@noble/hashes/sha256';
import { ensureStorageKey } from './keychain';
import {
  base64ToBytes,
  buildAad,
  bytesToBase64,
  decryptBytes,
  deriveMessageKey,
  deriveSharedSecret,
  encryptBytes,
  generateKeyPair,
  KEY_LENGTH,
  NONCE_LENGTH,
  randomBytes,
  type IdentityKeyPair,
} from './primitives';

export const CRYPTO_VERSION = 2;

export interface EncryptedPayload {
  /** Base64 du ciphertext AES-256-GCM. */
  ciphertext: string;
  /** Base64 du nonce (12 octets). */
  iv: string;
}

// ---------------------------------------------------------------------------
// Chiffrement d'un message (v2)
// ---------------------------------------------------------------------------

export interface EncryptMessageV2Input {
  missionId: string;
  /** Id du message (généré par le client AVANT chiffrement — entre dans l'AAD). */
  messageId: string;
  /** Id d'utilisateur de l'EXPÉDITEUR (entre dans l'AAD). */
  senderId: string;
  /** Identité X25519 du compte (expéditeur). */
  identity: IdentityKeyPair;
  /** Clé privée de la session éphémère de la mission (appareil local). */
  sessionPriv: Uint8Array;
  /** Clé publique de session éphémère du DESTINATAIRE. */
  peerSessionPub: Uint8Array;
  plaintext: string;
}

export interface EncryptedMessageV2 extends EncryptedPayload {
  /** Base64 de la clé publique éphémère par message (stockée, non secrète). */
  senderEphPub: string;
  /** Enveloppe de relecture : clé de message chiffrée avec la clé de stockage locale. */
  senderKeyWrap: string;
  senderKeyIv: string;
  version: number;
}

/** Préparation d'un message : payload chiffré + clé de message locale (jamais persistée). */
export interface PreparedMessageV2 {
  /** Tout ce qui est envoyé au serveur (ciphertext, iv, eph pub, enveloppe). */
  payload: EncryptedMessageV2;
  /** Clé de message — usage local immédiat (enveloppe des médias), puis abandonnée. */
  msgKey: Uint8Array;
}

/**
 * Dérive la clé de message (côté expéditeur : éphémère par message + session)
 * et prépare l'enveloppe de relecture, SANS chiffrer de texte. Utilisé pour
 * les médias (message sans texte) et par `prepareMessageV2`.
 */
export async function prepareMessageKeyV2(
  input: Omit<EncryptMessageV2Input, 'plaintext'>,
): Promise<PreparedMessageV2> {
  const msgEph = generateKeyPair();
  const shared1 = deriveSharedSecret(msgEph.privateKey, input.peerSessionPub);
  const shared2 = deriveSharedSecret(input.identity.privateKey, input.peerSessionPub);
  const msgKey = deriveMessageKey(
    shared1,
    shared2,
    input.missionId,
    input.senderId,
    input.messageId,
    CRYPTO_VERSION,
  );
  const aad = buildAad(CRYPTO_VERSION, input.missionId, input.messageId, input.senderId);

  // Relecture par l'expéditeur : clé de message enveloppée avec la clé de
  // stockage locale. Le serveur stocke l'enveloppe mais ne peut pas l'ouvrir.
  const storageKey = await ensureStorageKey();
  const wrapNonce = await randomBytes(NONCE_LENGTH);
  const wrap = encryptBytes(storageKey, wrapNonce, msgKey, aad);

  return {
    payload: {
      ciphertext: '',
      iv: '',
      senderEphPub: bytesToBase64(msgEph.publicKey),
      senderKeyWrap: bytesToBase64(wrap),
      senderKeyIv: bytesToBase64(wrapNonce),
      version: CRYPTO_VERSION,
    },
    msgKey,
  };
}

/**
 * Chiffre un message pour le destinataire.
 * La clé éphémère par message est générée, utilisée puis abandonnée (jamais
 * stockée) → forward secrecy. La clé de message est également enveloppée pour
 * la relecture par l'expéditeur (clé de stockage locale, jamais envoyée).
 */
export async function prepareMessageV2(input: EncryptMessageV2Input): Promise<PreparedMessageV2> {
  const prepared = await prepareMessageKeyV2(input);
  const nonce = await randomBytes(NONCE_LENGTH);
  const aad = buildAad(CRYPTO_VERSION, input.missionId, input.messageId, input.senderId);
  const ciphertext = encryptBytes(prepared.msgKey, nonce, new TextEncoder().encode(input.plaintext), aad);
  return {
    payload: { ...prepared.payload, ciphertext: bytesToBase64(ciphertext), iv: bytesToBase64(nonce) },
    msgKey: prepared.msgKey,
  };
}

// ---------------------------------------------------------------------------
// Déchiffrement d'un message (v2)
// ---------------------------------------------------------------------------

export interface DecryptMessageV2Input {
  missionId: string;
  messageId: string;
  /** Id d'utilisateur de l'EXPÉDITEUR (dans l'AAD). */
  senderId: string;
  /** Id d'utilisateur du déchiffreur (détecte la relecture de ses propres messages). */
  myUserId: string;
  /** Identité X25519 du compte (celui qui déchiffre). */
  identity: IdentityKeyPair;
  /** Clé privée de session éphémère de la mission. */
  sessionPriv: Uint8Array;
  /** Clé publique d'identité de l'EXPÉDITEUR. */
  senderIdentityPub: Uint8Array;
  /** Base64 de la clé éphémère par message (stockée avec le message). */
  senderEphPub: string;
  ciphertextB64: string;
  ivB64: string;
  /** Enveloppe de relecture — requise si `senderId === myUserId`. */
  senderKeyWrap?: string | null;
  senderKeyIv?: string | null;
}

/**
 * Résout la clé de message d'un message v2 (relecture expéditeur OU dérivation
 * côté destinataire). Retourne null si le contexte est insuffisant.
 * Ne lève jamais d'exception pour un contenu invalide.
 */
export async function resolveMessageKeyV2(input: DecryptMessageV2Input): Promise<Uint8Array | null> {
  try {
    const aad = buildAad(CRYPTO_VERSION, input.missionId, input.messageId, input.senderId);
    if (input.senderId === input.myUserId) {
      // Relecture de ses propres messages : clé déchiffrée depuis l'enveloppe.
      if (!input.senderKeyWrap || !input.senderKeyIv) return null;
      const storageKey = await ensureStorageKey();
      const msgKey = decryptBytes(
        storageKey,
        base64ToBytes(input.senderKeyIv),
        base64ToBytes(input.senderKeyWrap),
        aad,
      );
      return msgKey.length === KEY_LENGTH ? msgKey : null;
    }
    // Message reçu : dérivation X3DH-lite.
    const shared1 = deriveSharedSecret(input.sessionPriv, base64ToBytes(input.senderEphPub));
    const shared2 = deriveSharedSecret(input.sessionPriv, input.senderIdentityPub);
    const msgKey = deriveMessageKey(
      shared1,
      shared2,
      input.missionId,
      input.senderId,
      input.messageId,
      CRYPTO_VERSION,
    );
    return msgKey.length === KEY_LENGTH ? msgKey : null;
  } catch {
    return null;
  }
}

/**
 * Déchiffre un message v2. Retourne le texte en clair, ou null si la clé est
 * absente / le ciphertext altéré / l'AAD ne correspond pas (message déplacé).
 * Ne lève jamais d'exception pour un contenu invalide.
 */
export async function decryptMessageV2(input: DecryptMessageV2Input): Promise<string | null> {
  try {
    const msgKey = await resolveMessageKeyV2(input);
    if (!msgKey) return null;
    const aad = buildAad(CRYPTO_VERSION, input.missionId, input.messageId, input.senderId);
    const plain = decryptBytes(msgKey, base64ToBytes(input.ivB64), base64ToBytes(input.ciphertextB64), aad);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Legacy v1 (lecture uniquement)
// ---------------------------------------------------------------------------

/**
 * Clé de conversation legacy v1, dérivée des clés d'identité statiques.
 * Utilisée uniquement pour déchiffrer les messages envoyés avant la v2
 * (`crypto_version = 1`). Retourne null si la clé publique du correspondant
 * est absente : il n'existe PLUS de fallback « clé locale aléatoire ».
 */
export function getLegacyConversationKey(
  myPrivateKey: Uint8Array,
  otherPublicKey: Uint8Array | null,
  missionId: string,
): Uint8Array | null {
  if (!otherPublicKey) return null;
  const shared = deriveSharedSecret(myPrivateKey, otherPublicKey);
  const salt = sha256(new TextEncoder().encode(missionId));
  const info = new TextEncoder().encode('niamey-services-e2ee-v1');
  return hkdf(sha256, shared, salt, info, KEY_LENGTH);
}

// ---------------------------------------------------------------------------
// Clés de fichier (médias) — enveloppées avec la clé de MESSAGE (v2)
// ---------------------------------------------------------------------------

/** Chiffre une clé de fichier avec la clé de message (enveloppe v2). */
export async function wrapFileKeyWithMessageKey(
  msgKey: Uint8Array,
  fileKey: Uint8Array,
  aad?: Uint8Array,
): Promise<EncryptedPayload> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const wrapped = encryptBytes(msgKey, nonce, fileKey, aad);
  return { ciphertext: bytesToBase64(wrapped), iv: bytesToBase64(nonce) };
}

export function unwrapFileKeyWithMessageKey(
  msgKey: Uint8Array,
  encB64: string,
  ivB64: string,
  aad?: Uint8Array,
): Uint8Array | null {
  try {
    return decryptBytes(msgKey, base64ToBytes(ivB64), base64ToBytes(encB64), aad);
  } catch {
    return null;
  }
}

export interface EncryptedFile {
  /** Ciphertext prêt pour l'upload (application/octet-stream). */
  ciphertext: Uint8Array;
  iv: string;
}

export async function encryptFile(fileKey: Uint8Array, bytes: Uint8Array, aad?: Uint8Array): Promise<EncryptedFile> {
  const nonce = await randomBytes(NONCE_LENGTH);
  const ciphertext = encryptBytes(fileKey, nonce, bytes, aad);
  return { ciphertext, iv: bytesToBase64(nonce) };
}

/** Retourne null si la clé est fausse ou si le fichier est altéré. */
export function decryptFile(fileKey: Uint8Array, ciphertext: Uint8Array, ivB64: string, aad?: Uint8Array): Uint8Array | null {
  try {
    return decryptBytes(fileKey, base64ToBytes(ivB64), ciphertext, aad);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Compatibilité avec la v1 (tests et code legacy)
// ---------------------------------------------------------------------------
export {
  decryptText as decryptTextLegacy,
  encryptText as encryptTextLegacy,
  unwrapFileKey as unwrapFileKeyLegacy,
  wrapFileKey as wrapFileKeyLegacy,
} from './legacy';
