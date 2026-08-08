import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Stepper } from '@/shared/ui/Stepper';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { useRequestStore } from '@/application/store/request.store';
import { useCreateRequest } from '@/features/request/request.hooks';
import { initiatePayment, type PaymentMethod } from '@/features/payments/payment.service';
import { getErrorMessage } from '@/shared/lib/errors';
import { formatDateTime, formatXof } from '@/shared/lib/format';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const STEPS = ['Service', 'Itinéraire', 'Récap'];

const METHODS: { id: PaymentMethod; label: string; icon: IconName; hint: string }[] = [
  { id: 'cash', label: 'Espèces', icon: 'Banknote', hint: 'À la livraison' },
  { id: 'airtel_money', label: 'Airtel Money', icon: 'Smartphone', hint: 'Mobile money' },
  { id: 'moov_money', label: 'Moov Money', icon: 'Smartphone', hint: 'Mobile money' },
];

export default function Review() {
  const router = useRouter();
  const d = useRequestStore((s) => s.draft);
  const reset = useRequestStore((s) => s.reset);
  const create = useCreateRequest();
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [paymentWarning, setPaymentWarning] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!d.serviceId) {
      Alert.alert('Erreur', 'Sélectionnez une prestation.');
      return;
    }
    if (!d.pickup.trim()) {
      Alert.alert('Erreur', 'Le point de départ est obligatoire.');
      return;
    }
    setSubmitting(true);
    setPaymentWarning(null);
    try {
      const request = await create.mutateAsync({
        service_id: d.serviceId,
        pickup_address: d.pickup,
        dropoff_address: d.dropoff || null,
        notes: d.notes || null,
        scheduled_at: d.scheduledAt,
      });
      if (method && method !== 'cash') {
        try {
          await initiatePayment(request.id, method);
        } catch (e) {
          setPaymentWarning(
            `Demande enregistrée, mais le paiement n'a pas pu être initié (${getErrorMessage(e, 'fournisseur de paiement indisponible')}). Réessayez depuis l'écran Paiements.`,
          );
        }
      }
      reset();
      router.replace('/request/confirmation');
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen keyboard>
      <ScreenHeader title="Récapitulatif" />
      <Stepper steps={STEPS} current={2} />

      {d.serviceName ? (
        <Card>
          <View style={styles.summaryRow}>
            <View style={styles.summaryIcon}>
              <Icon name="PackageCheck" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="caption" muted>
                Prestation
              </AppText>
              <AppText variant="body" weight="700">
                {d.serviceName}
              </AppText>
            </View>
          </View>
        </Card>
      ) : null}

      <Card>
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.success }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" muted>
              Départ
            </AppText>
            <AppText variant="body" weight="700">
              {d.pickup}
            </AppText>
          </View>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" muted>
              Destination
            </AppText>
            <AppText variant="body" weight="700">
              {d.dropoff || 'Non renseignée'}
            </AppText>
          </View>
        </View>
        <View style={styles.routeMeta}>
          <Icon name="CalendarClock" size={15} color={colors.muted} />
          <AppText variant="small" muted>
            {d.scheduledAt ? formatDateTime(d.scheduledAt) : 'Dès que possible'}
          </AppText>
        </View>
      </Card>

      {d.notes ? (
        <Card>
          <AppText variant="caption" muted>
            Instructions
          </AppText>
          <AppText variant="body">{d.notes}</AppText>
        </Card>
      ) : null}

      {d.amount > 0 ? (
        <View style={styles.priceCard}>
          <View style={styles.priceIcon}>
            <Icon name="Coins" size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="small" style={{ color: alpha(colors.text, 0.7) }} weight="600">
              Estimation indicative
            </AppText>
            <AppText variant="caption" muted>
              À partir de — le prix final est fixé par le prestataire.
            </AppText>
          </View>
          <AppText variant="h2" weight="800" style={{ color: colors.primary }}>
            {formatXof(d.amount)}
          </AppText>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <AppText variant="h3" weight="700">
          Paiement
        </AppText>
        <View style={styles.methods}>
          {METHODS.map((m) => {
            const active = method === m.id;
            return (
              <Pressable
                key={m.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={m.label}
                onPress={() => setMethod(m.id)}
                style={({ pressed }) => [
                  styles.method,
                  active && styles.methodActive,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Icon name={m.icon} size={20} color={active ? colors.primary : colors.muted} />
                <View style={{ alignItems: 'center', gap: 1 }}>
                  <AppText
                    variant="small"
                    weight="700"
                    style={{ color: active ? colors.primary : colors.text }}
                  >
                    {m.label}
                  </AppText>
                  <AppText variant="caption" muted>
                    {m.hint}
                  </AppText>
                </View>
                {active ? (
                  <View style={styles.methodCheck}>
                    <Icon name="Check" size={12} color={colors.surface} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <AppText variant="caption" muted>
          L’estimation finale est confirmée par le prestataire. Paiement sécurisé et tracé.
        </AppText>
      </View>

      {paymentWarning ? (
        <View style={styles.warning}>
          <Icon name="TriangleAlert" size={18} color={colors.warning} />
          <AppText variant="small" style={{ color: colors.warning, flex: 1 }}>
            {paymentWarning}
          </AppText>
        </View>
      ) : null}

      <Button
        title="Confirmer la demande"
        icon="CircleCheckBig"
        loading={submitting || create.isPending}
        onPress={submit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 2 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, height: 18, backgroundColor: colors.line, marginLeft: 5 },
  routeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  priceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  priceIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methods: { flexDirection: 'row', gap: spacing.sm },
  method: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    position: 'relative',
  },
  methodActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  methodCheck: {
    position: 'absolute',
    top: -7,
    right: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
