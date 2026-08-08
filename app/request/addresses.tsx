import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { Stepper } from '@/shared/ui/Stepper';
import { AppText } from '@/shared/ui/AppText';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Chip } from '@/shared/ui/Chip';
import { useRequestStore } from '@/application/store/request.store';
import { useAddresses } from '@/features/addresses/address.hooks';
import { spacing } from '@/shared/theme/tokens';

const WHEN_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})$/;
const STEPS = ['Service', 'Itinéraire', 'Récap'];

export default function Addresses() {
  const router = useRouter();
  const d = useRequestStore((s) => s.draft);
  const set = useRequestStore((s) => s.set);
  const { data: saved } = useAddresses();

  const [whenLater, setWhenLater] = useState(Boolean(d.scheduledAt));
  const [whenText, setWhenText] = useState(
    d.scheduledAt ? formatWhenInput(d.scheduledAt) : '',
  );
  const [errors, setErrors] = useState<{ pickup?: string; when?: string }>({});

  function onNext() {
    const next: { pickup?: string; when?: string } = {};
    if (!d.pickup.trim()) next.pickup = 'Le point de départ est obligatoire.';
    let scheduledAt: string | null = null;
    if (whenLater) {
      const m = WHEN_PATTERN.exec(whenText.trim());
      if (!m) {
        next.when = 'Format attendu : JJ/MM/AAAA HH:MM';
      } else {
        const date = new Date(
          Number(m[3]),
          Number(m[2]) - 1,
          Number(m[1]),
          Number(m[4]),
          Number(m[5]),
        );
        if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
          next.when = 'Choisissez une date future.';
        } else {
          scheduledAt = date.toISOString();
        }
      }
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    set({ scheduledAt });
    router.push('/request/review');
  }

  return (
    <Screen keyboard>
      <ScreenHeader title="Itinéraire" subtitle={d.serviceName ?? 'Prestation sélectionnée'} />
      <Stepper steps={STEPS} current={1} />

      {saved && saved.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" muted style={{ textTransform: 'uppercase' }} weight="700">
            Adresses enregistrées
          </AppText>
          <View style={styles.chips}>
            {saved.slice(0, 3).map((a) => (
              <Chip
                key={a.id}
                label={a.label}
                icon="MapPin"
                onPress={() => set({ pickup: a.address_text })}
              />
            ))}
          </View>
        </View>
      ) : null}

      <Field
        label="Point de départ"
        value={d.pickup}
        onChangeText={(pickup) => set({ pickup })}
        placeholder="Quartier / repère à Niamey"
        leftIcon="MapPin"
        error={errors.pickup}
        accessibilityLabel="Point de départ"
      />
      <Field
        label="Destination (optionnel)"
        value={d.dropoff}
        onChangeText={(dropoff) => set({ dropoff })}
        placeholder="Quartier / repère à Niamey"
        leftIcon="Navigation"
        accessibilityLabel="Destination"
      />
      <Field
        label="Instructions (optionnel)"
        value={d.notes}
        onChangeText={(notes) => set({ notes })}
        multiline
        numberOfLines={3}
        placeholder="Détails utiles au prestataire (code, étage, colis…)"
        leftIcon="FileText"
        accessibilityLabel="Instructions"
      />

      <View style={{ gap: spacing.sm }}>
        <AppText variant="h3" weight="700">
          Quand ?
        </AppText>
        <View style={styles.chips}>
          <Chip
            label="Dès que possible"
            icon="Zap"
            selected={!whenLater}
            onPress={() => setWhenLater(false)}
          />
          <Chip
            label="Planifier"
            icon="CalendarClock"
            selected={whenLater}
            onPress={() => setWhenLater(true)}
          />
        </View>
        {whenLater ? (
          <Field
            label="Date et heure"
            value={whenText}
            onChangeText={setWhenText}
            placeholder="JJ/MM/AAAA HH:MM"
            keyboardType="numbers-and-punctuation"
            leftIcon="CalendarClock"
            error={errors.when}
            accessibilityLabel="Date et heure planifiées"
          />
        ) : null}
      </View>

      <Button title="Voir le récapitulatif" icon="ArrowRight" onPress={onNext} />
    </Screen>
  );
}

function formatWhenInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
