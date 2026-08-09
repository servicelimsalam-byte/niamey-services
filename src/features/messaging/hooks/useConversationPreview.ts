import { useEffect, useState } from 'react';
import type { ConversationSummary } from '@/infrastructure/supabase/types';
import { base64ToBytes } from '../crypto/primitives';
import { ensureIdentityKeyPair, ensureMissionSessionKey } from '../crypto/keychain';
import { decryptMessageV2, getLegacyConversationKey, resolveMessageKeyV2 } from '../crypto/conversation';
import { decryptText as decryptTextLegacy } from '../crypto/legacy';
import { useProfile } from '@/features/auth/auth.hooks';

/**
 * Aperçu du dernier message d'une conversation.
 * - En clair (legacy) : retourné tel quel.
 * - Chiffré v2 : déchiffré localement (clé de message du dernier message).
 * - Clé absente : null (l'UI affiche « Message chiffré »).
 */
export function useConversationPreview(c: ConversationSummary): string | null {
  const { profile } = useProfile();
  const myId = profile?.id ?? null;
  const [preview, setPreview] = useState<string | null>(c.last_message_body);

  useEffect(() => {
    if (c.last_message_body) return; // aperçu déjà en clair (legacy)
    if (!c.last_message_body_ciphertext || !c.last_message_body_iv) return;
    if (!myId) return;
    let cancelled = false;

    (async () => {
      try {
        const identity = await ensureIdentityKeyPair(myId);
        const session = await ensureMissionSessionKey(myId, c.mission_id);

        const version = c.last_message_crypto_version ?? 1;
        if (version >= 2) {
          const senderIdentityPub =
            c.last_message_sender_id === myId ? identity.publicKey : base64ToBytes(c.other_public_key ?? '');
          const context = {
            missionId: c.mission_id,
            messageId: c.last_message_id ?? '',
            senderId: c.last_message_sender_id ?? '',
            myUserId: myId,
            identity,
            sessionPriv: session.privateKey,
            senderIdentityPub,
            senderEphPub: c.last_message_eph_pub ?? '',
            ciphertextB64: c.last_message_body_ciphertext as string,
            ivB64: c.last_message_body_iv as string,
            senderKeyWrap: c.last_message_sender_key_wrap,
            senderKeyIv: c.last_message_sender_key_iv,
          };
          const msgKey = await resolveMessageKeyV2(context);
          const text = msgKey ? await decryptMessageV2(context) : null;
          if (!cancelled) setPreview(text);
          return;
        }

        // v1 legacy : clé de conversation statique.
        const otherPub = c.other_public_key ? base64ToBytes(c.other_public_key) : null;
        const convKey = getLegacyConversationKey(identity.privateKey, otherPub, c.mission_id);
        const text = convKey
          ? decryptTextLegacy(convKey, c.last_message_body_ciphertext as string, c.last_message_body_iv as string)
          : null;
        if (!cancelled) setPreview(text);
      } catch {
        if (!cancelled) setPreview(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [c, myId]);

  return preview;
}
