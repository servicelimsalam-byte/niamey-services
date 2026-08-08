import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { StatusPill } from '@/shared/ui/StatusPill';
import type { Mission } from '@/infrastructure/supabase/types';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES } from '@/shared/lib/status';
import { formatXof } from '@/shared/lib/format';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

/**
 * Panneau compact et interactif de la mission liée à la conversation.
 * Toujours visible au-dessus de la liste des messages : service, statut,
 * trajet résumé, montant et accès au détail.
 */
export const StickyMissionCard = memo(function StickyMissionCard({
  mission,
  onPress,
}: {
  mission: Mission;
  onPress: () => void;
}) {
  const request = mission.service_requests;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voir le détail de la mission"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
    >
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="small" weight="800" numberOfLines={1} style={{ color: colors.surface }}>
            {request?.services?.name ?? 'Mission'}
          </AppText>
          <AppText variant="caption" numberOfLines={1} style={{ color: alpha(colors.surface, 0.75) }}>
            {request?.pickup_address} → {request?.dropoff_address ?? '—'}
          </AppText>
        </View>
        <StatusPill label={REQUEST_STATUS_LABELS[mission.status]} tone={REQUEST_STATUS_TONES[mission.status]} />
      </View>
      <View style={styles.meta}>
        <Icon name="CalendarClock" size={13} color={alpha(colors.surface, 0.8)} />
        <AppText variant="caption" numberOfLines={1} style={{ color: alpha(colors.surface, 0.8), flex: 1 }}>
          {request?.quoted_amount ? formatXof(request.quoted_amount) : 'Prix convenu'} ·{' '}
          {mission.status === 'in_progress' ? 'En cours' : 'En attente'}
        </AppText>
        <AppText variant="caption" weight="700" style={{ color: colors.surface }}>
          Voir la mission
        </AppText>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    shadowColor: '#0B1220',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: alpha(colors.surface, 0.15),
  },
});
