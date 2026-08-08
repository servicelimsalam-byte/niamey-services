import { useMemo } from 'react';
import type { Message } from '@/infrastructure/supabase/types';
import { decryptText } from '../crypto/conversation';

export type DecryptedMessage = Message & {
  /** Texte déchiffré (null si chiffré mais clé absente). */
  decryptedBody: string | null;
  /** True si le message était chiffré et n'a pas pu être déchiffré. */
  decryptError: boolean;
};

/**
 * Déchiffre (en mémoire, synchrone) les corps de messages chiffrés.
 * Un message dont le ciphertext est altéré ou dont la clé est absente est
 * marqué decryptError : l'UI affiche un état explicite, jamais de texte
 * corrompu.
 */
export function useDecryptedMessages(
  messages: Message[],
  convKey: Uint8Array | null,
): DecryptedMessage[] {
  return useMemo(() => {
    return messages.map((m): DecryptedMessage => {
      if (m.body_ciphertext && m.body_iv) {
        if (!convKey) return { ...m, decryptedBody: null, decryptError: true };
        const text = decryptText(convKey, m.body_ciphertext, m.body_iv);
        return { ...m, decryptedBody: text, decryptError: text === null };
      }
      return { ...m, decryptedBody: m.body, decryptError: false };
    });
  }, [messages, convKey]);
}
