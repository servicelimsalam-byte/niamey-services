import { useEffect, useState } from 'react';
import type { ConversationSummary } from '@/infrastructure/supabase/types';
import { base64ToBytes } from '../crypto/primitives';
import { ensureIdentityKeyPair } from '../crypto/keychain';
import { decryptText, getOrCreateConversationKey } from '../crypto/conversation';

/**
 * Aperçu du dernier message d'une conversation.
 * - En clair (legacy) : retourné tel quel.
 * - Chiffré (E2EE) : déchiffré localement avec la clé de conversation.
 * - Clé absente : null (l'UI affiche « Message chiffré »).
 */
export function useConversationPreview(c: ConversationSummary): string | null {
  const [preview, setPreview] = useState<string | null>(c.last_message_body);

  useEffect(() => {
    if (c.last_message_body) return; // aperçu déjà en clair (legacy)
    if (!c.last_message_body_ciphertext || !c.last_message_body_iv) return;
    let cancelled = false;
    (async () => {
      try {
        const { privateKey } = await ensureIdentityKeyPair();
        let otherPub: Uint8Array | null = null;
        if (c.other_public_key) {
          try {
            otherPub = base64ToBytes(c.other_public_key);
          } catch {
            otherPub = null;
          }
        }
        const convKey = await getOrCreateConversationKey(c.mission_id, privateKey, otherPub);
        const text = decryptText(convKey, c.last_message_body_ciphertext as string, c.last_message_body_iv as string);
        if (!cancelled) setPreview(text);
      } catch {
        if (!cancelled) setPreview(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [c]);

  return preview;
}
