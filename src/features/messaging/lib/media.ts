/**
 * Couche médias chiffrés : lecture des fichiers locaux, chiffrement avant
 * upload (bucket privé), déchiffrement à la lecture vers un fichier temporaire.
 *
 * Protocole v2 : la clé de fichier (aléatoire) est enveloppée avec la clé de
 * MESSAGE du message (X3DH-lite). Le bucket ne contient que des ciphertexts ;
 * la lecture passe par des URLs signées temporaires.
 *
 * Référence : docs/security/messaging-encryption.md
 */
import * as FileSystem from 'expo-file-system/legacy';
import type { Message } from '@/infrastructure/supabase/types';
import { base64ToBytes, bytesToBase64, KEY_LENGTH, randomBytes } from '../crypto/primitives';
import {
  decryptFile,
  encryptFile,
  unwrapFileKeyWithMessageKey,
  wrapFileKeyWithMessageKey,
} from '../crypto/conversation';
import { fetchMediaBytes, MAX_MEDIA_BYTES, resolveMediaUrl, uploadMessageMedia } from '../messaging.service';

// ---------------------------------------------------------------------------
// Lecture / écriture de fichiers locaux
// ---------------------------------------------------------------------------

export async function readFileBytes(uri: string): Promise<Uint8Array> {
  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return base64ToBytes(b64);
}

export async function writeTempFile(suffix: string, bytes: Uint8Array): Promise<string> {
  const dir = FileSystem.cacheDirectory ?? '';
  const name = `e2ee-${Date.now()}-${Math.random().toString(36).slice(2)}${suffix}`;
  const path = `${dir}${name}`;
  await FileSystem.writeAsStringAsync(path, bytesToBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });
  return path;
}

export function extensionFor(m: Message): string {
  const ext = m.media_name?.split('.').pop();
  if (ext && ext.length <= 5 && /^[a-z0-9]+$/i.test(ext)) return `.${ext.toLowerCase()}`;
  if (m.media_type === 'image') return '.jpg';
  if (m.media_type === 'voice') return '.m4a';
  if (m.media_type === 'video') return '.mp4';
  return '.bin';
}

// ---------------------------------------------------------------------------
// Envoi : chiffrer puis uploader
// ---------------------------------------------------------------------------

export interface EncryptedUploadResult {
  path: string;
  name: string;
  size: number;
  /** Enveloppe (clé de MESSAGE v2) de la clé du fichier. */
  mediaKeyEnc: string;
  mediaIv: string;
}

/**
 * Chiffre un fichier local avec une clé aléatoire, téléverse le ciphertext
 * dans le bucket privé et retourne le chemin + l'enveloppe de la clé.
 *
 * Limite mémoire : le fichier est entièrement bufferisé en Uint8Array
 * (plaintext + ciphertext) — une limite haute est appliquée pour rester dans
 * des budgets mobiles raisonnables (voir MAX_MEDIA_BYTES).
 */
export async function encryptAndUploadMedia(
  missionId: string,
  uri: string,
  fileName: string,
  fileKey: Uint8Array,
  msgKey: Uint8Array,
): Promise<EncryptedUploadResult> {
  const bytes = await readFileBytes(uri);
  if (bytes.length > MAX_MEDIA_BYTES) {
    throw new Error('MEDIA_TOO_LARGE');
  }
  const encrypted = await encryptFile(fileKey, bytes);
  const uploaded = await uploadMessageMedia(missionId, fileName, encrypted.ciphertext);
  const wrapped = await wrapFileKeyWithMessageKey(msgKey, fileKey);
  return {
    path: uploaded.path,
    name: uploaded.name,
    size: uploaded.size,
    mediaKeyEnc: wrapped.ciphertext,
    mediaIv: wrapped.iv,
  };
}

// ---------------------------------------------------------------------------
// Lecture : URL signée → octets → déchiffrement → fichier temporaire
// ---------------------------------------------------------------------------

export type MediaCacheEntry =
  | { status: 'loading' }
  | { status: 'ready'; uri: string }
  | { status: 'error' };

/** Cache mémoire par message — évite de re-télécharger/déchiffrer à chaque rendu. */
const mediaCache = new Map<string, MediaCacheEntry>();
const pendingFetches = new Map<string, Promise<MediaCacheEntry>>();

export function getCachedMedia(messageId: string): MediaCacheEntry | undefined {
  return mediaCache.get(messageId);
}

/**
 * Retente le déchiffrement d'un média après un échec : invalide l'entrée en
 * cache (sinon l'erreur serait retournée indéfiniment) puis recharge.
 */
export async function retryDecryptedMedia(
  message: Message,
  msgKey: Uint8Array | null,
): Promise<MediaCacheEntry> {
  mediaCache.delete(message.id);
  pendingFetches.delete(message.id);
  return loadDecryptedMedia(message, msgKey);
}

export async function loadDecryptedMedia(
  message: Message,
  msgKey: Uint8Array | null,
): Promise<MediaCacheEntry> {
  const cached = mediaCache.get(message.id);
  if (cached && cached.status !== 'loading') return cached;
  const pending = pendingFetches.get(message.id);
  if (pending) return pending;

  const task = (async (): Promise<MediaCacheEntry> => {
    if (!message.media_url) {
      const e: MediaCacheEntry = { status: 'error' };
      mediaCache.set(message.id, e);
      return e;
    }
    try {
      const signed = await resolveMediaUrl(message.mission_id, message.media_url);
      if (!signed) throw new Error('NO_SIGNED_URL');
      const ciphertext = await fetchMediaBytes(signed);
      if (!ciphertext || ciphertext.length === 0) throw new Error('NO_BYTES');

      if (!msgKey) throw new Error('NO_MESSAGE_KEY');
      const fileKey = unwrapFileKeyWithMessageKey(msgKey, message.media_key_enc ?? '', message.media_iv ?? '');
      if (!fileKey) throw new Error('NO_FILE_KEY');

      const plain = decryptFile(fileKey, ciphertext, message.media_iv ?? '');
      if (!plain) throw new Error('DECRYPT_FAILED');

      const uri = await writeTempFile(extensionFor(message), plain);
      const entry: MediaCacheEntry = { status: 'ready', uri };
      mediaCache.set(message.id, entry);
      return entry;
    } catch {
      const e: MediaCacheEntry = { status: 'error' };
      mediaCache.set(message.id, e);
      return e;
    } finally {
      pendingFetches.delete(message.id);
    }
  })();

  pendingFetches.set(message.id, task);
  const entry: MediaCacheEntry = { status: 'loading' };
  mediaCache.set(message.id, entry);
  return task;
}

export function clearMediaCache(): void {
  mediaCache.clear();
  pendingFetches.clear();
}

// ---------------------------------------------------------------------------
// Utils
// ---------------------------------------------------------------------------

export async function generateFileKey(): Promise<Uint8Array> {
  return randomBytes(KEY_LENGTH);
}
