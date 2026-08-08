import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Stepper } from '@/shared/ui/Stepper';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Chip } from '@/shared/ui/Chip';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { ErrorView } from '@/shared/ui/StateView';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { useCategories, useServices } from '@/features/catalog/catalog.hooks';
import { useRequestStore } from '@/application/store/request.store';
import { formatXof } from '@/shared/lib/format';
import { colors, radius, spacing } from '@/shared/theme/tokens';
import { useState } from 'react';

const STEPS = ['Service', 'Itinéraire', 'Récap'];

export default function NewRequest() {
  const router = useRouter();
  const draft = useRequestStore((s) => s.draft);
  const set = useRequestStore((s) => s.set);
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const categoriesQuery = useCategories();
  const servicesQuery = useServices(categoryId ?? undefined);
  const loading = categoriesQuery.isLoading || (categoryId ? servicesQuery.isLoading : false);
  const error = categoriesQuery.error ?? servicesQuery.error;

  function selectService(serviceId: string, serviceName: string) {
    set({ serviceId, serviceName, amount: 0 });
  }

  function continueFlow() {
    if (!draft.serviceId) return;
    router.push('/request/addresses');
  }

  return (
    <Screen>
      <ScreenHeader title="Nouvelle demande" />
      <Stepper steps={STEPS} current={0} />

      {loading ? <SkeletonList count={4} height={72} radius={radius.lg} /> : null}
      {!loading && error ? (
        <ErrorView error={error} onRetry={() => { categoriesQuery.refetch(); servicesQuery.refetch(); }} />
      ) : null}

      {!loading && !error ? (
        <>
          <View style={{ gap: spacing.sm }}>
            <AppText variant="label" muted style={{ textTransform: 'uppercase' }} weight="700">
              Catégorie
            </AppText>
            <View style={styles.chips}>
              {(categoriesQuery.data ?? []).map((cat) => {
                const active = cat.id === categoryId;
                return (
                  <Chip
                    key={cat.id}
                    label={cat.name}
                    icon={(cat.icon as IconName) ?? 'Package'}
                    selected={active}
                    onPress={() => setCategoryId(active ? null : cat.id)}
                  />
                );
              })}
            </View>
          </View>

          <AppText variant="h3" weight="700">
            {categoryId ? 'Prestations' : 'Sélectionnez une catégorie'}
          </AppText>

          {(servicesQuery.data ?? []).map((service) => {
            const selected = draft.serviceId === service.id;
            return (
              <Pressable
                key={service.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={service.name}
                onPress={() => selectService(service.id, service.name)}
                style={({ pressed }) => [
                  styles.service,
                  selected && styles.serviceSelected,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <Icon name="Check" size={14} color={colors.surface} /> : null}
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" weight="700">
                    {service.name}
                  </AppText>
                  <AppText variant="small" muted numberOfLines={1}>
                    {service.description}
                  </AppText>
                </View>
                <View style={styles.priceBadge}>
                  <AppText variant="small" weight="800" style={{ color: colors.primary }}>
                    {formatXof(service.base_price)}
                  </AppText>
                </View>
              </Pressable>
            );
          })}

          {draft.serviceId && draft.serviceName ? (
            <View style={styles.selectedCard}>
              <View style={styles.selectedIcon}>
                <Icon name="PackageCheck" size={18} color={colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="small" style={{ color: colors.success }} weight="700">
                  Prestation sélectionnée
                </AppText>
                <AppText variant="body" weight="700">
                  {draft.serviceName}
                </AppText>
              </View>
            </View>
          ) : null}

          <Button
            title="Continuer"
            icon="ArrowRight"
            disabled={!draft.serviceId}
            onPress={continueFlow}
          />
          {!draft.serviceId ? (
            <AppText variant="caption" muted style={{ textAlign: 'center' }}>
              Choisissez une prestation pour continuer.
            </AppText>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  service: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  serviceSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  priceBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.successSoft,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.success + '44',
    padding: spacing.md,
  },
  selectedIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
