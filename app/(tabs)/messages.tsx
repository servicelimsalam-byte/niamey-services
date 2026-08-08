import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { Avatar } from '@/shared/ui/Avatar';
import { StatusPill } from '@/shared/ui/StatusPill';
import { ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useConversations, useArchiveConversation } from '@/features/messaging/messaging.hooks';
import { useConversationPreview } from '@/features/messaging/hooks/useConversationPreview';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { timeAgo, formatXof } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import type { ConversationSummary } from '@/infrastructure/supabase/types';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const ACTIVE_STATUSES = new Set(['assigned', 'in_progress', 'accepted', 'quoted', 'submitted']);

function ConversationRow({
  conversation,
  onOpen,
  onToggleArchive,
}: {
  conversation: ConversationSummary;
  onOpen: () => void;
  onToggleArchive: () => void;
}) {
  const c = conversation;
  const active = ACTIVE_STATUSES.has(c.status);
  const preview = useConversationPreview(c);
  const previewText =
    preview ??
    (c.last_message_media_type
      ? `[${c.last_message_media_type === 'voice' ? 'Message vocal' : c.last_message_media_type}]`
      : 'Message chiffré');

  return (
    <View style={styles.rowWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Conversation avec ${c.other_name ?? 'inconnu'} — ${c.service_name}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7, transform: [{ scale: 0.99 }] }]}
      >
        <View style={styles.avatarWrap}>
          <Avatar name={c.other_name ?? '?'} size={52} />
          {active ? <View style={styles.activeDot} accessibilityLabel="Mission active" /> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.rowTop}>
            <AppText variant="body" weight="700" numberOfLines={1} style={{ flex: 1 }}>
              {c.other_name ?? 'Prestataire'}
            </AppText>
            <AppText variant="caption" muted>
              {c.last_message_at ? timeAgo(c.last_message_at) : '—'}
            </AppText>
          </View>
          <View style={styles.rowSub}>
            <StatusPill label={REQUEST_STATUS_LABELS[c.status]} tone={REQUEST_STATUS_TONES[c.status]} />
            <AppText variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>
              {previewText}
            </AppText>
          </View>
          <View style={styles.rowMeta}>
            <AppText variant="caption" muted numberOfLines={1}>
              {c.service_name}
              {c.quoted_amount ? ` · ${formatXof(c.quoted_amount)}` : ''}
            </AppText>
            {c.unread_count > 0 ? (
              <View style={styles.unreadBadge} accessibilityLabel={`${c.unread_count} non lus`}>
                <AppText variant="caption" weight="800" style={{ color: colors.surface }}>
                  {c.unread_count}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.rowRight}>
          <Icon name="ChevronRight" size={18} color={colors.muted} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={c.archived ? 'Désarchiver la conversation' : 'Archiver la conversation'}
            onPress={onToggleArchive}
            hitSlop={10}
            style={styles.archiveBtn}
          >
            <Icon name={c.archived ? 'ArchiveRestore' : 'Archive'} size={18} color={colors.muted} />
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}

export default function MessagesScreen() {
  const router = useRouter();
  const { data, isLoading, isError, error, refetch } = useConversations();
  const archive = useArchiveConversation();

  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const list = (data ?? []).filter((c) => (tab === 'archived' ? c.archived : !c.archived));
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.other_name?.toLowerCase().includes(q) ||
        c.service_name?.toLowerCase().includes(q) ||
        c.pickup_address?.toLowerCase().includes(q) ||
        (c.last_message_body ?? '').toLowerCase().includes(q),
    );
  }, [data, tab, query]);

  function toggleArchive(c: ConversationSummary) {
    archive.mutate(
      { missionId: c.mission_id, archived: !c.archived },
      {
        onSuccess: () => Alert.alert(c.archived ? 'Désarchivée' : 'Archivée', 'La conversation a bien été déplacée.'),
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  const unreadTotal = useMemo(
    () => (data ?? []).filter((c) => !c.archived).reduce((acc, c) => acc + c.unread_count, 0),
    [data],
  );

  return (
    <Screen>
      <View style={styles.headRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <AppText variant="title">Messages</AppText>
          <AppText muted>Vos échanges avec clients et prestataires.</AppText>
        </View>
        {unreadTotal > 0 ? (
          <View style={styles.totalBadge} accessibilityLabel={`${unreadTotal} messages non lus`}>
            <AppText variant="caption" weight="800" style={{ color: colors.surface }}>
              {unreadTotal}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['active', 'archived'] as const).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            accessibilityLabel={t === 'active' ? 'Conversations actives' : 'Archives'}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <AppText variant="label" weight={tab === t ? '700' : '500'} style={{ color: tab === t ? colors.primary : colors.muted }}>
              {t === 'active' ? 'Actives' : 'Archivées'}
            </AppText>
          </Pressable>
        ))}
      </View>

      <View style={styles.searchWrap}>
        <Icon name="Search" size={16} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Rechercher une conversation…"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          accessibilityLabel="Rechercher une conversation"
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Effacer la recherche" onPress={() => setQuery('')} hitSlop={8}>
            <Icon name="X" size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {isLoading ? <SkeletonList count={5} height={84} radius={radius.lg} /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && filtered.length === 0 ? (
        tab === 'active' ? (
          <EmptyState
            icon="MessageCircle"
            title="Aucune conversation"
            subtitle="Vos échanges apparaîtront ici dès qu'une mission vous est affectée. Vous pouvez aussi contacter le support depuis votre profil."
          />
        ) : (
          <EmptyState
            icon="Archive"
            title="Aucune archive"
            subtitle="Archivez une conversation pour la retrouver ici, sans perdre son historique."
          />
        )
      ) : null}

      {filtered.map((c) => (
        <ConversationRow
          key={c.mission_id}
          conversation={c}
          onOpen={() => router.push({ pathname: '/message/[id]', params: { id: c.mission_id } })}
          onToggleArchive={() => toggleArchive(c)}
        />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  totalBadge: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 3,
    gap: 2,
  },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: radius.sm, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primarySoft },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  searchInput: { flex: 1, paddingVertical: spacing.sm + 2, color: colors.text, fontSize: 14 },
  rowWrap: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  avatarWrap: { position: 'relative' },
  activeDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.success,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowSub: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  rowRight: { alignItems: 'center', gap: spacing.xs },
  archiveBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: alpha(colors.muted, 0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
});
