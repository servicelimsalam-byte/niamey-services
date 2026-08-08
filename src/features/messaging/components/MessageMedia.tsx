import { memo, useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import type { Message } from '@/infrastructure/supabase/types';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';
import { getCachedMedia, loadDecryptedMedia, retryDecryptedMedia, type MediaCacheEntry } from '../lib/media';

export type { MediaCacheEntry };

export function VoicePlayer({
  url,
  mine,
  duration,
}: {
  url: string;
  mine: boolean;
  duration: number | null;
}) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1);
  const fg = mine ? colors.surface : colors.text;
  const progress = status.duration ? status.currentTime / status.duration : 0;
  const secs = Math.round(status.currentTime || 0);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');
  const total = duration ?? (status.duration ? Math.round(status.duration) : 0);
  const tmm = String(Math.floor(total / 60)).padStart(2, '0');
  const tss = String(total % 60).padStart(2, '0');

  return (
    <View style={styles.voiceRow}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Mettre en pause le message vocal' : 'Écouter le message vocal'}
        onPress={() => {
          if (status.playing) player.pause();
          else player.play();
        }}
        style={[styles.voiceIcon, { backgroundColor: mine ? alpha(colors.surface, 0.18) : alpha(colors.primary, 0.12) }]}
      >
        <Icon name={status.playing ? 'Pause' : 'Play'} size={16} color={mine ? colors.surface : colors.primary} />
      </Pressable>
      <View style={styles.voiceTrackWrap}>
        <View style={styles.voiceTrack}>
          <View
            style={[
              styles.voiceFill,
              { width: `${Math.max(4, Math.min(100, progress * 100))}%`, backgroundColor: mine ? colors.surface : colors.primary },
            ]}
          />
        </View>
        <View style={styles.voiceMeta}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.85 }}>
            {mm}:{ss}
          </AppText>
          <AppText variant="caption" style={{ color: fg, opacity: 0.7 }}>
            / {tmm}:{tss}
          </AppText>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Changer la vitesse de lecture"
            onPress={() => {
              const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
              setSpeed(next);
              player.setPlaybackRate(next);
            }}
            hitSlop={8}
            style={[styles.speedBtn, { backgroundColor: mine ? alpha(colors.surface, 0.18) : alpha(colors.primary, 0.12) }]}
          >
            <AppText variant="caption" weight="800" style={{ color: fg }}>
              {speed}×
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function LoadingMedia({ mine }: { mine: boolean }) {
  const fg = mine ? colors.surface : colors.text;
  return (
    <View style={[styles.mediaState, { backgroundColor: mine ? alpha(colors.surface, 0.14) : alpha(colors.primary, 0.08) }]}>
      <Icon name="Loader" size={18} color={fg} style={{ opacity: 0.8 }} />
      <AppText variant="caption" style={{ color: fg, opacity: 0.75 }}>
        Déchiffrement…
      </AppText>
    </View>
  );
}

function MediaError({ mine, onRetry }: { mine: boolean; onRetry: () => void }) {
  const fg = mine ? colors.surface : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Réessayer le chargement du média"
      onPress={onRetry}
      style={[styles.mediaState, { backgroundColor: mine ? alpha(colors.surface, 0.14) : alpha(colors.primary, 0.08) }]}
    >
      <Icon name="Lock" size={16} color={fg} style={{ opacity: 0.8 }} />
      <AppText variant="caption" style={{ color: fg, opacity: 0.85 }}>
        Média indisponible · Réessayer
      </AppText>
    </Pressable>
  );
}

export const MessageMedia = memo(function MessageMedia({
  message,
  convKey,
  mine,
}: {
  message: Message;
  convKey: Uint8Array | null;
  mine: boolean;
}) {
  const [entry, setEntry] = useState<MediaCacheEntry | undefined>(() => getCachedMedia(message.id));

  const reload = useCallback(() => {
    // Invalide le cache d'abord : un échec mis en cache ne doit pas être
    // rejoué indéfiniment par le bouton « Réessayer ».
    setEntry({ status: 'loading' });
    retryDecryptedMedia(message, convKey)
      .then(setEntry)
      .catch(() => setEntry({ status: 'error' }));
  }, [message, convKey]);

  useEffect(() => {
    let mounted = true;
    // L'état est initialisé depuis le cache ; on ne déclenche un fetch que si
    // le média n'est pas déjà prêt (setState uniquement en callback async).
    const cached = getCachedMedia(message.id);
    if (cached && cached.status !== 'loading') return;
    loadDecryptedMedia(message, convKey)
      .then((e) => {
        if (mounted) setEntry(e);
      })
      .catch(() => {
        if (mounted) setEntry({ status: 'error' });
      });
    return () => {
      mounted = false;
    };
  }, [message, convKey]);

  if (entry?.status === 'loading') return <LoadingMedia mine={mine} />;
  if (entry?.status === 'error') return <MediaError mine={mine} onRetry={reload} />;

  const uri = entry?.status === 'ready' ? entry.uri : null;

  if (message.media_type === 'image') {
    if (!uri) return <MediaError mine={mine} onRetry={reload} />;
    return (
      <View style={styles.mediaWrap}>
        <Image source={{ uri }} style={styles.mediaImage} contentFit="cover" transition={150} />
      </View>
    );
  }

  if (message.media_type === 'voice') {
    if (!uri) return <MediaError mine={mine} onRetry={reload} />;
    return <VoicePlayer url={uri} mine={mine} duration={message.voice_duration} />;
  }

  // Fichier / document : affichage informatif (contenu privé déchiffré localement).
  return (
    <View style={styles.fileRow}>
      <View style={[styles.fileIcon, { backgroundColor: mine ? alpha(colors.surface, 0.18) : alpha(colors.primary, 0.12) }]}>
        <Icon name="FileText" size={18} color={mine ? colors.surface : colors.text} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="small" weight="700" numberOfLines={1} style={{ color: mine ? colors.surface : colors.text }}>
          {message.media_name ?? 'Document'}
        </AppText>
        {message.media_size ? (
          <AppText variant="caption" style={{ color: mine ? colors.surface : colors.text, opacity: 0.7 }}>
            {(message.media_size / 1024).toFixed(0)} Ko
          </AppText>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 200, maxWidth: 250 },
  voiceIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  voiceTrackWrap: { flex: 1, gap: 4 },
  voiceTrack: { height: 4, borderRadius: 2, backgroundColor: alpha(colors.ink, 0.12), overflow: 'hidden' },
  voiceFill: { height: 4, borderRadius: 2 },
  voiceMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  speedBtn: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  mediaWrap: { borderRadius: radius.md, overflow: 'hidden' },
  mediaImage: { width: 200, height: 160, borderRadius: radius.md },
  mediaState: {
    minWidth: 180,
    minHeight: 48,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 180, maxWidth: 250 },
  fileIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
