import { useState } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { getErrorMessage } from '@/shared/lib/errors';
import { encryptText } from '../crypto/conversation';
import { encryptAndUploadMedia, generateFileKey } from '../lib/media';
import { useEditMessage, useSendMessage } from '../messaging.hooks';
import type { DecryptedMessage } from './useDecryptedMessages';

export interface PendingMedia {
  uri: string;
  name: string;
  mime: string | null;
}

export interface ComposerState {
  draft: string;
  setDraft: (t: string) => void;
  pendingMedia: PendingMedia | null;
  setPendingMedia: (m: PendingMedia | null) => void;
  sending: boolean;
  canSend: boolean;
  handleSend: () => Promise<void>;
  pickImage: () => Promise<void>;
  sendVoice: (uri: string, durationSeconds: number) => Promise<void>;
}

/**
 * État de composition + envoi chiffré de bout en bout.
 * Le texte est chiffré avec la clé de conversation ; les médias sont chiffrés
 * avec une clé de fichier aléatoire enveloppée par la clé de conversation.
 */
export function useComposer(opts: {
  missionId: string;
  convKey: Uint8Array | null;
  editing: DecryptedMessage | null;
  replyingTo: DecryptedMessage | null;
  setEditing: (m: DecryptedMessage | null) => void;
  setReplyingTo: (m: DecryptedMessage | null) => void;
  onSent: () => void;
}): ComposerState {
  const [draft, setDraft] = useState('');
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [sending, setSending] = useState(false);
  const send = useSendMessage(opts.missionId);
  const edit = useEditMessage(opts.missionId);

  const canSend = draft.trim().length > 0 || pendingMedia != null;

  async function handleEdit(): Promise<void> {
    const text = draft.trim();
    if (!text || !opts.editing) return;
    if (!opts.convKey) {
      Alert.alert('Chiffrement indisponible', 'La clé de conversation n’est pas prête. Réessayez dans un instant.');
      return;
    }
    setSending(true);
    try {
      // Le serveur refuse désormais le plaintext : l'édition est chiffrée.
      const enc = await encryptText(opts.convKey, text);
      await edit.mutateAsync({ messageId: opts.editing.id, bodyCiphertext: enc.ciphertext, bodyIv: enc.iv });
      opts.setEditing(null);
      setDraft('');
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function handleSend(): Promise<void> {
    const text = draft.trim();
    if (opts.editing) {
      await handleEdit();
      return;
    }
    if (!text && !pendingMedia) return;
    if (!opts.convKey) {
      Alert.alert('Chiffrement indisponible', 'La clé de conversation n’est pas prête. Réessayez dans un instant.');
      return;
    }
    setSending(true);
    try {
      const replyToId = opts.replyingTo?.id ?? null;
      if (pendingMedia) {
        const fileKey = await generateFileKey();
        const media = await encryptAndUploadMedia(
          opts.missionId,
          pendingMedia.uri,
          pendingMedia.name,
          fileKey,
          opts.convKey,
        );
        const textEnc = text ? await encryptText(opts.convKey, text) : null;
        await send.mutateAsync({
          bodyCiphertext: textEnc?.ciphertext ?? null,
          bodyIv: textEnc?.iv ?? null,
          replyToId,
          mediaType: pendingMedia.mime?.startsWith('image') ? 'image' : 'file',
          mediaUrl: media.path,
          mediaName: media.name,
          mediaSize: media.size,
          mediaKeyEnc: media.mediaKeyEnc,
          mediaIv: media.mediaIv,
        });
      } else {
        const enc = await encryptText(opts.convKey, text);
        await send.mutateAsync({ bodyCiphertext: enc.ciphertext, bodyIv: enc.iv, replyToId });
      }
      setDraft('');
      setPendingMedia(null);
      opts.setReplyingTo(null);
      opts.onSent();
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function pickImage(): Promise<void> {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission refusée', 'Autorisez l’accès à la galerie pour envoyer des photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: false,
    });
    if (result.canceled || result.assets.length === 0) return;
    const asset = result.assets[0];
    if (!asset) return;
    setPendingMedia({ uri: asset.uri, name: asset.fileName ?? 'photo.jpg', mime: asset.mimeType ?? 'image/jpeg' });
  }

  async function sendVoice(uri: string, durationSeconds: number): Promise<void> {
    if (!opts.convKey) {
      Alert.alert('Chiffrement indisponible', 'La clé de conversation n’est pas prête.');
      return;
    }
    setSending(true);
    try {
      const fileKey = await generateFileKey();
      const media = await encryptAndUploadMedia(
        opts.missionId,
        uri,
        'voice.m4a',
        fileKey,
        opts.convKey,
      );
      await send.mutateAsync({
        bodyCiphertext: null,
        bodyIv: null,
        replyToId: opts.replyingTo?.id ?? null,
        mediaType: 'voice',
        mediaUrl: media.path,
        mediaName: media.name,
        mediaSize: media.size,
        voiceDuration: Math.round(durationSeconds * 100) / 100,
        mediaKeyEnc: media.mediaKeyEnc,
        mediaIv: media.mediaIv,
      });
      opts.setReplyingTo(null);
      opts.onSent();
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return { draft, setDraft, pendingMedia, setPendingMedia, sending, canSend, handleSend, pickImage, sendVoice };
}
