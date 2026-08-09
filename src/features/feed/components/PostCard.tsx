import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { FeedPost } from '@/infrastructure/supabase/types';
import { AppText } from '@/shared/ui/AppText';
import { Avatar } from '@/shared/ui/Avatar';
import { Icon } from '@/shared/ui/Icon';
import { colors, radius, spacing } from '@/shared/theme/tokens';
import { useTogglePostLike } from '../feed.hooks';
import { postMediaUrl } from '../feed.service';

export const KIND_LABELS: Record<string, string> = {
  post: 'Publication',
  work: 'Réalisation',
  before_after: 'Avant / Après',
  product: 'Produit',
  offer: 'Offre',
};

export function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "à l'instant";
  if (seconds < 3600) return `il y a ${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `il y a ${Math.floor(seconds / 3600)} h`;
  const days = Math.floor(seconds / 86400);
  return days === 1 ? 'hier' : `il y a ${days} j`;
}

export function PostCard({ post }: { post: FeedPost }) {
  const router = useRouter();
  const like = useTogglePostLike();
  const [expanded, setExpanded] = useState(false);
  const needsExpand = post.body.length > 180;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Voir le profil de ${post.author_name}`}
        onPress={() => router.push({ pathname: '/provider/[id]', params: { id: post.author_id } })}
        style={({ pressed }) => [styles.authorRow, pressed && { opacity: 0.8 }]}
      >
        <Avatar name={post.author_name} uri={post.author_avatar} size={40} />
        <View style={{ flex: 1 }}>
          <View style={styles.authorLine}>
            <AppText variant="body" weight="700" numberOfLines={1}>
              {post.author_name}
            </AppText>
            {post.author_verified ? (
              <Icon name="BadgeCheck" size={16} color={colors.primary} />
            ) : null}
          </View>
          <AppText variant="caption" muted numberOfLines={1}>
            {KIND_LABELS[post.kind] ?? 'Publication'} · {timeAgo(post.created_at)}
          </AppText>
        </View>
      </Pressable>

      {post.title ? (
        <AppText variant="h3" weight="700" style={{ marginTop: spacing.xs }}>
          {post.title}
        </AppText>
      ) : null}
      <AppText
        variant="body"
        muted
        numberOfLines={expanded ? undefined : 4}
        style={{ lineHeight: 22 }}
      >
        {post.body}
      </AppText>
      {needsExpand ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Réduire la publication' : 'Voir plus'}
          onPress={() => setExpanded((v) => !v)}
          hitSlop={8}
        >
          <AppText variant="label" weight="700" style={{ color: colors.primary }}>
            {expanded ? 'Réduire' : 'Voir plus'}
          </AppText>
        </Pressable>
      ) : null}

      {post.media_url ? (
        <Image
          source={{ uri: postMediaUrl(post.media_url) }}
          style={styles.media}
          contentFit="cover"
          transition={150}
          accessibilityLabel="Média de la publication"
        />
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={post.liked ? 'Retirer le like' : 'Aimer cette publication'}
          onPress={() => like.mutate(post.id)}
          style={({ pressed }) => [styles.action, pressed && { transform: [{ scale: 1.12 }] }]}
        >
          <Icon
            name="Heart"
            size={19}
            color={post.liked ? colors.danger : colors.muted}
            fill={post.liked ? colors.danger : 'transparent'}
          />
          <AppText
            variant="small"
            weight="700"
            style={{ color: post.liked ? colors.danger : colors.muted }}
          >
            {post.like_count}
          </AppText>
        </Pressable>
        {post.location ? (
          <View style={styles.action}>
            <Icon name="MapPin" size={16} color={colors.muted} />
            <AppText variant="small" muted numberOfLines={1}>
              {post.location}
            </AppText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  authorLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  media: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.md,
    backgroundColor: colors.canvas,
    marginTop: spacing.xs,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.xs },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
