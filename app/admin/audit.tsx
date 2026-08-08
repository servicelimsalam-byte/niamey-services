import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminAudit } from '@/features/admin/admin.hooks';
import { formatDateTime } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

export default function AdminAudit() {
  const { data, isLoading, isError, error, refetch } = useAdminAudit();

  return (
    <Screen>
      <ScreenHeader title="Journal d'audit" subtitle="Traçabilité des opérations sensibles" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState
          icon="ShieldCheck"
          title="Aucune entrée"
          subtitle="Les opérations sensibles sont tracées ici."
        />
      ) : null}

      {(data ?? []).map((log) => (
        <Card key={log.id} style={styles.logCard}>
          <View style={styles.logTop}>
            <View style={styles.logIcon}>
              <Icon name="FileClock" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '800' }} numberOfLines={1}>
                {log.action}
              </AppText>
              <AppText variant="caption" muted numberOfLines={1}>
                {log.profiles?.full_name ?? 'Système'} · {log.entity}
              </AppText>
            </View>
          </View>
          <View style={styles.logBottom}>
            <AppText variant="caption" muted>{formatDateTime(log.created_at)}</AppText>
            {log.entity_id ? (
              <AppText variant="caption" muted numberOfLines={1} style={{ maxWidth: '60%' }}>
                {log.entity_id}
              </AppText>
            ) : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  logCard: { gap: spacing.sm },
  logTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
});
