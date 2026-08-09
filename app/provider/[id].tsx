import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProfile } from '@/features/auth/auth.hooks';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Avatar } from '@/shared/ui/Avatar';
import { Icon } from '@/shared/ui/Icon';
import { RatingStars } from '@/shared/ui/RatingStars';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { KIND_LABELS, timeAgo } from '@/features/feed/components/PostCard';
import { postMediaUrl } from '@/features/feed/feed.service';
import {
  useProviderPosts,
  useProviderReviews,
  usePublicProvider,
  useToggleProviderFavorite,
} from '@/features/providers/provider.public.hooks';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

export default function PublicProviderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const viewer = useProfile();
  const profile = usePublicProvider(id);
  const posts = useProviderPosts(id);
  const reviews = useProviderReviews(id);
  const fav = useToggleProviderFavorite(id ?? '');

  const provider = profile.data?.provider;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <ScreenHeader title="Profil" />
      {profile.isLoading ? (
        <View style={styles.pad}>
          <SkeletonList count={4} height={96} radius={radius.lg} />
        </View>
      ) : profile.isError || !profile.data ? (
        <ErrorView error={profile.error} onRetry={() => void profile.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.cover}>
            <View style={styles.coverCircleA} />
            <View style={styles.coverCircleB} />
            <Avatar
              name={profile.data.full_name}
              uri={profile.data.avatar_url?.startsWith('http') ? profile.data.avatar_url : null}
              size={88}
            />
            {provider?.verified ? (
              <View style={styles.verifiedBadge}>
                <Icon name="BadgeCheck" size={18} color={colors.primary} fill={colors.primary} />
              </View>
            ) : null}
          </View>

          <View style={styles.identity}>
            <View style={styles.nameRow}>
              <AppText variant="h2" weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>
                {profile.data.full_name}
              </AppText>
            </View>
            {provider ? (
              <>
                <View style={styles.ratingRow}>
                  <RatingStars value={provider.rating} size={16} />
                  <AppText variant="small" weight="700">{provider.rating.toFixed(1)}</AppText>
                  <AppText variant="small" muted>
                    · {profile.data.counts.reviews} avis · {provider.completed_jobs} missions
                  </AppText>
                </View>
                <View style={styles.chipsRow}>
                  {provider.location ? (
                    <View style={styles.infoChip}>
                      <Icon name="MapPin" size={13} color={colors.primary} />
                      <AppText variant="caption" weight="600">{provider.location}</AppText>
                    </View>
                  ) : null}
                  <View style={styles.infoChip}>
                    <Icon name="Radio" size={13} color={provider.available ? colors.success : colors.muted} />
                    <AppText variant="caption" weight="600">
                      {provider.available ? 'Disponible' : 'Indisponible'}
                    </AppText>
                  </View>
                  {provider.vehicle_type ? (
                    <View style={styles.infoChip}>
                      <Icon name="Bike" size={13} color={colors.primary} />
                      <AppText variant="caption" weight="600">{provider.vehicle_type}</AppText>
                    </View>
                  ) : null}
                </View>
              </>
            ) : null}
          </View>

          {provider?.bio ? (
            <>
              <SectionHeader title="À propos" />
              <AppText variant="body" muted style={{ lineHeight: 22 }}>{provider.bio}</AppText>
            </>
          ) : null}

          <View style={styles.actions}>
            <Button
              title="Demander un service"
              icon="Send"
              onPress={() => router.push('/request/new')}
              style={{ flex: 1 }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={profile.data.favorited ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              onPress={() => {
                // Vitrine publique : un visiteur non connecté est invité à
                // créer un compte avant d'ajouter un favori.
                if (!viewer.profile) {
                  router.push('/auth/sign-in');
                  return;
                }
                fav.mutate();
              }}
              style={({ pressed }) => [
                styles.favBtn,
                profile.data.favorited && styles.favBtnActive,
                pressed && { transform: [{ scale: 0.94 }] },
              ]}
            >
              <Icon
                name="Heart"
                size={20}
                color={profile.data.favorited ? colors.danger : colors.primary}
                fill={profile.data.favorited ? colors.danger : 'transparent'}
              />
            </Pressable>
          </View>

          <View style={styles.stats}>
            <View style={styles.stat}>
              <AppText variant="h3" weight="800">{profile.data.counts.posts}</AppText>
              <AppText variant="caption" muted>Publications</AppText>
            </View>
            <View style={styles.stat}>
              <AppText variant="h3" weight="800">{profile.data.counts.favorites}</AppText>
              <AppText variant="caption" muted>Favoris</AppText>
            </View>
            <View style={styles.stat}>
              <AppText variant="h3" weight="800">{profile.data.counts.reviews}</AppText>
              <AppText variant="caption" muted>Avis</AppText>
            </View>
          </View>

          <SectionHeader title="Réalisations" />
          {posts.isLoading ? (
            <SkeletonList count={2} height={140} radius={radius.lg} />
          ) : (posts.data ?? []).length === 0 ? (
            <EmptyState icon="Image" title="Aucune réalisation" subtitle="Ce prestataire n’a pas encore publié." />
          ) : (
            <View style={styles.portfolio}>
              {(posts.data ?? []).map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={p.title ?? p.body}
                  onPress={() => router.push('/(tabs)/discover')}
                  style={({ pressed }) => [styles.portfolioItem, pressed && { opacity: 0.85 }]}
                >
                  {p.media_url ? (
                    <Image
                      source={{ uri: postMediaUrl(p.media_url) }}
                      style={styles.portfolioMedia}
                      contentFit="cover"
                      transition={150}
                    />
                  ) : (
                    <View style={[styles.portfolioMedia, styles.portfolioFallback]}>
                      <Icon name="Image" size={22} color={colors.primary} />
                    </View>
                  )}
                  <AppText variant="caption" weight="600" numberOfLines={2} style={styles.portfolioTitle}>
                    {p.title ?? KIND_LABELS[p.kind] ?? 'Publication'}
                  </AppText>
                </Pressable>
              ))}
            </View>
          )}

          <SectionHeader title="Avis" />
          {reviews.isLoading ? (
            <SkeletonList count={2} height={80} radius={radius.lg} />
          ) : (reviews.data ?? []).length === 0 ? (
            <AppText variant="body" muted>Pas encore d’avis.</AppText>
          ) : (
            (reviews.data ?? []).map((r) => (
              <View key={`${r.author_name}-${r.created_at}`} style={styles.review}>
                <View style={styles.reviewTop}>
                  <AppText variant="body" weight="700" numberOfLines={1} style={{ flex: 1 }}>
                    {r.author_name}
                  </AppText>
                  <AppText variant="caption" muted>{timeAgo(r.created_at)}</AppText>
                </View>
                <RatingStars value={r.rating} size={14} />
                {r.comment ? (
                  <AppText variant="small" muted style={{ lineHeight: 19 }}>{r.comment}</AppText>
                ) : null}
              </View>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  cover: {
    alignItems: 'center',
    paddingVertical: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.ink,
    overflow: 'hidden',
  },
  coverCircleA: {
    position: 'absolute',
    top: -50,
    right: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: alpha(colors.primary, 0.25),
  },
  coverCircleB: {
    position: 'absolute',
    bottom: -60,
    left: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: alpha(colors.surface, 0.08),
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: spacing.lg,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  identity: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  favBtn: {
    width: 52,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favBtnActive: { borderColor: alpha(colors.danger, 0.4), backgroundColor: colors.dangerSoft },
  stats: { flexDirection: 'row', marginTop: spacing.lg },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  portfolio: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  portfolioItem: { width: '47%', flexGrow: 1, gap: 6 },
  portfolioMedia: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  portfolioFallback: { alignItems: 'center', justifyContent: 'center' },
  portfolioTitle: { paddingHorizontal: 2 },
  review: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
    marginBottom: spacing.sm,
  },
  reviewTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
