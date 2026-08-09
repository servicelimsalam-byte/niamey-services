import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { Message } from '@/infrastructure/supabase/types';
import { useDeleteMessage, useDeleteMessages } from '../messaging.hooks';
import type { DecryptedMessage } from './useDecryptedMessages';

export const EDIT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Fenêtre d'édition : 15 minutes après l'envoi (double protection serveur).
 * Les messages avec média ne sont pas modifiables : la clé de fichier est
 * enveloppée avec la clé de message — la faire tourner casserait le
 * déchiffrement du média côté destinataire (le serveur refuse aussi).
 */
export function canEditMessage(m: Message, myId: string | null): boolean {
  return (
    m.sender_id === myId &&
    m.media_type == null &&
    !m.deleted_for_all &&
    m.deleted_at == null &&
    Date.now() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS
  );
}

export interface MessageActions {
  replyingTo: DecryptedMessage | null;
  setReplyingTo: (m: DecryptedMessage | null) => void;
  editing: DecryptedMessage | null;
  setEditing: (m: DecryptedMessage | null) => void;
  selected: Set<string>;
  selectionMode: boolean;
  toggleSelect: (id: string) => void;
  clearSelection: () => void;
  onLongPressMessage: (m: DecryptedMessage) => void;
  deleteSelected: () => void;
}

export function useMessageActions(
  missionId: string,
  myId: string | null,
  decryptedMessages: DecryptedMessage[],
): MessageActions {
  const [replyingTo, setReplyingTo] = useState<DecryptedMessage | null>(null);
  const [editing, setEditing] = useState<DecryptedMessage | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const remove = useDeleteMessage(missionId);
  const removeBatch = useDeleteMessages(missionId);

  const selectionMode = selected.size > 0;

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

  const onLongPressMessage = useCallback(
    (m: DecryptedMessage) => {
      if (selectionMode) {
        toggleSelect(m.id);
        return;
      }
      const mine = m.sender_id === myId;
      const bodyForClipboard = m.decryptedBody ?? m.body ?? '';
      const options: { label: string; style?: 'default' | 'destructive' | 'cancel'; onPress: () => void }[] = [
        {
          label: 'Répondre',
          onPress: () => {
            setReplyingTo(m);
            setEditing(null);
          },
        },
        {
          label: 'Copier',
          onPress: () => {
            Clipboard.setStringAsync(bodyForClipboard).catch(() => undefined);
          },
        },
      ];
      if (canEditMessage(m, myId)) {
        options.push({
          label: 'Modifier',
          onPress: () => {
            setEditing(m);
            setReplyingTo(null);
          },
        });
      }
      if (mine && !m.deleted_for_all) {
        options.push({
          label: 'Supprimer pour tout le monde',
          style: 'destructive',
          onPress: () =>
            Alert.alert('Supprimer pour tout le monde', 'Cette action est définitive.', [
              { text: 'Annuler', style: 'cancel' },
              {
                text: 'Supprimer',
                style: 'destructive',
                onPress: () => remove.mutate({ messageId: m.id, mode: 'all' }),
              },
            ]),
        });
      }
      options.push({
        label: 'Supprimer pour moi',
        style: 'destructive',
        onPress: () => remove.mutate({ messageId: m.id, mode: 'me' }),
      });
      options.push({
        label: 'Sélectionner',
        onPress: () => setSelected(new Set([m.id])),
      });
      options.push({ label: 'Annuler', style: 'cancel', onPress: () => undefined });

      Alert.alert('Message', undefined, options);
    },
    [selectionMode, toggleSelect, myId, remove, setReplyingTo, setEditing],
  );

  const deleteSelected = useCallback(() => {
    const ids = [...selected];
    if (ids.length === 0) return;
    const allMine = ids.every((id) => {
      const m = decryptedMessages.find((x) => x.id === id);
      return m && m.sender_id === myId;
    });
    Alert.alert(
      'Supprimer la sélection',
      `${ids.length} message${ids.length > 1 ? 's' : ''} sélectionné${ids.length > 1 ? 's' : ''}.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: allMine ? 'Pour tout le monde' : 'Pour moi',
          style: 'destructive',
          onPress: () => {
            removeBatch.mutate({ messageIds: ids, mode: allMine ? 'all' : 'me' });
            clearSelection();
          },
        },
      ],
    );
  }, [selected, decryptedMessages, myId, removeBatch, clearSelection]);

  return {
    replyingTo,
    setReplyingTo,
    editing,
    setEditing,
    selected,
    selectionMode,
    toggleSelect,
    clearSelection,
    onLongPressMessage,
    deleteSelected,
  };
}
