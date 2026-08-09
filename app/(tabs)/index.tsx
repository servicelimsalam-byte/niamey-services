import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/shared/ui/AppText';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { Avatar } from '@/shared/ui/Avatar';
import { StatusPill } from '@/shared/ui/StatusPill';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { PostCard } from '@/features/feed/components/PostCard';
import { useFeed } from '@/features/feed/feed.hooks';
import { useTopProviders } from '@/features/providers/provider.public.hooks';
import { useCategories } from '@/features/catalog/catalog.hooks';
import { useMyMissions } from '@/features/missions/mission.hooks';
import { useConfigStore } from '@/features/config/config.store';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

export default function HomeScreen() {
  const router = useRouter();
  const missions = useMyMissions();
  const categories = useCategories();
  const topProviders = useTopProviders();
  const feed = useFeed();
  const appSettings = useConfigStore((s) => s.appSettings);
  const appName = appSettings?.app_name ?? 'Niamey Services';

  const activeMission = (missions.data ?? []).find((m) =>
    ['assigned', 'in_progress'].includes(m.status),
  );
  const feedPreview = (feed.data?.pages[0] ?? []).slice(0, 3);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}>
            <Icon name="MapPin" size={16} color={colors.surface} />
          </View>
          <AppText variant="h3" weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>
            {appName}
          </AppText>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            onPress={() => router.push('/notifications')}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
          >
            <Icon name="Bell" size={20} color={colors.text} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rechercher un service ou un prestataire"
          onPress={() => router.push('/search')}
          style={({ pressed }) => [styles.searchBar, pressed && { opacity: 0.8 }]}
        >
          <Icon name="Search" size={18} color={colors.muted} />
          <AppText variant="body" muted numberOfLines={1}>
            Rechercher un service, un prestataire…
          </AppText>
        </Pressable>
      </View>

      <FlatList
        data={feedPreview}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <PostCard post={item} />}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
        ListHeaderComponent={
          <View style={styles.headerSections}>
            {activeMission ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Suivre ma mission en cours"
                onPress={() => router.push({ pathname: '/mission/[id]', params: { id: activeMission.id } })}
                style={({ pressed }) => [styles.liveCard, pressed && { opacity: 0.85 }]}
              >
                <View style={styles.liveIcon}>
                  <Icon name="Radio" size={20} color={colors.success} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="small" style={{ color: colors.success }} weight="700">
                    Mission en cours
                  </AppText>
                  <AppText variant="body" weight="700" numberOfLines={1}>
                    {activeMission.service_requests?.services?.name ?? 'Votre mission'}
                  </AppText>
                </View>
                <StatusPill
                  label={REQUEST_STATUS_LABELS[activeMission.status]}
                  tone={REQUEST_STATUS_TONES[activeMission.status]}
                />
                <Icon name="ChevronRight" size={18} color={colors.muted} />
              </Pressable>
            ) : null}

            <SectionHeader title="Catégories" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipsRow}
            >
              {(categories.data ?? []).map((cat) => (
                <Pressable
                  key={cat.id}
                  accessibilityRole="button"
                  accessibilityLabel={cat.name}
                  onPress={() => router.push('/(tabs)/services')}
                  style={({ pressed }) => [styles.chip, pressed && { opacity: 0.75 }]}
                >
                  <Icon name={(cat.icon as IconName) ?? 'Package'} size={16} color={colors.primary} />
                  <AppText variant="label" weight="600" numberOfLines={1}>
                    {cat.name}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>

            <SectionHeader title="Populaires autour de vous" />
            {topProviders.isLoading ? (
              <SkeletonList count={2} height={132} radius={radius.lg} />
            ) : topProviders.isError ? null : (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.providersRow}
              >
                {(topProviders.data ?? []).map((p) => (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Profil de ${p.full_name}`}
                    onPress={() => router.push({ pathname: '/provider/[id]', params: { id: p.id } })}
                    style={({ pressed }) => [styles.providerCard, pressed && { opacity: 0.85 }]}
                  >
                    <Avatar name={p.full_name} uri={p.avatar_url} size={52} />
                    <View style={styles.providerNameRow}>
                      <AppText variant="label" weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {p.full_name}
                      </AppText>
                      {p.verified ? (
                        <Icon name="BadgeCheck" size={14} color={colors.primary} />
                      ) : null}
                    </View>
                    <View style={styles.ratingRow}>
                      <Icon name="Star" size={13} color={colors.warning} fill={colors.warning} />
                      <AppText variant="caption" weight="700">
                        {p.rating.toFixed(1)}
                      </AppText>
                      <AppText variant="caption" muted>
                        · {p.completed_jobs} missions
                      </AppText>
                    </View>
                    {p.location ? (
                      <AppText variant="caption" muted numberOfLines={1}>
                        {p.location}
                      </AppText>
                    ) : null}
                  </Pressable>
                ))}
              </ScrollView>
            )}

            <SectionHeader
              title="Nouveautés"
              actionLabel="Voir tout"
              onAction={() => router.push('/(tabs)/discover')}
            />
            {feed.isLoading ? <SkeletonList count={2} height={150} radius={radius.lg} /> : null}
            {feed.isError ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void feed.refetch()}
                style={({ pressed }) => [styles.retry, pressed && { opacity: 0.75 }]}
              >
                <AppText variant="label" weight="700" style={{ color: colors.primary }}>
                  Impossible de charger le fil — Réessayer
                </AppText>
              </Pressable>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !feed.isLoading && !feed.isError ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/discover')}
              style={({ pressed }) => [styles.emptyFeed, pressed && { opacity: 0.75 }]}
            >
              <AppText variant="body" muted>
                Aucune publication pour l’instant — découvrez le fil.
              </AppText>
            </Pressable>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandMark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
  },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  headerSections: { gap: spacing.sm },
  liveCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: alpha(colors.success, 0.35),
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  liveIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsRow: { gap: spacing.sm, paddingVertical: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  providersRow: { gap: spacing.md, paddingVertical: spacing.xs },
  providerCard: {
    width: 150,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: 6,
    alignItems: 'center',
  },
  providerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  retry: { paddingVertical: spacing.lg, alignItems: 'center' },
  emptyFeed: { paddingVertical: spacing.lg, alignItems: 'center' },
});
