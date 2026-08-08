import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useCategories } from '@/features/catalog/catalog.hooks';
import { useSearchCatalog } from '@/features/search/search.hooks';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function ServicesScreen() {
  const router = useRouter();
  const { data, isLoading, isError, error, refetch } = useCategories();
  const search = useSearchCatalog();
  const [query, setQuery] = useState('');

  async function runSearch() {
    // On laisse l'utilisateur choisir dans la liste de résultats affichée.
    await search.search(query);
  }

  function openResult(item: { kind: string; id: string; slug: string | null; title: string }) {
    if (item.kind === 'service') {
      // L'utilisateur choisit la catégorie puis le service dans le parcours
      router.push('/request/new');
    } else if (item.kind === 'category' && item.slug) {
      router.push({ pathname: '/service/[slug]', params: { slug: item.slug } });
    }
    void item.id;
  }

  return (
    <Screen keyboard>
      <View style={{ gap: 4 }}>
        <AppText variant="title">Services</AppText>
        <AppText muted>
          Transport, courrier, déménagement, courses et prestations locales.
        </AppText>
      </View>

      <View style={styles.searchWrap}>
        <Icon name="Search" size={18} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            if (!t.trim()) search.reset();
          }}
          placeholder="Rechercher un service, une catégorie…"
          placeholderTextColor={colors.muted}
          returnKeyType="search"
          onSubmitEditing={runSearch}
          style={styles.searchInput}
          accessibilityLabel="Recherche de services"
        />
        {query.trim() ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rechercher"
            onPress={runSearch}
            hitSlop={8}
            style={styles.searchBtn}
          >
            <Icon name="ArrowRight" size={18} color={colors.surface} />
          </Pressable>
        ) : null}
      </View>

      {search.searched ? (
        search.loading ? (
          <SkeletonList count={3} height={60} radius={radius.lg} />
        ) : search.results.length === 0 ? (
          <EmptyState
            icon="SearchX"
            title="Aucun résultat"
            subtitle={`Rien ne correspond à « ${query} ». Essayez un autre terme.`}
          />
        ) : (
          <>
            <AppText variant="label" muted style={{ textTransform: 'uppercase' }} weight="700">
              Résultats ({search.results.length})
            </AppText>
            {search.results.map((r) => (
              <Pressable
                key={`${r.kind}-${r.id}`}
                accessibilityRole="button"
                accessibilityLabel={r.title}
                onPress={() => openResult(r)}
                style={({ pressed }) => [styles.resultCard, pressed && { opacity: 0.75 }]}
              >
                <View style={styles.resultIcon}>
                  <Icon
                    name={r.kind === 'provider' ? 'UserRound' : r.kind === 'category' ? 'LayoutGrid' : 'Package'}
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <AppText variant="body" weight="700" numberOfLines={1}>{r.title}</AppText>
                  <AppText variant="caption" muted numberOfLines={1}>{r.subtitle}</AppText>
                </View>
                <Icon name="ChevronRight" size={16} color={colors.muted} />
              </Pressable>
            ))}
          </>
        )
      ) : (
        <>
          {isLoading ? <SkeletonList count={5} height={76} radius={radius.lg} /> : null}
          {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
          {!isLoading && !isError && data?.length === 0 ? (
            <EmptyState
              icon="PackageOpen"
              title="Aucun service disponible"
              subtitle="Les catégories de services seront disponibles prochainement."
            />
          ) : null}

          {(data ?? []).map((cat) => (
            <Pressable
              key={cat.id}
              accessibilityRole="button"
              accessibilityLabel={cat.name}
              onPress={() => router.push(`/service/${cat.slug}`)}
              style={({ pressed }) => [
                styles.card,
                pressed && { opacity: 0.75, transform: [{ scale: 0.99 }] },
              ]}
            >
              <View style={styles.iconWrap}>
                <Icon name={(cat.icon as IconName) ?? 'Package'} size={26} color={colors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="h3" weight="700">
                  {cat.name}
                </AppText>
                {cat.description ? (
                  <AppText variant="small" muted numberOfLines={2}>
                    {cat.description}
                  </AppText>
                ) : null}
              </View>
              <View style={styles.chevron}>
                <Icon name="ChevronRight" size={18} color={colors.muted} />
              </View>
            </Pressable>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    paddingVertical: spacing.md,
    color: colors.text,
  },
  searchBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
