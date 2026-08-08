import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { StatusPill } from '@/shared/ui/StatusPill';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { MessageBubble } from '@/shared/ui/MessageBubble';
import { useMission } from '@/features/missions/mission.hooks';
import {
  useDeleteMessage,
  useEditMessage,
  useMarkConversationRead,
  useMessages,
  useSearchMessages,
  useSendMessage,
} from '@/features/messaging/messaging.hooks';
import { uploadMessageMedia } from '@/features/messaging/messaging.service';
import { useProfile } from '@/features/auth/auth.hooks';
import { useFeatureFlag } from '@/features/config/config.store';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { formatXof } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import type { Message } from '@/infrastructure/supabase/types';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const EDIT_WINDOW_MS = 15 * 60 * 1000;

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const missionId = String(id);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();

  const voiceEnabled = useFeatureFlag('voice_messages');
  const mediaEnabled = useFeatureFlag('media_upload');

  const missionQuery = useMission(missionId);
  const { data: mission } = missionQuery;
  const messages = useMessages(missionId);
  const searchQuery = useSearchMessages(missionId);
  const send = useSendMessage(missionId);
  const edit = useEditMessage(missionId);
  const remove = useDeleteMessage(missionId);
  const markRead = useMarkConversationRead(missionId);

  // --- État local ---
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [searching, setSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<{ uri: string; name: string; mime: string | null } | null>(null);

  const listRef = useRef<FlatList<Message>>(null);
  const indexMap = useRef<Map<string, number>>(new Map());
  const isNearBottom = useRef(true);
  const firstLoadDone = useRef(false);
  const prevTopId = useRef<string | null>(null);

  // Ordre d'affichage : FlatList inversée => data du plus récent au plus ancien
  const displayData = useMemo(() => [...messages.allMessages].reverse(), [messages.allMessages]);

  useEffect(() => {
    indexMap.current.clear();
    displayData.forEach((m, i) => indexMap.current.set(m.id, i));
  }, [displayData]);

  const selectionMode = selected.size > 0;

  // --- Scroll : rester en bas si l'utilisateur y était déjà ---
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
      isNearBottom.current = distanceFromBottom < 80;
      if (isNearBottom.current && showNewMessage) setShowNewMessage(false);
    },
    [showNewMessage],
  );

  const scrollToBottom = useCallback(
    (animated = true) => {
      if (displayData.length === 0) return;
      listRef.current?.scrollToIndex({ index: 0, animated });
    },
    [displayData.length],
  );

  const scrollToMessage = useCallback(
    (messageId: string) => {
      const index = indexMap.current.get(messageId);
      if (index === undefined) {
        Alert.alert('Message introuvable', 'Le message cité n’est pas chargé.');
        return;
      }
      listRef.current?.scrollToIndex({ index, animated: true });
      setHighlightId(messageId);
      setTimeout(() => setHighlightId(null), 2400);
    },
    [],
  );

  // Chargement initial + badge « Nouveau message » : détectés dans
  // onContentSizeChange (événement natif de la FlatList), pas dans un effet —
  // évite le setState-en-effet ET détecte fiablement l'arrivée de messages.
  // En FlatList inversée, un vrai nouveau message change le top (index 0) ;
  // la pagination ajoute des messages ANCIENS en fin de data (top inchangé).
  const onContentSizeChange = useCallback(() => {
    const topId = displayData[0]?.id ?? null;
    if (!firstLoadDone.current && displayData.length > 0) {
      firstLoadDone.current = true;
      prevTopId.current = topId;
      requestAnimationFrame(() => scrollToBottom(false));
      markRead();
      return;
    }
    if (firstLoadDone.current && topId !== prevTopId.current) {
      prevTopId.current = topId;
      if (isNearBottom.current && !selectionMode) {
        requestAnimationFrame(() => scrollToBottom(false));
        markRead();
      } else if (!selectionMode) {
        setShowNewMessage(true);
      }
    }
  }, [displayData, markRead, scrollToBottom, selectionMode]);

  // Pagination : préserver la position (FlatList inversée => les anciens arrivent en fin de data)
  const onEndReached = useCallback(() => {
    if (messages.hasNextPage && !messages.isFetchingNextPage) {
      messages.fetchNextPage();
    }
  }, [messages]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: Message }[] }) => {
    const first = viewableItems[0];
    if (first && first.item) {
      setShowNewMessage(false);
    }
  });

  // --- Envoi ---
  function submitDraft() {
    const text = draft.trim();
    if (editing) {
      if (!text) return;
      edit.mutate(
        { messageId: editing.id, body: text },
        {
          onSuccess: () => {
            setEditing(null);
            setDraft('');
          },
          onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
        },
      );
      return;
    }
    if (!text && !pendingMedia) return;
    const media = pendingMedia;
    if (media) {
      setPendingMedia(null);
      send.mutate(
        {
          body: text || null,
          replyToId: replyingTo?.id ?? null,
          mediaType: media.mime?.startsWith('image') ? 'image' : 'file',
          mediaUrl: media.uri,
          mediaName: media.name,
        },
        {
          onSuccess: () => {
            setDraft('');
            setReplyingTo(null);
            scrollToBottom();
          },
          onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
        },
      );
      return;
    }
    send.mutate(
      { body: text, replyToId: replyingTo?.id ?? null },
      {
        onSuccess: () => {
          setDraft('');
          setReplyingTo(null);
          scrollToBottom();
        },
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  // --- Médias ---
  async function pickMedia() {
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

  async function uploadPendingMedia(): Promise<{ url: string; name: string } | null> {
    if (!pendingMedia) return null;
    try {
      const uploaded = await uploadMessageMedia(missionId, pendingMedia.uri, pendingMedia.name);
      return { url: uploaded.url, name: uploaded.name };
    } catch (e) {
      Alert.alert('Échec de l’envoi', getErrorMessage(e));
      return null;
    }
  }

  async function sendWithMedia() {
    if (!pendingMedia) {
      submitDraft();
      return;
    }
    const uploaded = await uploadPendingMedia();
    if (!uploaded) return;
    const text = draft.trim();
    setPendingMedia(null);
    send.mutate(
      {
        body: text || null,
        replyToId: replyingTo?.id ?? null,
        mediaType: 'image',
        mediaUrl: uploaded.url,
        mediaName: uploaded.name,
      },
      {
        onSuccess: () => {
          setDraft('');
          setReplyingTo(null);
          scrollToBottom();
        },
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  // --- Actions par message ---
  function onLongPressMessage(m: Message) {
    if (selectionMode) {
      toggleSelect(m.id);
      return;
    }
    const mine = m.sender_id === profile?.id;
    const canEdit = mine && m.deleted_at == null && !m.deleted_for_all && Date.now() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS;
    const options: { label: string; style?: 'default' | 'destructive' | 'cancel'; onPress: () => void }[] = [];
    options.push({
      label: 'Répondre',
      onPress: () => {
        setReplyingTo(m);
        setEditing(null);
      },
    });
    options.push({
      label: 'Copier',
      onPress: () => {
        Clipboard.setStringAsync(m.body ?? '').catch(() => undefined);
      },
    });
    if (canEdit) {
      options.push({
        label: 'Modifier',
        onPress: () => {
          setEditing(m);
          setReplyingTo(null);
          setDraft(m.body ?? '');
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
  }

  function toggleSelect(messageId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(messageId)) next.delete(messageId);
      else next.add(messageId);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
  }

  function deleteSelected() {
    const ids = [...selected];
    const allMine = ids.every((id) => {
      const m = messages.allMessages.find((x) => x.id === id);
      return m && m.sender_id === profile?.id;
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
            ids.forEach((mid) => remove.mutate({ messageId: mid, mode: allMine ? 'all' : 'me' }));
            clearSelection();
          },
        },
      ],
    );
  }

  // --- Recherche ---
  async function runSearch() {
    const q = searchText.trim();
    if (!q) return;
    // On lit le retour de search() et non searchQuery.results : la fermeture
    // du render courant serait périmée après l'await.
    const found = await searchQuery.search(q);
    const first = found[0];
    if (first) {
      scrollToMessage(first.id);
    } else {
      Alert.alert('Aucun résultat', 'Aucun message ne correspond à cette recherche.');
    }
    setSearching(false);
    setSearchText('');
  }

  // --- Header sticky mission ---
  const request = mission?.service_requests;
  const otherName =
    profile?.role === 'provider' ? profile?.full_name ?? 'Client' : mission?.provider_profiles?.profiles?.full_name ?? 'Prestataire';

  if (missionQuery.isLoading && !mission) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title="Conversation" />
        <LoadingView />
      </View>
    );
  }
  if (missionQuery.isError && !mission) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title="Conversation" />
        <ErrorView error={missionQuery.error} onRetry={missionQuery.refetch} />
      </View>
    );
  }

  const canMessage = mission && mission.status !== 'cancelled';

  return (
    <View style={[styles.flex, { backgroundColor: colors.canvas }]}>
      <ScreenHeader
        title={searching ? 'Recherche' : (request?.services?.name ?? 'Conversation')}
        subtitle={searching ? undefined : otherName}
        right={
          searching ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Valider la recherche"
              onPress={runSearch}
              hitSlop={8}
              style={styles.headerAction}
            >
              <Icon name="Search" size={20} color={colors.primary} />
            </Pressable>
          ) : (
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Rechercher dans la conversation"
                onPress={() => setSearching(true)}
                hitSlop={8}
                style={styles.headerAction}
              >
                <Icon name="Search" size={20} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ouvrir la mission"
                onPress={() => router.push({ pathname: '/mission/[id]', params: { id: missionId } })}
                hitSlop={8}
                style={styles.headerAction}
              >
                <Icon name="ClipboardList" size={20} color={colors.text} />
              </Pressable>
            </View>
          )
        }
      />

      {searching ? (
        <View style={styles.searchBarWrap}>
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Rechercher un message…"
            placeholderTextColor={colors.muted}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={runSearch}
            style={styles.searchInput}
            accessibilityLabel="Recherche dans la conversation"
          />
        </View>
      ) : null}

      {/* Panneau sticky : mission en cours */}
      {mission && mission.status !== 'cancelled' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voir le détail de la mission"
          onPress={() => router.push({ pathname: '/mission/[id]', params: { id: missionId } })}
          style={styles.stickyCard}
        >
          <View style={styles.stickyTop}>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="small" weight="800" numberOfLines={1} style={{ color: colors.surface }}>
                {request?.services?.name ?? 'Mission'}
              </AppText>
              <AppText variant="caption" numberOfLines={1} style={{ color: alpha(colors.surface, 0.75) }}>
                {request?.pickup_address} → {request?.dropoff_address ?? '—'}
              </AppText>
            </View>
            <StatusPill
              label={REQUEST_STATUS_LABELS[mission.status]}
              tone={REQUEST_STATUS_TONES[mission.status]}
            />
          </View>
          <View style={styles.stickyMeta}>
            <Icon name="CalendarClock" size={13} color={alpha(colors.surface, 0.8)} />
            <AppText variant="caption" style={{ color: alpha(colors.surface, 0.8), flex: 1 }} numberOfLines={1}>
              {request?.quoted_amount ? formatXof(request.quoted_amount) : 'Prix convenu'} · {mission.status === 'in_progress' ? 'En cours' : 'En attente'}
            </AppText>
            <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
              Voir la mission
            </AppText>
          </View>
        </Pressable>
      ) : null}

      {canMessage ? (
        <>
          <FlatList
            ref={listRef}
            inverted
            data={displayData}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => {
              const mine = item.sender_id === profile?.id;
              return (
                <MessageBubble
                  message={item}
                  mine={mine}
                  selected={selected.has(item.id)}
                  highlight={highlightId === item.id}
                  replyingTo={replyingTo?.id === item.id}
                  onPress={() => (selectionMode ? toggleSelect(item.id) : undefined)}
                  onLongPress={() => onLongPressMessage(item)}
                  onReplyPress={() => scrollToMessage(item.reply_to_id ?? '')}
                  onMediaPress={() => router.push({ pathname: '/media/[id]', params: { id: missionId } })}
                />
              );
            }}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            onEndReached={onEndReached}
            onEndReachedThreshold={0.4}
            onViewableItemsChanged={onViewableItemsChanged.current}
            viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
            ListFooterComponent={
              messages.isFetchingNextPage ? (
                <View style={styles.pagingWrap}>
                  <Icon name="Loader" size={18} color={colors.muted} />
                </View>
              ) : (
                <View style={{ height: 8 }} />
              )
            }
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            accessibilityLabel="Historique de la conversation"
          />

          {showNewMessage ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Aller au dernier message"
              onPress={() => {
                setShowNewMessage(false);
                scrollToBottom(true);
              }}
              style={styles.newMsgBadge}
            >
              <Icon name="ArrowDown" size={14} color={colors.surface} />
              <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
                Nouveau message
              </AppText>
            </Pressable>
          ) : null}
        </>
      ) : (
        <View style={styles.endedWrap}>
          <Icon name="CircleSlash" size={28} color={colors.muted} />
          <AppText muted style={{ textAlign: 'center' }}>
            Conversation archivée (mission terminée). L’historique reste consultable.
          </AppText>
        </View>
      )}

      {/* Barre de sélection */}
      {selectionMode ? (
        <View style={[styles.selectionBar, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <AppText variant="body" weight="700">
            {selected.size} sélectionné{selected.size > 1 ? 's' : ''}
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Supprimer la sélection"
              onPress={deleteSelected}
              style={styles.selectionBtn}
            >
              <Icon name="Trash2" size={18} color={colors.danger} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Annuler la sélection"
              onPress={clearSelection}
              style={styles.selectionBtn}
            >
              <Icon name="X" size={18} color={colors.text} />
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Composer */}
      {canMessage && !selectionMode ? (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
          {replyingTo && !editing ? (
            <View style={styles.attachBar}>
              <View style={styles.attachBarText}>
                <AppText variant="caption" weight="700">
                  Réponse à
                </AppText>
                <AppText variant="caption" muted numberOfLines={1}>
                  {replyingTo.media_type ? '[Média]' : replyingTo.body}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Annuler la réponse" onPress={() => setReplyingTo(null)} hitSlop={8}>
                <Icon name="X" size={16} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}
          {editing ? (
            <View style={styles.attachBar}>
              <View style={styles.attachBarText}>
                <AppText variant="caption" weight="700" style={{ color: colors.info }}>
                  Modification (15 min)
                </AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Annuler la modification" onPress={() => { setEditing(null); setDraft(''); }} hitSlop={8}>
                <Icon name="X" size={16} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}
          {pendingMedia ? (
            <View style={styles.attachBar}>
              <View style={styles.attachBarText}>
                <AppText variant="caption" weight="700">
                  Photo prête
                </AppText>
                <AppText variant="caption" muted numberOfLines={1}>
                  {pendingMedia.name}
                </AppText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={() => setPendingMedia(null)} hitSlop={8}>
                <Icon name="X" size={16} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}
          <Composer
            draft={draft}
            onChange={setDraft}
            onSend={sendWithMedia}
            onPickMedia={mediaEnabled ? pickMedia : undefined}
            voiceEnabled={voiceEnabled}
            missionId={missionId}
            pendingMedia={pendingMedia}
            disabled={send.isPending}
            onVoiceSent={() => {
              scrollToBottom();
              markRead();
            }}
          />
        </KeyboardAvoidingView>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Composer : texte + micro + média + envoi
// ---------------------------------------------------------------------------

function Composer({
  draft,
  onChange,
  onSend,
  onPickMedia,
  voiceEnabled,
  missionId,
  pendingMedia,
  disabled,
  onVoiceSent,
}: {
  draft: string;
  onChange: (t: string) => void;
  onSend: () => void;
  onPickMedia?: () => void;
  voiceEnabled: boolean;
  missionId: string;
  pendingMedia: { uri: string } | null;
  disabled: boolean;
  onVoiceSent: () => void;
}) {
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [recordStart, setRecordStart] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [sendingVoice, setSendingVoice] = useState(false);
  const send = useSendMessage(missionId);

  const startRecording = async () => {
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission refusée', 'Autorisez le microphone pour envoyer des messages vocaux.');
        return;
      }
      await recorder.prepareToRecordAsync();
      await recorder.record();
      setRecording(true);
      setRecordStart(Date.now());
      setElapsed(0);
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    }
  };

  // Chronomètre d'enregistrement
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - recordStart) / 1000)), 500);
    return () => clearInterval(t);
  }, [recording, recordStart]);

  const stopRecording = async () => {
    if (!recording) return;
    try {
      await recorder.stop();
      const uri = recorder.uri;
      const duration = (Date.now() - recordStart) / 1000;
      setRecording(false);
      if (!uri) return;
      setSendingVoice(true);
      const uploaded = await uploadMessageMedia(missionId, uri, 'voice.m4a');
      setSendingVoice(false);
      if (!uploaded) {
        setSendingVoice(false);
        return;
      }
      await send.mutateAsync({
        body: null,
        mediaType: 'voice',
        mediaUrl: uploaded.url,
        mediaName: uploaded.name,
        voiceDuration: Math.round(duration * 100) / 100,
      });
      setSendingVoice(false);
      onVoiceSent();
    } catch (e) {
      setRecording(false);
      setSendingVoice(false);
      Alert.alert('Erreur', getErrorMessage(e));
    }
  };

  const canSend = draft.trim().length > 0 || pendingMedia != null;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');

  return (
    <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {recording ? (
        <View style={styles.recordingBar}>
          <View style={styles.recDot} />
          <AppText variant="label" weight="700" style={{ color: colors.danger }}>
            {mm}:{ss}
          </AppText>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Envoyer le message vocal"
            onPress={stopRecording}
            style={styles.recSend}
          >
            <Icon name="Send" size={18} color={colors.surface} />
          </Pressable>
        </View>
      ) : (
        <>
          {onPickMedia ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajouter une photo"
              onPress={onPickMedia}
              style={styles.iconBtn}
            >
              <Icon name="ImagePlus" size={22} color={colors.primary} />
            </Pressable>
          ) : null}
          <TextInput
            value={draft}
            onChangeText={onChange}
            placeholder="Écrire un message…"
            placeholderTextColor={colors.muted}
            multiline
            style={styles.composerInput}
            accessibilityLabel="Message"
          />
          {canSend ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Envoyer"
              onPress={onSend}
              disabled={disabled || sendingVoice}
              style={({ pressed }) => [styles.sendBtn, (disabled || sendingVoice) && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
            >
              {sendingVoice ? <Icon name="Loader" size={20} color={colors.surface} /> : <Icon name="Send" size={20} color={colors.surface} />}
            </Pressable>
          ) : voiceEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enregistrer un message vocal"
              onPress={startRecording}
              style={({ pressed }) => [styles.sendBtn, styles.micBtn, pressed && { opacity: 0.8 }]}
            >
              <Icon name="Mic" size={20} color={colors.surface} />
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerActions: { flexDirection: 'row', gap: spacing.xs },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarWrap: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  searchInput: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
  },
  stickyCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  stickyTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stickyMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: alpha(colors.surface, 0.15) },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  pagingWrap: { paddingVertical: spacing.md, alignItems: 'center' },
  newMsgBadge: {
    position: 'absolute',
    bottom: 90,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  selectionBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xxxl },
  attachBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  attachBarText: { flex: 1, gap: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.canvas,
    color: colors.text,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  micBtn: { backgroundColor: colors.danger },
  recordingBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recSend: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
