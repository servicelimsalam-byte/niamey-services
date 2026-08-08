import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { StatusPill } from '@/shared/ui/StatusPill';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { ErrorView } from '@/shared/ui/StateView';
import { useCategories } from '@/features/catalog/catalog.hooks';
import { useProfile } from '@/features/auth/auth.hooks';
import { useMyMissions } from '@/features/missions/mission.hooks';
import { useConfigStore } from '@/features/config/config.store';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: 'FileText',
    title: 'Décrivez votre besoin',
    body: 'Service, trajet, adresses et instructions en quelques champs.',
  },
  {
    icon: 'Handshake',
    title: 'Recevez une prise en charge',
    body: 'Des prestataires vérifiés proposent leur prix et leur disponibilité.',
  },
  {
    icon: 'MapPinned',
    title: 'Suivez votre mission',
    body: 'Suivi en temps réel, messagerie et paiement en toute sécurité.',
  },
];

function greetingMoment(): { icon: IconName; label: string } {
  const hour = new Date().getHours();
  if (hour < 12) return { icon: 'Sunrise', label: 'Bonjour' };
  if (hour < 18) return { icon: 'Sun', label: 'Bon après-midi' };
  return { icon: 'Moon', label: 'Bonsoir' };
}

export default function HomeScreen() {
  const router = useRouter();
  const { profile } = useProfile();
  const missions = useMyMissions();
  const { data: categories, isLoading, isError, error, refetch } = useCategories();
  const appSettings = useConfigStore((s) => s.appSettings);
  const appName = appSettings?.app_name ?? 'Niamey Services';
  const slogan = appSettings?.slogan ?? 'Transport, livraison, courrier, déménagement et prestations locales à Niamey.';

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? '';
  const moment = greetingMoment();
  const activeMission = (missions.data ?? []).find((m) =>
    ['assigned', 'in_progress'].includes(m.status),
  );

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.decoTop} />
        <View style={styles.decoBottom} />
        <View style={styles.heroTop}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Icon name="MapPin" size={16} color={colors.surface} />
            </View>
            <AppText variant="label" weight="800" style={{ color: colors.surface }} numberOfLines={1}>
              {appName}
            </AppText>
          </View>
          <View style={styles.cityBadge}>
            <Icon name="MapPin" size={13} color={colors.surface} />
            <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
              Niamey
            </AppText>
          </View>
        </View>

        <View style={styles.heroBody}>
          <View style={styles.greetingRow}>
            <Icon name={moment.icon} size={18} color={alpha(colors.surface, 0.85)} />
            <AppText variant="small" style={{ color: alpha(colors.surface, 0.85) }} weight="600">
              {moment.label}
              {firstName ? `, ${firstName}` : ''}
            </AppText>
          </View>
          <AppText variant="title" style={styles.heroTitle}>
            Un service fiable,{'\n'}en quelques minutes.
          </AppText>
          <AppText variant="body" style={{ color: alpha(colors.surface, 0.72), lineHeight: 22 }}>
            {slogan}
          </AppText>
        </View>

        <View style={styles.heroActions}>
          <Button
            title="Demander un service"
            icon="Plus"
            onPress={() => router.push('/request/new')}
          />
          <Button
            title="Parcourir les services"
            icon="Grid2x2"
            variant="secondary"
            onPress={() => router.push('/(tabs)/services')}
          />
        </View>
      </View>

      {activeMission ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Suivre ma mission en cours"
          onPress={() => router.push({ pathname: '/mission/[id]', params: { id: activeMission.id } })}
          style={({ pressed }) => [styles.liveCard, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.liveIcon}>
            <Icon name="Radio" size={22} color={colors.success} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" style={{ color: colors.success }} weight="700">
              Mission en cours
            </AppText>
            <AppText variant="body" weight="700" numberOfLines={1}>
              {activeMission.service_requests?.services?.name ?? 'Votre mission'}
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {activeMission.service_requests?.pickup_address}
            </AppText>
          </View>
          <StatusPill
            label={REQUEST_STATUS_LABELS[activeMission.status]}
            tone={REQUEST_STATUS_TONES[activeMission.status]}
          />
          <Icon name="ChevronRight" size={18} color={colors.muted} />
        </Pressable>
      ) : null}

      {profile?.role === 'provider' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ouvrir l'espace prestataire"
          onPress={() => router.push('/provider')}
          style={({ pressed }) => [styles.roleCard, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.roleIcon}>
            <Icon name="BriefcaseBusiness" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" weight="700">
              Espace prestataire
            </AppText>
            <AppText variant="small" muted>
              Missions, revenus et disponibilité.
            </AppText>
          </View>
          <Icon name="ChevronRight" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
      {profile?.role === 'admin' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ouvrir l'administration"
          onPress={() => router.push('/admin')}
          style={({ pressed }) => [styles.roleCard, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.roleIcon}>
            <Icon name="ShieldCheck" size={22} color={colors.info} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" weight="700">
              Administration
            </AppText>
            <AppText variant="small" muted>
              Pilotage et contrôle de la plateforme.
            </AppText>
          </View>
          <Icon name="ChevronRight" size={18} color={colors.muted} />
        </Pressable>
      ) : null}

      <SectionHeader
        title="Nos services"
        actionLabel="Tout voir"
        onAction={() => router.push('/(tabs)/services')}
      />

      {isLoading ? <SkeletonList count={3} height={76} radius={radius.lg} /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && categories?.length === 0 ? (
        <AppText variant="body" muted>
          Les services arrivent bientôt.
        </AppText>
      ) : null}

      <View style={styles.categories}>
        {(categories ?? []).map((cat) => (
          <PressableCategory
            key={cat.id}
            icon={(cat.icon as IconName) ?? 'Package'}
            label={cat.name}
            onPress={() => router.push(`/service/${cat.slug}`)}
          />
        ))}
      </View>

      <SectionHeader title="Comment ça marche" />
      {STEPS.map((s, i) => (
        <View key={s.title} style={styles.stepCard}>
          <View style={styles.stepBadge}>
            <AppText variant="small" weight="800" style={{ color: colors.primary }}>
              {i + 1}
            </AppText>
          </View>
          <View style={styles.stepIcon}>
            <Icon name={s.icon} size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="body" weight="700">
              {s.title}
            </AppText>
            <AppText variant="small" muted>
              {s.body}
            </AppText>
          </View>
        </View>
      ))}
    </Screen>
  );
}

function PressableCategory({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.category,
        pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] },
      ]}
    >
      <View style={styles.categoryIcon}>
        <Icon name={icon} size={24} color={colors.primary} />
      </View>
      <AppText variant="label" weight="700" numberOfLines={2} style={{ textAlign: 'center' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.lg,
    overflow: 'hidden',
  },
  decoTop: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: alpha(colors.primary, 0.18),
  },
  decoBottom: {
    position: 'absolute',
    bottom: -70,
    left: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: alpha(colors.white, 0.06),
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 9,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: alpha(colors.surface, 0.14),
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  heroBody: { gap: spacing.sm },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroTitle: { color: colors.surface, fontWeight: '800', marginTop: spacing.xs },
  heroActions: { gap: spacing.sm, marginTop: spacing.xs },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.success + '55',
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  liveIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  roleIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  category: {
    width: '47%',
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  categoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
