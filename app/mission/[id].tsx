import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { StatusPill } from '@/shared/ui/StatusPill';
import { Avatar } from '@/shared/ui/Avatar';
import { RatingStars } from '@/shared/ui/RatingStars';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import {
  useCompleteMission,
  useMission,
  useMissionMessages,
  useSendMessage,
  useStartMission,
  useCancelMission,
} from '@/features/missions/mission.hooks';
import { useProfile } from '@/features/auth/auth.hooks';
import { useCreateReview } from '@/features/reviews/review.hooks';
import { useUpdateMissionPosition, useLiveMissionPosition } from '@/features/tracking/tracking.hooks';
import { REQUEST_STATUS_LABELS, REQUEST_STATUS_TONES, MISSION_FLOW } from '@/shared/lib/status';
import { formatDateTime, timeAgo } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

export default function MissionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { profile } = useProfile();
  const missionQuery = useMission(id);
  const messagesQuery = useMissionMessages(id);
  const send = useSendMessage(id);
  const start = useStartMission();
  const complete = useCompleteMission();
  const cancel = useCancelMission();
  const review = useCreateReview();
  const livePosition = useLiveMissionPosition(id);
  const sharePosition = useUpdateMissionPosition(id);

  const [body, setBody] = useState('');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');

  const mission = missionQuery.data;
  const request = mission?.service_requests;
  const provider = mission?.provider_profiles;
  const providerName = provider?.profiles?.full_name;
  const isProvider = profile?.role === 'provider';
  const isCustomer = profile?.role === 'customer';

  if (missionQuery.isLoading) {
    return (
      <Screen>
        <ScreenHeader title="Mission" />
        <LoadingView />
      </Screen>
    );
  }
  if (missionQuery.isError) {
    return (
      <Screen>
        <ScreenHeader title="Mission" />
        <ErrorView error={missionQuery.error} onRetry={missionQuery.refetch} />
      </Screen>
    );
  }
  if (!mission) {
    return (
      <Screen>
        <ScreenHeader title="Mission" />
        <AppText muted>Mission introuvable.</AppText>
      </Screen>
    );
  }

  const status = mission.status;
  const flowIndex = MISSION_FLOW.findIndex((s) => s.key === status);
  const inAction = status === 'assigned' || status === 'in_progress';

  function confirm(action: 'start' | 'complete' | 'cancel') {
    const labels = {
      start: ['Démarrer la mission', 'Confirmer le démarrage de la mission ?'],
      complete: ['Terminer la mission', 'Confirmer la fin de la mission ?'],
      cancel: ['Annuler la mission', 'Annuler définitivement cette mission ?'],
    } as const;
    Alert.alert(labels[action][0], labels[action][1], [
      { text: 'Retour', style: 'cancel' },
      {
        text: labels[action][0],
        style: action === 'cancel' ? 'destructive' : 'default',
        onPress: () => {
          const mutation = action === 'start' ? start : action === 'complete' ? complete : cancel;
          mutation.mutate(id, { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) });
        },
      },
    ]);
  }

  async function submitReview() {
    if (rating < 1) {
      Alert.alert('Note requise', 'Sélectionnez une note entre 1 et 5.');
      return;
    }
    review.mutate(
      { mission_id: id, rating, comment: comment.trim() || null },
      {
        onSuccess: () => {
          setRating(0);
          setComment('');
          Alert.alert('Merci !', 'Votre avis a été enregistré.');
        },
        onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
      },
    );
  }

  function sendMessage() {
    const text = body.trim();
    if (!text) return;
    send.mutate(text, {
      onSuccess: () => setBody(''),
      onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
    });
  }

  // Partage de position : le prestataire envoie sa position actuelle
  function shareCurrentPosition() {
    if (sharePosition.isPending) return;
    // Géolocalisation via expo-location, importé dynamiquement pour garder le
    // bundle léger ; en cas d'échec on reste silencieux avec une alerte claire.
    void (async () => {
      try {
        const Location = await import('expo-location');
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Permission refusée', 'Autorisez la localisation pour partager votre position.');
          return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        sharePosition.mutate(
          {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? null,
          },
          {
            onSuccess: () => Alert.alert('Position partagée', 'Votre position a été envoyée au client.'),
            onError: (e) => Alert.alert('Erreur', getErrorMessage(e)),
          },
        );
      } catch {
        Alert.alert('Indisponible', 'La localisation n’est pas disponible sur cet appareil.');
      }
    })();
  }

  function openDispute() {
    if (!request?.id) return;
    router.push({ pathname: '/dispute/new', params: { requestId: request.id, missionId: id } });
  }

  return (
    <Screen keyboard>
      <ScreenHeader title="Suivi de mission" />

      <View style={styles.statusCard}>
        <View style={styles.statusTop}>
          <AppText variant="h3" weight="800" style={{ color: colors.surface, flex: 1 }}>
            {request?.services?.name ?? 'Mission'}
          </AppText>
          <StatusPill label={REQUEST_STATUS_LABELS[status]} tone={REQUEST_STATUS_TONES[status]} />
        </View>

        {inAction && providerName ? (
          <View style={styles.providerRow}>
            <Avatar name={providerName} size={40} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" style={{ color: alpha(colors.surface, 0.6) }} weight="600">
                {isProvider ? 'Votre client' : 'Votre prestataire'}
              </AppText>
              <AppText variant="body" weight="700" style={{ color: colors.surface }}>
                {isProvider ? profile?.full_name ?? 'Client' : providerName}
              </AppText>
            </View>
            {!isProvider && provider?.rating != null ? (
              <RatingStars value={provider.rating} size={14} />
            ) : null}
          </View>
        ) : (
          <AppText variant="small" style={{ color: alpha(colors.surface, 0.7) }}>
            {isProvider ? `Client : ${profile?.full_name ?? '—'}` : `Prestataire : ${providerName ?? '—'}`}
          </AppText>
        )}
      </View>

      <Card>
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.success }]} />
          <AppText variant="body" weight="700" style={{ flex: 1 }}>
            {request?.pickup_address}
          </AppText>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.routeItem}>
          <View style={[styles.dot, { backgroundColor: colors.danger }]} />
          <AppText variant="body" style={{ flex: 1 }}>
            {request?.dropoff_address ?? 'Sans destination'}
          </AppText>
        </View>
        <View style={styles.routeMeta}>
          <Icon name="CalendarClock" size={15} color={colors.muted} />
          <AppText variant="small" muted>
            {request?.scheduled_at ? formatDateTime(request.scheduled_at) : 'Dès que possible'}
          </AppText>
        </View>
      </Card>

      <Card>
        <AppText variant="h3" weight="700">
          Avancement
        </AppText>
        <View style={styles.timeline}>
          {MISSION_FLOW.map((step, i) => {
            const done = flowIndex >= i && status !== 'cancelled';
            const current = flowIndex === i;
            return (
              <View key={step.key} style={styles.timelineItem}>
                <View style={[styles.timelineDot, done && styles.timelineDotDone]}>
                  {done ? <Icon name="Check" size={12} color={colors.surface} /> : null}
                </View>
                <AppText
                  variant="small"
                  weight={current ? '800' : '500'}
                  style={{ color: current ? colors.text : colors.muted }}
                >
                  {step.label}
                </AppText>
                {i < MISSION_FLOW.length - 1 ? <View style={styles.timelineLine} /> : null}
              </View>
            );
          })}
        </View>
      </Card>

      {/* Suivi temps réel : le prestataire partage, le client consulte */}
      {(status === 'assigned' || status === 'in_progress') && isProvider ? (
        <Card style={styles.trackingCard}>
          <View style={styles.trackingRow}>
            <View style={[styles.trackingIcon, { backgroundColor: colors.primarySoft }]}>
              <Icon name="LocateFixed" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="700">Partager ma position</AppText>
              <AppText variant="small" muted>
                {livePosition.latest
                  ? `Dernier envoi ${timeAgo(livePosition.latest.recorded_at)}`
                  : 'Le client pourra suivre votre progression'}
              </AppText>
            </View>
          </View>
          <Button
            title="Envoyer ma position"
            icon="LocateFixed"
            loading={sharePosition.isPending}
            onPress={shareCurrentPosition}
          />
        </Card>
      ) : null}

      {(status === 'assigned' || status === 'in_progress') && !isProvider && livePosition.latest ? (
        <Card style={styles.trackingCard}>
          <View style={styles.trackingRow}>
            <View style={[styles.trackingIcon, { backgroundColor: colors.success + '14' }]}>
              <Icon name="Navigation" size={20} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="700">Position du prestataire</AppText>
              <AppText variant="small" muted>
                Mise à jour {timeAgo(livePosition.latest.recorded_at)}
              </AppText>
              <AppText variant="caption" muted style={{ marginTop: 2 }}>
                {livePosition.latest.latitude.toFixed(5)}, {livePosition.latest.longitude.toFixed(5)}
              </AppText>
            </View>
          </View>
        </Card>
      ) : null}

      {status === 'completed' && isCustomer ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3" weight="700">
            Noter le prestataire
          </AppText>
          <RatingStars value={rating} onSelect={setRating} size={32} />
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Votre commentaire (optionnel)"
            placeholderTextColor={colors.muted}
            multiline
            style={styles.input}
            accessibilityLabel="Commentaire"
          />
          <Button title="Envoyer mon avis" icon="Star" loading={review.isPending} onPress={submitReview} />
        </Card>
      ) : null}

      {status === 'assigned' && isProvider ? (
        <Button title="Démarrer la mission" icon="Play" loading={start.isPending} onPress={() => confirm('start')} />
      ) : null}
      {status === 'in_progress' && isProvider ? (
        <Button title="Terminer la mission" icon="Flag" variant="success" loading={complete.isPending} onPress={() => confirm('complete')} />
      ) : null}
      {(status === 'assigned' || status === 'in_progress') && isCustomer ? (
        <Button
          title="Annuler la mission"
          icon="Ban"
          variant="danger"
          loading={cancel.isPending}
          onPress={() => confirm('cancel')}
        />
      ) : null}

      {(status === 'completed' || status === 'cancelled') && !isProvider ? (
        <Button title="Signaler un problème" icon="Scale" variant="ghost" onPress={openDispute} />
      ) : null}

      {status !== 'cancelled' ? (
        <>
          <AppText variant="h3" weight="700">
            Messages
          </AppText>
          <Card style={styles.chat}>
            {(messagesQuery.data ?? []).length === 0 ? (
              <AppText variant="small" muted style={{ textAlign: 'center', paddingVertical: spacing.lg }}>
                {inAction
                  ? 'Aucun message. Dites bonjour à votre interlocuteur.'
                  : 'Aucun échange sur cette mission.'}
              </AppText>
            ) : null}
            {(messagesQuery.data ?? []).map((m) => {
              const mine = m.sender_id === profile?.id;
              return (
                <View
                  key={m.id}
                  style={[styles.bubbleWrap, mine ? styles.bubbleMineWrap : styles.bubbleTheirsWrap]}
                >
                  <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
                    <AppText variant="small" style={{ color: mine ? colors.surface : colors.text }}>
                      {m.body}
                    </AppText>
                  </View>
                  <AppText variant="caption" muted>
                    {timeAgo(m.created_at)}
                  </AppText>
                </View>
              );
            })}
          </Card>

          {inAction ? <View style={styles.composer}>
            <TextInput
              value={body}
              onChangeText={setBody}
              placeholder="Écrire un message…"
              placeholderTextColor={colors.muted}
              style={styles.composerInput}
              multiline
              accessibilityLabel="Message"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Envoyer"
              onPress={sendMessage}
              disabled={send.isPending || !body.trim()}
              style={({ pressed }) => [
                styles.sendButton,
                (!body.trim() || send.isPending) && { opacity: 0.5 },
                pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] },
              ]}
            >
              <Icon name="Send" size={20} color={colors.surface} />
            </Pressable>
          </View> : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.xl,
    padding: spacing.xl,
    gap: spacing.md,
    overflow: 'hidden',
  },
  statusTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  providerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  routeItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 2 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, height: 16, backgroundColor: colors.line, marginLeft: 5 },
  routeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  timeline: { marginTop: spacing.md, gap: 0 },
  timelineItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  timelineDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineDotDone: { backgroundColor: colors.success, borderColor: colors.success },
  timelineLine: { width: 2, height: 20, backgroundColor: colors.line, marginLeft: 11 },
  trackingCard: { gap: spacing.md },
  trackingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  trackingIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 60,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    backgroundColor: colors.canvas,
    color: colors.text,
    textAlignVertical: 'top',
  },
  chat: { gap: spacing.md },
  bubbleWrap: { maxWidth: '85%', gap: 2 },
  bubbleMineWrap: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubbleTheirsWrap: { alignSelf: 'flex-start' },
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.canvas, borderBottomLeftRadius: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  composerInput: {
    flex: 1,
    minHeight: 48,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
