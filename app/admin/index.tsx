import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { StatCard } from '@/shared/ui/StatCard';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { ErrorView } from '@/shared/ui/StateView';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useAdminStats } from '@/features/admin/admin.hooks';
import { formatXof } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const LINKS: { href: Href; label: string; icon: IconName; danger?: boolean }[] = [
  { href: '/admin/users', label: 'Utilisateurs', icon: 'Users' },
  { href: '/admin/providers', label: 'Prestataires', icon: 'BriefcaseBusiness' },
  { href: '/admin/services', label: 'Services', icon: 'Grid2x2' },
  { href: '/admin/verification', label: 'Vérifications', icon: 'BadgeCheck' },
  { href: '/admin/missions', label: 'Missions', icon: 'ClipboardList' },
  { href: '/admin/payments', label: 'Paiements', icon: 'CreditCard' },
  { href: '/admin/refunds', label: 'Remboursements', icon: 'ReceiptText' },
  { href: '/admin/payouts', label: 'Versements', icon: 'Landmark' },
  { href: '/admin/disputes', label: 'Litiges', icon: 'Scale', danger: true },
  { href: '/admin/support', label: 'Support', icon: 'LifeBuoy' },
  { href: '/admin/notifications', label: 'Notifications', icon: 'Megaphone' },
  { href: '/admin/content', label: 'Contenu', icon: 'Flag' },
  { href: '/admin/audit', label: 'Audit', icon: 'ShieldCheck' },
  { href: '/admin/analytics', label: 'Analytics', icon: 'ChartColumn' },
  { href: '/admin/branding', label: 'Identité & thème', icon: 'Palette' },
  { href: '/admin/pages', label: 'Pages', icon: 'FileText' },
  { href: '/admin/feature-flags', label: 'Fonctionnalités', icon: 'ToggleLeft' },
  { href: '/admin/settings', label: 'Paramètres', icon: 'Settings' },
];

export default function AdminHome() {
  const router = useRouter();
  const stats = useAdminStats();

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <AppText variant="title">Administration</AppText>
        <AppText muted>Pilotage opérationnel et contrôle de la plateforme.</AppText>
      </View>

      {stats.isLoading ? <SkeletonList count={3} height={88} radius={radius.lg} /> : null}
      {stats.isError ? <ErrorView error={stats.error} onRetry={stats.refetch} /> : null}

      {stats.data ? (
        <View style={styles.statsGrid}>
          <StatCard label="Utilisateurs" value={String(stats.data.users)} icon="Users" onPress={() => router.push('/admin/users')} />
          <StatCard label="Missions actives" value={String(stats.data.active_missions)} icon="Radio" tone="success" onPress={() => router.push('/admin/missions')} />
          <StatCard label="Revenus" value={formatXof(stats.data.revenue)} icon="Coins" onPress={() => router.push('/admin/payments')} />
          <StatCard label="Vérifications" value={String(stats.data.pending_verifications)} icon="BadgeCheck" tone={stats.data.pending_verifications > 0 ? 'warning' : 'primary'} onPress={() => router.push('/admin/verification')} />
          <StatCard label="Tickets ouverts" value={String(stats.data.open_tickets)} icon="LifeBuoy" onPress={() => router.push('/admin/support')} />
          <StatCard label="Litiges ouverts" value={String(stats.data.open_disputes)} icon="Scale" tone={stats.data.open_disputes > 0 ? 'danger' : 'primary'} onPress={() => router.push('/admin/disputes')} />
        </View>
      ) : null}

      <SectionHeader title="Sections" />
      <View style={styles.grid}>
        {LINKS.map((l) => (
          <Pressable
            key={String(l.href)}
            accessibilityRole="button"
            accessibilityLabel={l.label}
            onPress={() => router.push(l.href)}
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }]}
          >
            <View style={[styles.tileIcon, l.danger && { backgroundColor: colors.dangerSoft }]}>
              <Icon name={l.icon} size={22} color={l.danger ? colors.danger : colors.primary} />
            </View>
            <AppText variant="small" weight="700" numberOfLines={2} style={{ textAlign: 'center' }}>
              {l.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    width: '31%',
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  tileIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
