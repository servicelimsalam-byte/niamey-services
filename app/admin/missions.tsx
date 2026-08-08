import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminMissions } from '@/features/admin/admin.hooks';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { formatDateTime } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

export default function AdminMissions() {
  const { data, isLoading, isError, error, refetch } = useAdminMissions();

  return (
    <Screen>
      <ScreenHeader title="Missions" subtitle="Toutes les missions de la plateforme" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="ClipboardList" title="Aucune mission" />
      ) : null}

      {(data ?? []).map((m) => (
        <Card key={m.id} style={{ gap: spacing.sm }}>
          <View style={styles.top}>
            <View style={styles.icon}>
              <Icon name="Radio" size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {m.service_requests?.services?.name ?? 'Mission'}
              </AppText>
              <AppText variant="small" muted numberOfLines={1}>
                {m.service_requests?.pickup_address}
              </AppText>
            </View>
            <StatusPill label={REQUEST_STATUS_LABELS[m.status]} tone={REQUEST_STATUS_TONES[m.status]} />
          </View>
          <View style={styles.bottom}>
            <AppText variant="caption" muted>
              {m.provider_profiles?.profiles?.full_name ?? 'Prestataire ?'} · {formatDateTime(m.created_at)}
            </AppText>
            <Icon name="ChevronRight" size={16} color={colors.muted} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
});
