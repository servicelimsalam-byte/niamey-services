import { useEffect, useState } from 'react';
import { base64ToBytes, bytesToBase64 } from '../crypto/primitives';
import { ensureIdentityKeyPair } from '../crypto/keychain';
import { getOrCreateConversationKey } from '../crypto/conversation';
import { getMissionPubkeys, setPublicKey } from '../messaging.service';

export interface ConversationCryptoState {
  ready: boolean;
  convKey: Uint8Array | null;
  error: string | null;
}

/**
 * Prépare la cryptographie de la conversation :
 * 1. génère/récupère la paire d'identité locale ;
 * 2. publie la clé publique si absente ou modifiée ;
 * 3. dérive (ou récupère) la clé de conversation.
 */
export function useConversationCrypto(
  missionId: string | undefined,
  myId: string | null,
  otherUserId: string | null,
): ConversationCryptoState {
  const [state, setState] = useState<ConversationCryptoState>({
    ready: false,
    convKey: null,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    if (!missionId || !myId) return;

    (async () => {
      try {
        const { privateKey, publicKey } = await ensureIdentityKeyPair();
        if (cancelled) return;

        const keys = await getMissionPubkeys(missionId);
        if (cancelled) return;

        const myStored = keys.find((k) => k.user_id === myId)?.public_key ?? null;
        const myPubB64 = bytesToBase64(publicKey);
        if (!myStored || myStored !== myPubB64) {
          // Auto-réparation : publication de la clé publique de l'appareil.
          await setPublicKey(myPubB64).catch(() => undefined);
        }

        const otherRaw = otherUserId
          ? (keys.find((k) => k.user_id === otherUserId)?.public_key ?? null)
          : null;
        let otherPub: Uint8Array | null = null;
        if (otherRaw) {
          try {
            otherPub = base64ToBytes(otherRaw);
          } catch {
            otherPub = null;
          }
        }

        const convKey = await getOrCreateConversationKey(missionId, privateKey, otherPub);
        if (!cancelled) setState({ ready: true, convKey, error: null });
      } catch (e) {
        if (!cancelled) {
          setState({
            ready: true,
            convKey: null,
            error: e instanceof Error ? e.message : 'CRYPTO_ERROR',
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [missionId, myId, otherUserId]);

  return state;
}
