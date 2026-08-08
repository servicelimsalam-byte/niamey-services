import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useCategoryBySlug, useServicesByCategorySlug } from '@/features/catalog/catalog.hooks';
import { useRequestStore } from '@/application/store/request.store';
import { estimatePrice } from '@/features/pricing/pricing.service';
import { formatXof } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function ServiceScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const setDraft = useRequestStore((s) => s.set);

  const categoryQuery = useCategoryBySlug(slug);
  const servicesQuery = useServicesByCategorySlug(slug);
  const loading = categoryQuery.isLoading || servicesQuery.isLoading;
  const error = categoryQuery.error ?? servicesQuery.error;
  const category = categoryQuery.data;
  const services = servicesQuery.data ?? [];

  function startRequest(serviceId: string, serviceName: string, basePrice: number) {
    setDraft({ serviceId, serviceName, amount: estimatePrice(basePrice) });
    router.push('/request/new');
  }

  return (
    <Screen>
      <ScreenHeader title="Service" />
      {loading ? <SkeletonList count={4} height={130} radius={radius.lg} /> : null}
      {!loading && error ? (
        <ErrorView error={error} onRetry={() => { categoryQuery.refetch(); servicesQuery.refetch(); }} />
      ) : null}

      {!loading && !error && category ? (
        <>
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Icon name={(category.icon as IconName) ?? 'Package'} size={34} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="title" weight="800">
                {category.name}
              </AppText>
              <AppText variant="small" muted>
                {category.description ?? 'Service local opéré par des prestataires vérifiés.'}
              </AppText>
            </View>
          </View>

          <View style={{ gap: spacing.md }}>
            {services.length === 0 ? (
              <EmptyState
                icon="PackageOpen"
                title="Aucune prestation"
                subtitle="Les prestations de cette catégorie arrivent bientôt."
              />
            ) : null}
            {services.map((service) => (
              <Card key={service.id}>
                <View style={styles.serviceRow}>
                  <View style={styles.serviceIcon}>
                    <Icon name="BadgeCheck" size={18} color={colors.success} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="body" weight="700">
                      {service.name}
                    </AppText>
                    <AppText variant="small" muted>
                      {service.description}
                    </AppText>
                  </View>
                </View>
                <View style={styles.serviceBottom}>
                  <View style={styles.priceWrap}>
                    <AppText variant="caption" muted>
                      À partir de
                    </AppText>
                    <AppText variant="h3" weight="800" style={{ color: colors.primary }}>
                      {formatXof(service.base_price)}
                    </AppText>
                  </View>
                  <Button
                    title="Choisir"
                    icon="Plus"
                    onPress={() => startRequest(service.id, service.name, service.base_price)}
                  />
                </View>
              </Card>
            ))}
          </View>

          <View style={styles.howCard}>
            <View style={styles.howIcon}>
              <Icon name="Lightbulb" size={20} color={colors.warning} />
            </View>
            <AppText variant="small" muted style={{ flex: 1 }}>
              Le prix affiché est une base indicative. L’estimation finale est confirmée par le
              prestataire avant le départ.
            </AppText>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.xl,
    padding: spacing.lg,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  serviceIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.successSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  serviceBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
  },
  priceWrap: { gap: 1 },
  howCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  howIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
