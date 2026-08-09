import { Image } from 'expo-image';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { Avatar } from '@/shared/ui/Avatar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorView } from '@/shared/ui/StateView';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { usePlatformSearch } from '@/features/search/search.hooks';
import { postMediaUrl } from '@/features/feed/feed.service';
import { formatXof } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';
import type { PlatformSearchResult } from '@/infrastructure/supabase/types';

type Row = { type: 'header'; title: string } | { type: 'item'; item: PlatformSearchResult };

export default function SearchScreen() {
  const router = useRouter();
  const { query, setQuery, results, searched, isLoading, isError, error, refetch } =
    usePlatformSearch();

  const providers = results.filter((r) => r.kind === 'provider');
  const services = results.filter((r) => r.kind === 'service');
  const posts = results.filter((r) => r.kind === 'post');

  const rows: Row[] = [
    { key: 'provider', title: 'Prestataires', items: providers },
    { key: 'service', title: 'Services', items: services },
    { key: 'post', title: 'Publications', items: posts },
  ]
    .filter((s) => s.items.length > 0)
    .flatMap((s) => [
      { type: 'header' as const, title: s.title },
      ...s.items.map((item) => ({ type: 'item' as const, item })),
    ]);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.7 }]}
        >
          <Icon name="ChevronLeft" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.inputWrap}>
          <Icon name="Search" size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Plombier, coiffeuse, maçon…"
            placeholderTextColor={colors.muted}
            autoFocus
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Recherche"
            returnKeyType="search"
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Effacer la recherche"
              onPress={() => setQuery('')}
              hitSlop={10}
            >
              <Icon name="X" size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {isLoading ? (
        <View style={styles.pad}>
          <SkeletonList count={4} height={64} radius={radius.lg} />
        </View>
      ) : isError ? (
        <ErrorView error={error} onRetry={() => void refetch()} />
      ) : !searched ? (
        <EmptyState
          icon="Search"
          title="Que cherchez-vous ?"
          subtitle="Services, prestataires, entreprises, boutiques et publications."
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon="SearchX"
          title="Aucun résultat"
          subtitle={`Rien trouvé pour « ${query.trim()} ». Essayez un autre mot-clé.`}
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(_r, i) => `${i}`}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          renderItem={({ item }) =>
            item.type === 'header' ? (
              <AppText variant="label" weight="800" style={styles.sectionTitle}>
                {item.title}
              </AppText>
            ) : (
              <SearchRow
                item={item.item}
                onPress={() => {
                  if (item.item.kind === 'provider') {
                    router.push({ pathname: '/provider/[id]', params: { id: item.item.id } });
                  } else if (item.item.kind === 'service') {
                    router.push('/(tabs)/services');
                  } else {
                    router.push('/(tabs)/discover');
                  }
                }}
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

function SearchRow({ item, onPress }: { item: PlatformSearchResult; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
    >
      {item.kind === 'provider' ? (
        <Avatar name={item.title} uri={item.meta.avatar_url ?? null} size={44} />
      ) : item.kind === 'post' && item.meta.media_url ? (
        <Image
          source={{ uri: postMediaUrl(item.meta.media_url) }}
          style={styles.thumb}
          contentFit="cover"
        />
      ) : (
        <View style={styles.thumbIcon}>
          <Icon name={item.kind === 'service' ? 'Grid2x2' : 'FileText'} size={20} color={colors.primary} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.rowTitleLine}>
          <AppText variant="body" weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>
            {item.title}
          </AppText>
          {item.kind === 'provider' && item.meta.verified ? (
            <Icon name="BadgeCheck" size={15} color={colors.primary} />
          ) : null}
        </View>
        <AppText variant="small" muted numberOfLines={2}>
          {item.subtitle}
          {item.kind === 'service' && typeof item.meta.base_price === 'number'
            ? ` — dès ${formatXof(item.meta.base_price)}`
            : ''}
        </AppText>
      </View>
      <Icon name="ChevronRight" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  back: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
  },
  input: { flex: 1, color: colors.text, fontSize: 16 },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  sectionTitle: { marginTop: spacing.md, marginBottom: spacing.xs, textTransform: 'uppercase' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  thumb: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.canvas },
  thumbIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
