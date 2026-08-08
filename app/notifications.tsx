import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useNotifications,
} from '@/features/notifications/notification.hooks';
import { timeAgo } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';

function typeIcon(type: string): IconName {
  switch (type) {
    case 'mission':
      return 'Radio';
    case 'payment':
      return 'Wallet';
    case 'admin':
      return 'Megaphone';
    case 'info':
    default:
      return 'Info';
  }
}

export default function Notifications() {
  const { data, isLoading, isError, error, refetch } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAll = useMarkAllNotificationsRead();

  const unread = (data ?? []).filter((n) => !n.read_at).length;

  return (
    <Screen>
      <ScreenHeader
        title="Notifications"
        subtitle={unread > 0 ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Tout est à jour'}
        right={
          unread > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tout marquer comme lu"
              onPress={() => markAll.mutate()}
              disabled={markAll.isPending}
              hitSlop={10}
              style={({ pressed }) => [styles.markAll, pressed && { opacity: 0.6, transform: [{ scale: 0.96 }] }]}
            >
              {markAll.isPending ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Icon name="CheckCheck" size={20} color={colors.primary} />
              )}
            </Pressable>
          ) : undefined
        }
      />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="Bell"
          title="Aucune notification"
          subtitle="Vous serez alerté sur vos missions, paiements et messages."
        />
      ) : null}

      {(data ?? []).map((n) => {
        const read = Boolean(n.read_at);
        return (
          <Pressable
            key={n.id}
            accessibilityRole="button"
            accessibilityLabel={n.title}
            onPress={() => {
              if (!read) markRead.mutate(n.id);
            }}
            style={({ pressed }) => [
              styles.notif,
              read ? styles.notifRead : styles.notifUnread,
              pressed && { opacity: 0.7 },
            ]}
          >
            <View style={[styles.icon, read && { backgroundColor: colors.canvas }]}>
              <Icon name={typeIcon(n.type)} size={18} color={read ? colors.muted : colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: read ? '600' : '800' }} numberOfLines={1}>
                {n.title}
              </AppText>
              <AppText variant="small" muted numberOfLines={2}>{n.body}</AppText>
              <AppText variant="caption" muted>{timeAgo(n.created_at)}</AppText>
            </View>
            {!read ? <View style={styles.dot} /> : null}
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  markAll: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notif: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  notifUnread: { borderColor: colors.primary + '55' },
  notifRead: { opacity: 0.75 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    marginTop: 6,
  },
});
