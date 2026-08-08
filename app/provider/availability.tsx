import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Chip } from '@/shared/ui/Chip';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import {
  useProviderProfile,
  useSetAvailability,
  useUpdateProviderInfo,
} from '@/features/providers/provider.hooks';
import {
  useDeleteSlot,
  useMySlots,
  useUpsertSlot,
} from '@/features/scheduling/scheduling.hooks';
import { DAYS, parseMinuteInput, slotLabel } from '@/features/scheduling/scheduling.service';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, spacing } from '@/shared/theme/tokens';

export default function Availability() {
  const query = useProviderProfile();
  const toggle = useSetAvailability();
  const update = useUpdateProviderInfo();
  const slotsQuery = useMySlots();
  const upsertSlot = useUpsertSlot();
  const deleteSlot = useDeleteSlot();

  const [vehicleType, setVehicleType] = useState(query.data?.vehicle_type ?? '');
  const [radiusKm, setRadiusKm] = useState(
    query.data?.service_radius_km ? String(query.data.service_radius_km) : '',
  );
  const [error, setError] = useState('');

  // Formulaire créneau
  const [slotDay, setSlotDay] = useState(1);
  const [slotStart, setSlotStart] = useState('08h00');
  const [slotEnd, setSlotEnd] = useState('18h00');
  const [slotError, setSlotError] = useState('');

  if (query.isLoading) {
    return (
      <Screen>
        <ScreenHeader title="Disponibilité" />
        <LoadingView />
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Screen>
        <ScreenHeader title="Disponibilité" />
        <ErrorView error={query.error} onRetry={query.refetch} />
      </Screen>
    );
  }

  const provider = query.data;

  function save() {
    setError('');
    const radius = Number(radiusKm.replace(',', '.'));
    if (radiusKm.trim() && (!Number.isFinite(radius) || radius <= 0 || radius > 500)) {
      setError('Le rayon doit être compris entre 1 et 500 km.');
      return;
    }
    update.mutate(
      {
        vehicle_type: vehicleType.trim() || null,
        service_radius_km: radiusKm.trim() ? radius : null,
      },
      {
        onSuccess: () => Alert.alert('Enregistré', 'Votre disponibilité a été mise à jour.'),
        onError: (e) => setError(getErrorMessage(e)),
      },
    );
  }

  function addSlot() {
    setSlotError('');
    const start = parseMinuteInput(slotStart);
    const end = parseMinuteInput(slotEnd);
    if (start === null || end === null) {
      setSlotError('Heures au format HHhMM (ex. 08h00, 09:30).');
      return;
    }
    if (end <= start) {
      setSlotError('L’heure de fin doit être après l’heure de début.');
      return;
    }
    upsertSlot.mutate(
      { day: slotDay, startMinute: start, endMinute: end },
      {
        onSuccess: () => {
          setSlotError('');
        },
        onError: (e) => setSlotError(getErrorMessage(e)),
      },
    );
  }

  function toggleSlot(slot: { id: string; day_of_week: number; start_minute: number; end_minute: number; active: boolean }) {
    upsertSlot.mutate({
      slotId: slot.id,
      day: slot.day_of_week,
      startMinute: slot.start_minute,
      endMinute: slot.end_minute,
      active: !slot.active,
    });
  }

  return (
    <Screen>
      <ScreenHeader title="Disponibilité" subtitle="Contrôlez votre visibilité" />

      <Card style={styles.toggleCard}>
        <View style={{ flex: 1 }}>
          <AppText variant="body" style={{ fontWeight: '700' }}>Disponible pour les missions</AppText>
          <AppText variant="small" muted>
            {provider.available
              ? 'Vous êtes visible par les clients'
              : "Vous n'êtes pas visible actuellement"}
          </AppText>
        </View>
        <Switch
          accessibilityLabel="Disponibilité"
          value={provider.available}
          onValueChange={(v) => toggle.mutate(v, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) })}
          disabled={toggle.isPending}
          trackColor={{ true: colors.success }}
          thumbColor={colors.surface}
        />
      </Card>

      <View style={{ gap: spacing.md }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Profil d’intervention</AppText>
        <Field
          label="Type de véhicule"
          value={vehicleType}
          onChangeText={setVehicleType}
          placeholder="Ex. : moto, berline, camionnette"
          accessibilityLabel="Type de véhicule"
        />
        <Field
          label="Rayon d'intervention (km)"
          value={radiusKm}
          onChangeText={setRadiusKm}
          keyboardType="decimal-pad"
          placeholder="Ex. : 15"
          error={error}
          accessibilityLabel="Rayon d'intervention"
        />
        <Button title="Enregistrer" icon="Check" loading={update.isPending} onPress={save} />
      </View>

      <AppText variant="h3" style={{ fontWeight: '700' }}>Créneaux hebdomadaires</AppText>
      <AppText variant="small" muted>
        Définissez vos heures d’intervention pour chaque jour de la semaine.
      </AppText>

      <Card style={{ gap: spacing.sm }}>
        <View style={styles.dayChips}>
          {DAYS.map((day, i) => (
            <Chip
              key={day}
              label={day.slice(0, 3)}
              selected={slotDay === i}
              onPress={() => setSlotDay(i)}
            />
          ))}
        </View>
        <View style={styles.slotRow}>
          <View style={{ flex: 1 }}>
            <Field
              label="Début"
              value={slotStart}
              onChangeText={setSlotStart}
              placeholder="08h00"
              accessibilityLabel="Heure de début"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Field
              label="Fin"
              value={slotEnd}
              onChangeText={setSlotEnd}
              placeholder="18h00"
              accessibilityLabel="Heure de fin"
            />
          </View>
        </View>
        {slotError ? (
          <AppText variant="small" style={{ color: colors.danger }}>{slotError}</AppText>
        ) : null}
        <Button title="Ajouter le créneau" icon="CalendarPlus" loading={upsertSlot.isPending} onPress={addSlot} />
      </Card>

      {slotsQuery.isLoading ? <LoadingView /> : null}
      {slotsQuery.isError ? <ErrorView error={slotsQuery.error} onRetry={slotsQuery.refetch} /> : null}
      {!slotsQuery.isLoading && !slotsQuery.isError && (slotsQuery.data ?? []).length === 0 ? (
        <EmptyState
          icon="CalendarClock"
          title="Aucun créneau"
          subtitle="Ajoutez vos plages horaires pour préciser votre disponibilité."
        />
      ) : null}

      {(slotsQuery.data ?? []).map((slot) => (
        <Card key={slot.id} style={styles.slotCard}>
          <View style={[styles.slotIcon, { backgroundColor: slot.active ? colors.primarySoft : colors.canvas }]}>
            <Icon
              name={slot.active ? 'CalendarCheck2' : 'CalendarOff'}
              size={18}
              color={slot.active ? colors.primary : colors.muted}
            />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="body" weight="700">{slotLabel(slot)}</AppText>
            <AppText variant="caption" muted>
              {slot.active ? 'Actif' : 'Inactif'} · {DAYS[slot.day_of_week] ?? '—'}
            </AppText>
          </View>
          <View style={styles.slotActions}>
            <Chip
              label={slot.active ? 'Actif' : 'Inactif'}
              selected={slot.active}
              onPress={() => toggleSlot(slot)}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Supprimer le créneau"
              disabled={deleteSlot.isPending}
              onPress={() =>
                Alert.alert('Supprimer le créneau', slotLabel(slot), [
                  { text: 'Annuler', style: 'cancel' },
                  { text: 'Supprimer', style: 'destructive', onPress: () => deleteSlot.mutate(slot.id) },
                ])
              }
              style={({ pressed }) => [
                styles.deleteBtn,
                pressed && { opacity: 0.6 },
                deleteSlot.isPending && { opacity: 0.4 },
              ]}
            >
              <Icon name="Trash2" size={18} color={colors.danger} />
            </Pressable>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  toggleCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  slotRow: { flexDirection: 'row', gap: spacing.md },
  slotCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  slotIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.danger + '10',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
