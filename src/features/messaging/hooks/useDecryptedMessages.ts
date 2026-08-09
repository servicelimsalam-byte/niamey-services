import { useEffect, useState } from 'react';
import type { Message } from '@/infrastructure/supabase/types';
import { decryptMessageV2, getLegacyConversationKey, resolveMessageKeyV2 } from '../crypto/conversation';
import { decryptText as decryptTextLegacy } from '../crypto/legacy';
import type { ConversationCryptoState } from './useConversationCrypto';

export type DecryptedMessage = Message & {
  /** Texte déchiffré (null si chiffré mais clé absente). */
  decryptedBody: string | null;
  /** True si le message était chiffré et n'a pas pu être déchiffré. */
  decryptError: boolean;
  /** Clé de message (v2) ou de conversation (legacy) — utilisée pour les médias. */
  msgKey: Uint8Array | null;
};

/**
 * Déchiffre (en tâche de fond) les corps de messages chiffrés.
 *
 * - v2 (crypto_version=2) : clé de message dérivée (X3DH-lite) ou relue depuis
 *   l'enveloppe (expéditeur) ; la clé est exposée pour les médias.
 * - v1 (legacy, crypto_version=1) : clé de conversation statique.
 * - Un ciphertext altéré ou une clé absente → decryptError (jamais de texte
 *   corrompu, jamais d'exception).
 */
export function useDecryptedMessages(
  messages: Message[],
  crypto: ConversationCryptoState,
): DecryptedMessage[] {
  const [decrypted, setDecrypted] = useState<DecryptedMessage[]>([]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const out = await Promise.all(
        messages.map(async (m): Promise<DecryptedMessage> => {
          const base = { ...m } as DecryptedMessage;

          if (!m.body_ciphertext || !m.body_iv) {
            // Message sans contenu chiffré (legacy en clair, média seul, supprimé).
            return { ...base, decryptedBody: m.body, decryptError: false, msgKey: null };
          }

          if ((m.crypto_version ?? 1) >= 2 && crypto.ready && crypto.identity && crypto.sessionPriv) {
            // --- v2 ---
            const myUserId = crypto.myUserId ?? '__reader__';
            const senderIdentityPub =
              m.sender_id === myUserId ? crypto.identity.publicKey : crypto.peerIdentityPub;
            const context = {
              missionId: m.mission_id,
              messageId: m.id,
              senderId: m.sender_id,
              myUserId,
              identity: crypto.identity,
              sessionPriv: crypto.sessionPriv,
              senderIdentityPub: senderIdentityPub ?? new Uint8Array(32),
              senderEphPub: m.sender_eph_pub ?? '',
              ciphertextB64: m.body_ciphertext,
              ivB64: m.body_iv,
              senderKeyWrap: m.sender_key_wrap,
              senderKeyIv: m.sender_key_iv,
            };
            const msgKey = await resolveMessageKeyV2(context);
            if (!msgKey) return { ...base, decryptedBody: null, decryptError: true, msgKey: null };
            const text = await decryptMessageV2(context);
            return { ...base, decryptedBody: text, decryptError: text === null, msgKey };
          }

          // --- v1 legacy ---
          if (crypto.identity && crypto.peerIdentityPub) {
            const convKey = getLegacyConversationKey(crypto.identity.privateKey, crypto.peerIdentityPub, m.mission_id);
            if (convKey) {
              const text = decryptTextLegacy(convKey, m.body_ciphertext, m.body_iv);
              return { ...base, decryptedBody: text, decryptError: text === null, msgKey: convKey };
            }
          }
          return { ...base, decryptedBody: null, decryptError: true, msgKey: null };
        }),
      );
      if (!cancelled) setDecrypted(out);
    })();

    return () => {
      cancelled = true;
    };
  }, [messages, crypto]);

  return decrypted;
}
