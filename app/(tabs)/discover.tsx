import { FlatList, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/shared/ui/AppText';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorView } from '@/shared/ui/StateView';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { PostCard } from '@/features/feed/components/PostCard';
import { useFeed } from '@/features/feed/feed.hooks';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function DiscoverScreen() {
  const router = useRouter();
  const feed = useFeed();
  const posts = feed.data?.pages.flatMap((p) => p) ?? [];

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={styles.header}>
        <AppText variant="title">Découvrir</AppText>
        <AppText muted>Talents, réalisations et offres près de chez vous.</AppText>
      </View>

      {feed.isLoading ? (
        <View style={styles.pad}>
          <SkeletonList count={3} height={170} radius={radius.lg} />
        </View>
      ) : feed.isError ? (
        <ErrorView error={feed.error} onRetry={() => feed.refetch()} />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <PostCard post={item} />}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (feed.hasNextPage) void feed.fetchNextPage();
          }}
          refreshing={feed.isRefetching}
          onRefresh={() => void feed.refetch()}
          ListEmptyComponent={
            <EmptyState
              icon="Compass"
              title="Le fil est encore vide"
              subtitle="Soyez le premier à publier une réalisation, un produit ou une offre."
              actionLabel="Publier"
              onAction={() => router.push('/(tabs)/publish')}
            />
          }
          ListFooterComponent={
            feed.isFetchingNextPage ? (
              <AppText variant="small" muted style={styles.footer}>
                Chargement…
              </AppText>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: 4, paddingBottom: spacing.md },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  footer: { textAlign: 'center', padding: spacing.lg },
});
