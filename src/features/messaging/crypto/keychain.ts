/**
 * Trousseau local des clés de chiffrement.
 *
 * Les clés privées vivent exclusivement sur l'appareil (expo-secure-store).
 * Le serveur ne reçoit que la clé publique (profiles.public_key) et des
 * ciphertexts. Référence : docs/security/messaging-encryption.md.
 */
import * as SecureStore from 'expo-secure-store';
import { x25519 } from '@noble/curves/ed25519';
import {
  base64ToBytes,
  bytesToBase64,
  generateKeyPair,
  publicKeyFromPrivate,
  type IdentityKeyPair,
} from './primitives';

const IDENTITY_KEY = 'niamey.e2ee.identity.priv';
const CONV_PREFIX = 'niamey.e2ee.conv.';

/**
 * Récupère (ou crée) la paire d'identité X25519 de l'appareil.
 * Idempotente. Appelée paresseusement au premier écran de messagerie.
 */
export async function ensureIdentityKeyPair(): Promise<IdentityKeyPair> {
  const stored = await SecureStore.getItemAsync(IDENTITY_KEY);
  if (stored) {
    const privateKey = base64ToBytes(stored);
    return { privateKey, publicKey: publicKeyFromPrivate(privateKey) };
  }
  const pair = generateKeyPair();
  await SecureStore.setItemAsync(IDENTITY_KEY, bytesToBase64(pair.privateKey));
  return pair;
}

export async function clearIdentityKeys(): Promise<void> {
  await SecureStore.deleteItemAsync(IDENTITY_KEY);
}

// ---------------------------------------------------------------------------
// Clés de conversation locales (mode « clé absente chez l'autre »)
// ---------------------------------------------------------------------------

export async function getLocalConversationKey(missionId: string): Promise<Uint8Array | null> {
  const raw = await SecureStore.getItemAsync(CONV_PREFIX + missionId);
  return raw ? base64ToBytes(raw) : null;
}

export async function storeLocalConversationKey(missionId: string, key: Uint8Array): Promise<void> {
  await SecureStore.setItemAsync(CONV_PREFIX + missionId, bytesToBase64(key));
}

export async function deleteLocalConversationKey(missionId: string): Promise<void> {
  await SecureStore.deleteItemAsync(CONV_PREFIX + missionId);
}

// Re-export pratique pour le test / introspection.
export { x25519 };
