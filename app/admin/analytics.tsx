import { StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useAdminStats } from '@/features/admin/admin.hooks';
import { formatXof } from '@/shared/lib/format';
import { colors, spacing } from '@/shared/theme/tokens';

export default function AdminAnalytics() {
  const stats = useAdminStats();

  return (
    <Screen>
      <ScreenHeader title="Analytics" subtitle="Vue d'ensemble de la plateforme" />

      {stats.isLoading ? <LoadingView /> : null}
      {stats.isError ? <ErrorView error={stats.error} onRetry={stats.refetch} /> : null}

      {stats.data ? (
        <>
          <View style={styles.grid}>
            <Metric icon="Users" label="Utilisateurs" value={String(stats.data.users)} />
            <Metric icon="BriefcaseBusiness" label="Prestataires" value={String(stats.data.providers)} />
            <Metric icon="FileText" label="Demandes" value={String(stats.data.requests)} />
            <Metric icon="ClipboardList" label="Missions" value={String(stats.data.missions)} />
            <Metric icon="Radio" label="En cours" value={String(stats.data.active_missions)} />
            <Metric icon="BadgeCheck" label="En vérification" value={String(stats.data.pending_verifications)} />
            <Metric icon="Coins" label="Revenus" value={formatXof(stats.data.revenue)} />
            <Metric icon="LifeBuoy" label="Tickets ouverts" value={String(stats.data.open_tickets)} />
            <Metric icon="Scale" label="Litiges ouverts" value={String(stats.data.open_disputes)} />
          </View>
          <Card>
            <AppText variant="h3" style={{ fontWeight: '700' }}>À propos</AppText>
            <AppText variant="small" muted>
            Les indicateurs sont calculés côté serveur (RPC admin_stats) et rafraîchis
            automatiquement. Les données financières n’incluent que les paiements autorisés ou payés.
            </AppText>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

function Metric({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <Card style={styles.metric}>
      <View style={styles.metricIcon}>
        <Icon name={icon} size={20} color={colors.primary} />
      </View>
      <AppText variant="h2" style={{ fontWeight: '800' }} numberOfLines={1}>{value}</AppText>
      <AppText variant="caption" muted>{label}</AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  metric: { width: '47%', flexGrow: 1, gap: 4 },
  metricIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
