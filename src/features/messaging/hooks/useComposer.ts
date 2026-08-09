import { useState } from 'react';
import { Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { getErrorMessage } from '@/shared/lib/errors';
import { prepareMessageKeyV2, prepareMessageV2 } from '../crypto/conversation';
import { buildAad, bytesToBase64, encryptBytes, randomBytes, randomUUID, NONCE_LENGTH } from '../crypto/primitives';
import { encryptAndUploadMedia, generateFileKey } from '../lib/media';
import { useEditMessage, useSendMessage } from '../messaging.hooks';
import type { DecryptedMessage } from './useDecryptedMessages';
import type { ConversationCryptoState } from './useConversationCrypto';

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
 * État de composition + envoi chiffré de bout en bout (protocole v2).
 *
 * Le texte et le média d'un même message partagent la MÊME clé de message
 * (dérivée par message : éphémère par message + session de mission, AAD lié
 * au contexte, id de message généré par le client → idempotence/replay).
 * L'envoi est strictement bloqué tant que la conversation n'est pas sécurisée.
 */
export function useComposer(opts: {
  missionId: string;
  crypto: ConversationCryptoState;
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

  const secure =
    opts.crypto.ready &&
    opts.crypto.identity != null &&
    opts.crypto.sessionPriv != null &&
    opts.crypto.peerSessionPub != null;

  function guardSecure(): boolean {
    if (secure) return true;
    Alert.alert(
      'Sécurisation de la conversation…',
      'La clé cryptographique du destinataire n’est pas encore prête. Réessayez dans un instant.',
    );
    return false;
  }

  function sendContext(messageId: string) {
    return {
      missionId: opts.missionId,
      messageId,
      senderId: opts.crypto.myUserId ?? '',
      identity: opts.crypto.identity as NonNullable<ConversationCryptoState['identity']>,
      sessionPriv: opts.crypto.sessionPriv as Uint8Array,
      peerSessionPub: opts.crypto.peerSessionPub as Uint8Array,
    };
  }

  async function handleEdit(): Promise<void> {
    const text = draft.trim();
    if (!text || !opts.editing) return;
    if (!guardSecure()) return;
    setSending(true);
    try {
      const prepared = await prepareMessageV2({
        ...sendContext(opts.editing.id),
        plaintext: text,
      });
      await edit.mutateAsync({
        messageId: opts.editing.id,
        bodyCiphertext: prepared.payload.ciphertext,
        bodyIv: prepared.payload.iv,
        cryptoVersion: prepared.payload.version,
        senderEphPub: prepared.payload.senderEphPub,
        senderKeyWrap: prepared.payload.senderKeyWrap,
        senderKeyIv: prepared.payload.senderKeyIv,
      });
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
    if (!guardSecure()) return;
    setSending(true);
    try {
      const messageId = randomUUID();
      const replyToId = opts.replyingTo?.id ?? null;
      const ctx = sendContext(messageId);
      const aad = buildAad(2, opts.missionId, messageId, ctx.senderId);

      if (pendingMedia) {
        // Le texte et le média partagent la même clé de message.
        const key = await prepareMessageKeyV2(ctx);
        const fileKey = await generateFileKey();
        const media = await encryptAndUploadMedia(opts.missionId, pendingMedia.uri, pendingMedia.name, fileKey, key.msgKey);
        let bodyCiphertext: string | null = null;
        let bodyIv: string | null = null;
        if (text) {
          const nonce = await randomBytes(NONCE_LENGTH);
          bodyCiphertext = bytesToBase64(encryptBytes(key.msgKey, nonce, new TextEncoder().encode(text), aad));
          bodyIv = bytesToBase64(nonce);
        }
        await send.mutateAsync({
          clientMessageId: messageId,
          cryptoVersion: key.payload.version,
          bodyCiphertext,
          bodyIv,
          senderEphPub: key.payload.senderEphPub,
          senderKeyWrap: key.payload.senderKeyWrap,
          senderKeyIv: key.payload.senderKeyIv,
          replyToId,
          mediaType: pendingMedia.mime?.startsWith('image') ? 'image' : 'file',
          mediaUrl: media.path,
          mediaName: media.name,
          mediaSize: media.size,
          mediaKeyEnc: media.mediaKeyEnc,
          mediaIv: media.mediaIv,
        });
      } else {
        const prepared = await prepareMessageV2({ ...ctx, plaintext: text });
        await send.mutateAsync({
          clientMessageId: messageId,
          cryptoVersion: prepared.payload.version,
          bodyCiphertext: prepared.payload.ciphertext,
          bodyIv: prepared.payload.iv,
          senderEphPub: prepared.payload.senderEphPub,
          senderKeyWrap: prepared.payload.senderKeyWrap,
          senderKeyIv: prepared.payload.senderKeyIv,
          replyToId,
        });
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
    if (!guardSecure()) return;
    setSending(true);
    try {
      const messageId = randomUUID();
      const ctx = sendContext(messageId);
      const key = await prepareMessageKeyV2(ctx);
      const fileKey = await generateFileKey();
      const media = await encryptAndUploadMedia(opts.missionId, uri, 'voice.m4a', fileKey, key.msgKey);
      await send.mutateAsync({
        clientMessageId: messageId,
        cryptoVersion: key.payload.version,
        bodyCiphertext: null,
        bodyIv: null,
        senderEphPub: key.payload.senderEphPub,
        senderKeyWrap: key.payload.senderKeyWrap,
        senderKeyIv: key.payload.senderKeyIv,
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
