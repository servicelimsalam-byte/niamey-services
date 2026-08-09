import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useMission } from '@/features/missions/mission.hooks';
import { useMessages, useMarkConversationRead } from '@/features/messaging/messaging.hooks';
import { useConversationCrypto } from '@/features/messaging/hooks/useConversationCrypto';
import { useDecryptedMessages, type DecryptedMessage } from '@/features/messaging/hooks/useDecryptedMessages';
import { useConversationScroll } from '@/features/messaging/hooks/useConversationScroll';
import { useMessageActions } from '@/features/messaging/hooks/useMessageActions';
import { useComposer } from '@/features/messaging/hooks/useComposer';
import { StickyMissionCard } from '@/features/messaging/components/StickyMissionCard';
import { MessageList } from '@/features/messaging/components/MessageList';
import { Composer } from '@/features/messaging/components/Composer';
import { SelectionBar } from '@/features/messaging/components/SelectionBar';
import { SecurityBanner } from '@/features/messaging/components/SecurityBanner';
import { useProfile } from '@/features/auth/auth.hooks';
import { useFeatureFlag } from '@/features/config/config.store';
import { colors, spacing } from '@/shared/theme/tokens';

/**
 * Écran de conversation — orchestrateur léger.
 *
 * La logique est déléguée :
 *  - hooks : crypto (E2EE), scroll, actions, composer, déchiffrement ;
 *  - composants : StickyMissionCard, MessageList, Composer, SelectionBar ;
 *  - service : RPC + Storage (URLs signées, médias chiffrés).
 */
export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const missionId = String(id);
  const router = useRouter();
  const { profile } = useProfile();
  const myId = profile?.id ?? null;

  const voiceEnabled = useFeatureFlag('voice_messages');
  const mediaEnabled = useFeatureFlag('media_upload');

  const missionQuery = useMission(missionId);
  const mission = missionQuery.data ?? null;
  const messages = useMessages(missionId);
  const markRead = useMarkConversationRead(missionId);

  // E2EE : clé d'identité + clé publique + clé de conversation.
  const otherUserId = useMemo(() => {
    if (!mission || !myId) return null;
    return mission.provider_id === myId
      ? (mission.service_requests?.customer_id ?? null)
      : mission.provider_id;
  }, [mission, myId]);
  const crypto = useConversationCrypto(missionId, myId, otherUserId);
  const decryptedMessages = useDecryptedMessages(messages.allMessages, crypto);

  // Sélection multiple + actions par message.
  const actions = useMessageActions(missionId, myId, decryptedMessages);

  // Scroll : position initiale, pagination, reply auto-chargé, nouveau message.
  const listRef = useRef<FlatList<DecryptedMessage> | null>(null);
  const scroll = useConversationScroll<DecryptedMessage>(
    missionId,
    decryptedMessages,
    listRef,
    markRead,
    actions.selectionMode,
  );

  // Composition : envoi chiffré (texte / média / vocal) + édition.
  const composer = useComposer({
    missionId,
    crypto,
    editing: actions.editing,
    replyingTo: actions.replyingTo,
    setEditing: actions.setEditing,
    setReplyingTo: actions.setReplyingTo,
    onSent: () => {
      scroll.scrollToBottom();
      markRead();
    },
  });

  // Pré-remplissage du brouillon lors de l'édition.
  useEffect(() => {
    if (actions.editing) {
      composer.setDraft(actions.editing.decryptedBody ?? actions.editing.body ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ne doit dépendre que du message édité
  }, [actions.editing]);

  // --- Recherche locale (contenus chiffrés : aucun moteur serveur possible) ---
  const [searching, setSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchCount, setSearchCount] = useState(0);

  const runSearch = useCallback(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return;
    setSearchCount(0);
    const found = decryptedMessages.filter((m) => {
      const text = (m.decryptedBody ?? '').toLowerCase();
      const name = (m.media_name ?? '').toLowerCase();
      return text.includes(q) || name.includes(q);
    });
    setSearchCount(found.length);
    const first = found[0];
    if (first) {
      void scroll.scrollToMessage(first.id);
    } else {
      Alert.alert('Aucun résultat', 'Aucun message ne correspond à cette recherche.');
    }
  }, [searchText, decryptedMessages, scroll]);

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

  const request = mission?.service_requests;
  const otherName =
    profile?.role === 'provider'
      ? (profile.full_name ?? 'Client')
      : (mission?.provider_profiles?.profiles?.full_name ?? 'Prestataire');
  const canMessage = mission != null && mission.status !== 'cancelled';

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
                onPress={() => {
                  setSearching(true);
                  setSearchCount(0);
                }}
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
          {searchCount > 0 ? (
            <AppText variant="caption" muted>
              {searchCount} résultat{searchCount > 1 ? 's' : ''}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {crypto.status === 'peer-key-missing' || crypto.status === 'peer-key-changed' || crypto.status === 'my-key-changed' ? (
        <SecurityBanner
          status={crypto.status}
          peerName={otherName ?? null}
          peerFingerprint={crypto.peerFingerprint}
          onConfirm={
            crypto.status === 'my-key-changed'
              ? crypto.republishMyKey
              : crypto.status === 'peer-key-changed'
                ? crypto.confirmPeerKey
                : () => undefined
          }
        />
      ) : null}

      {mission && mission.status !== 'cancelled' ? (
        <StickyMissionCard
          mission={mission}
          onPress={() => router.push({ pathname: '/mission/[id]', params: { id: missionId } })}
        />
      ) : null}

      {canMessage ? (
        <>
          <MessageList
            messages={decryptedMessages}
            displayData={scroll.displayData}
            listRef={listRef}
            myId={myId}
            selected={actions.selected}
            highlightId={scroll.highlightId}
            selectionMode={actions.selectionMode}
            showNewMessage={scroll.showNewMessage}
            setShowNewMessage={scroll.setShowNewMessage}
            hasNextPage={messages.hasNextPage}
            isFetchingNextPage={messages.isFetchingNextPage}
            onFetchNext={() => {
              if (messages.hasNextPage && !messages.isFetchingNextPage) {
                messages.fetchNextPage();
              }
            }}
            onScroll={scroll.onScroll}
            onContentSizeChange={scroll.onContentSizeChange}
            scrollToBottom={scroll.scrollToBottom}
            scrollToMessage={scroll.scrollToMessage}
            onToggleSelect={actions.toggleSelect}
            onLongPressMessage={actions.onLongPressMessage}
          />
        </>
      ) : (
        <View style={styles.endedWrap}>
          <Icon name="CircleSlash" size={28} color={colors.muted} />
          <AppText muted style={{ textAlign: 'center' }}>
            Conversation archivée (mission terminée). L’historique reste consultable.
          </AppText>
        </View>
      )}

      {actions.selectionMode ? (
        <SelectionBar
          count={actions.selected.size}
          onDelete={actions.deleteSelected}
          onCancel={actions.clearSelection}
        />
      ) : null}

      {canMessage && !actions.selectionMode ? (
        <Composer
          composer={composer}
          voiceEnabled={voiceEnabled}
          mediaEnabled={mediaEnabled}
          editing={actions.editing != null}
          replyingTo={actions.replyingTo?.id ?? null}
          replyingLabel={
            actions.replyingTo?.media_type
              ? `[${actions.replyingTo.media_type === 'voice' ? 'Message vocal' : actions.replyingTo.media_type}]`
              : (actions.replyingTo?.decryptedBody ?? actions.replyingTo?.body ?? '')
          }
          onCancelReply={() => actions.setReplyingTo(null)}
          onCancelEdit={() => {
            actions.setEditing(null);
            composer.setDraft('');
          }}
          onCancelMedia={() => composer.setPendingMedia(null)}
        />
      ) : null}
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
  searchBarWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  searchInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
  },
  endedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xxxl },
});
