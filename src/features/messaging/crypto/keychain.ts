/**
 * Trousseau local des clés de chiffrement.
 *
 * Les clés privées vivent exclusivement sur l'appareil (expo-secure-store) :
 * identité X25519 du compte, clé de stockage aléatoire (enveloppe de relecture
 * des messages envoyés), clés de session éphémères par mission. Le serveur ne
 * reçoit que des clés publiques et des ciphertexts.
 *
 * Référence : docs/security/messaging-encryption.md
 */
import * as SecureStore from 'expo-secure-store';
import { x25519 } from '@noble/curves/ed25519';
import {
  base64ToBytes,
  bytesToBase64,
  generateKeyPair,
  publicKeyFromPrivate,
  randomBytes,
  type IdentityKeyPair,
} from './primitives';

const IDENTITY_PREFIX = 'niamey.e2ee.identity.';
const STORAGE_KEY = 'niamey.e2ee.storage';
const SESSION_PREFIX = 'niamey.e2ee.session.';
const FP_PREFIX = 'niamey.e2ee.fingerprint.';

/**
 * Récupère (ou crée) la paire d'identité X25519 du compte sur cet appareil.
 * Idempotente. La clé est liée au compte (userId) : deux comptes partageant le
 * même appareil n'ont pas la même identité cryptographique.
 */
export async function ensureIdentityKeyPair(userId: string): Promise<IdentityKeyPair> {
  const key = IDENTITY_PREFIX + userId;
  const stored = await SecureStore.getItemAsync(key);
  if (stored) {
    const privateKey = base64ToBytes(stored);
    return { privateKey, publicKey: publicKeyFromPrivate(privateKey) };
  }
  const pair = generateKeyPair();
  await SecureStore.setItemAsync(key, bytesToBase64(pair.privateKey));
  return pair;
}

/** Supprime l'identité cryptographique d'un compte (déconnexion / perte). */
export async function clearIdentityKey(userId: string): Promise<void> {
  await SecureStore.deleteItemAsync(IDENTITY_PREFIX + userId);
}

/**
 * Clé de stockage locale : aléatoire, par appareil. Elle sert à envelopper les
 * clés de message des messages ENVOYÉS (relecture par l'expéditeur) sans que
 * le serveur ni les clés d'identité ne puissent les ouvrir.
 */
export async function ensureStorageKey(): Promise<Uint8Array> {
  const stored = await SecureStore.getItemAsync(STORAGE_KEY);
  if (stored) {
    try {
      const bytes = base64ToBytes(stored);
      if (bytes.length === 32) return bytes;
    } catch {
      // corrompue → on régénère
    }
  }
  const fresh = await randomBytes(32);
  await SecureStore.setItemAsync(STORAGE_KEY, bytesToBase64(fresh));
  return fresh;
}

// ---------------------------------------------------------------------------
// Clés de session éphémères par mission (protocole v2 — forward secrecy)
// ---------------------------------------------------------------------------

/**
 * Récupère (ou crée) la paire de session éphémère de la mission. La clé
 * privée ne quitte jamais l'appareil ; seule la clé publique est publiée
 * (`set_mission_session_key`). Supprimée à la fin de la mission (rotations).
 */
export async function ensureMissionSessionKey(
  userId: string,
  missionId: string,
): Promise<IdentityKeyPair> {
  const key = SESSION_PREFIX + `${userId}.${missionId}`;
  const stored = await SecureStore.getItemAsync(key);
  if (stored) {
    const privateKey = base64ToBytes(stored);
    return { privateKey, publicKey: publicKeyFromPrivate(privateKey) };
  }
  const pair = generateKeyPair();
  await SecureStore.setItemAsync(key, bytesToBase64(pair.privateKey));
  return pair;
}

/** Révoque la session éphémère d'une mission (mission terminée / rotation). */
export async function deleteMissionSessionKey(userId: string, missionId: string): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_PREFIX + `${userId}.${missionId}`);
}

// ---------------------------------------------------------------------------
// Fingerprints mémorisés (détection de changement de clé)
// ---------------------------------------------------------------------------

/**
 * Fingerprint mémorisé pour un correspondant. Si le fingerprint observé
 * diffère de celui-ci, la clé publique a changé (nouvel appareil, réinstallation)
 * : l'UI doit le signaler et demander une confirmation avant de poursuivre.
 */
export async function getPeerFingerprint(userId: string, peerUserId: string): Promise<string | null> {
  return SecureStore.getItemAsync(FP_PREFIX + `${userId}.${peerUserId}`);
}

export async function setPeerFingerprint(userId: string, peerUserId: string, fingerprint: string): Promise<void> {
  await SecureStore.setItemAsync(FP_PREFIX + `${userId}.${peerUserId}`, fingerprint);
}

// Re-export pratique pour le test / introspection.
export { x25519 };
