import { memo, useMemo, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { MessageBubble } from '@/shared/ui/MessageBubble';
import { colors, radius, spacing } from '@/shared/theme/tokens';
import { MessageMedia } from './MessageMedia';
import type { DecryptedMessage } from '../hooks/useDecryptedMessages';

export interface MessageListProps {
  convKey: Uint8Array | null;
  messages: DecryptedMessage[];
  /** Du plus récent au plus ancien (FlatList inversée). */
  displayData: DecryptedMessage[];
  /** Ref externe (utilisée par le hook de scroll). */
  listRef: React.RefObject<FlatList<DecryptedMessage> | null>;
  myId: string | null;
  selected: Set<string>;
  highlightId: string | null;
  selectionMode: boolean;
  showNewMessage: boolean;
  setShowNewMessage: (v: boolean) => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onFetchNext: () => void;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange: () => void;
  scrollToBottom: (animated?: boolean) => void;
  scrollToMessage: (messageId: string) => void;
  onToggleSelect: (id: string) => void;
  onLongPressMessage: (m: DecryptedMessage) => void;
}

/**
 * Liste de messages : rend la FlatList inversée (dernier message en bas),
 * la pagination vers les anciens messages et le badge « Nouveau message ».
 * Les bulles reçoivent le contenu déchiffré et le rendu média chiffré.
 */
export const MessageList = memo(function MessageList({
  convKey,
  messages,
  displayData,
  listRef,
  myId,
  selected,
  highlightId,
  selectionMode,
  showNewMessage,
  setShowNewMessage,
  hasNextPage,
  isFetchingNextPage,
  onFetchNext,
  onScroll,
  onContentSizeChange,
  scrollToBottom,
  scrollToMessage,
  onToggleSelect,
  onLongPressMessage,
}: MessageListProps) {
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: DecryptedMessage }[] }) => {
    const first = viewableItems[0];
    if (first && first.item) {
      setShowNewMessage(false);
    }
  });

  // Map d'accès O(1) par message : évite un .find par bulle (O(n²)).
  const byId = useMemo(() => {
    const map = new Map<string, DecryptedMessage>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  return (
    <View style={styles.flex}>
      <FlatList
        ref={listRef}
        inverted
        data={displayData}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const mine = item.sender_id === myId;
          const decrypted = byId.get(item.id) ?? item;
          return (
            <MessageBubble
              message={item}
              mine={mine}
              decryptedBody={decrypted.decryptedBody}
              decryptError={decrypted.decryptError}
              mediaRenderer={
                item.media_type && item.media_url
                  ? () => <MessageMedia message={item} convKey={convKey} mine={mine} />
                  : undefined
              }
              selected={selected.has(item.id)}
              highlight={highlightId === item.id}
              onPress={() => (selectionMode ? onToggleSelect(item.id) : undefined)}
              onLongPress={() => onLongPressMessage(item)}
              onReplyPress={() => item.reply_to_id && scrollToMessage(item.reply_to_id)}
            />
          );
        }}
        onScroll={onScroll}
        onContentSizeChange={onContentSizeChange}
        onEndReached={onFetchNext}
        onEndReachedThreshold={0.4}
        onViewableItemsChanged={onViewableItemsChanged.current}
        viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
        ListFooterComponent={
          isFetchingNextPage ? (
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
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  pagingWrap: { paddingVertical: spacing.md, alignItems: 'center' },
  newMsgBadge: {
    position: 'absolute',
    bottom: 16,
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
});
