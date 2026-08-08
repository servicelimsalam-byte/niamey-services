import { memo, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { AppText } from './AppText';
import { Icon } from './Icon';
import type { Message } from '@/infrastructure/supabase/types';
import { timeAgo } from '@/shared/lib/format';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const URL_RE = /(https?:\/\/[^\s<>"']+)/g;
const URL_RE_ISOLATED = /https?:\/\/[^\s<>"']+/i;

export function LinkifyText({
  text,
  style,
}: {
  text: string;
  style?: { color: string };
}) {
  const parts = useMemo(() => text.split(URL_RE), [text]);
  return (
    <AppText variant="small" style={style}>
      {parts.map((part, i) =>
        URL_RE_ISOLATED.test(part) ? (
          <AppText
            key={i}
            variant="small"
            weight="700"
            style={{ color: colors.primary, textDecorationLine: 'underline' }}
            onPress={() => Linking.openURL(part).catch(() => undefined)}
          >
            {part}
          </AppText>
        ) : (
          part
        ),
      )}
    </AppText>
  );
}

function VoicePlayer({ url, mine, duration }: { url: string; mine: boolean; duration: number | null }) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  const [expanded, setExpanded] = useState(false);
  const progress = status.duration ? status.currentTime / status.duration : 0;
  const fg = mine ? colors.surface : colors.text;
  const secs = Math.round(status.currentTime || 0);
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={status.playing ? 'Mettre en pause le message vocal' : 'Écouter le message vocal'}
      onPress={() => {
        if (status.playing) player.pause();
        else player.play();
      }}
      style={styles.voiceRow}
    >
      <View style={[styles.voiceIcon, { backgroundColor: mine ? alpha(colors.surface, 0.18) : alpha(colors.primary, 0.12) }]}>
        <Icon name={status.playing ? 'Pause' : 'Play'} size={16} color={mine ? colors.surface : colors.primary} />
      </View>
      <View style={styles.voiceTrackWrap}>
        <View style={styles.voiceTrack}>
          <View
            style={[
              styles.voiceFill,
              {
                width: `${Math.max(4, Math.min(100, progress * 100))}%`,
                backgroundColor: mine ? colors.surface : colors.primary,
              },
            ]}
          />
        </View>
        <View style={styles.voiceMeta}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.85 }}>
            {mm}:{ss}
          </AppText>
          {!expanded ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Agrandir le message vocal"
              onPress={(e) => {
                e.stopPropagation();
                setExpanded(true);
              }}
              hitSlop={8}
            >
              <Icon name="Maximize2" size={13} color={fg} style={{ opacity: 0.8 }} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

interface MessageBubbleProps {
  message: Message;
  mine: boolean;
  selected?: boolean;
  highlight?: boolean;
  replyingTo?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onReplyPress?: () => void;
  onMediaPress?: () => void;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  mine,
  selected = false,
  highlight = false,
  replyingTo = false,
  onPress,
  onLongPress,
  onReplyPress,
  onMediaPress,
}: MessageBubbleProps) {
  const fg = mine ? colors.surface : colors.text;
  const showEdited = message.edited_at != null;

  function renderContent() {
    if (message.deleted_for_all) {
      return (
        <View style={styles.deletedRow}>
          <Icon name="Ban" size={14} color={fg} style={{ opacity: 0.6 }} />
          <AppText variant="small" style={{ color: fg, opacity: 0.65, fontStyle: 'italic' }}>
            Message supprimé
          </AppText>
        </View>
      );
    }
    if (message.media_type === 'image' && message.media_url) {
      return (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel="Photo envoyée"
          onPress={onMediaPress}
          style={styles.mediaWrap}
        >
          <Image source={{ uri: message.media_url }} style={styles.mediaImage} contentFit="cover" transition={150} />
        </Pressable>
      );
    }
    if (message.media_type === 'voice' && message.media_url) {
      return <VoicePlayer url={message.media_url} mine={mine} duration={message.voice_duration} />;
    }
    if (message.media_type === 'file' && message.media_url) {
      return (
        <Pressable accessibilityRole="button" accessibilityLabel={`Document ${message.media_name ?? ''}`} onPress={onMediaPress}>
          <View style={styles.fileRow}>
            <View style={[styles.fileIcon, { backgroundColor: mine ? alpha(colors.surface, 0.18) : alpha(colors.primary, 0.12) }]}>
              <Icon name="FileText" size={18} color={fg} />
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="small" weight="700" numberOfLines={1} style={{ color: fg }}>
                {message.media_name ?? 'Document'}
              </AppText>
              {message.media_size ? (
                <AppText variant="caption" style={{ color: fg, opacity: 0.7 }}>
                  {(message.media_size / 1024).toFixed(0)} Ko
                </AppText>
              ) : null}
            </View>
          </View>
        </Pressable>
      );
    }
    return (
      <LinkifyText text={message.body ?? ''} style={{ color: fg }} />
    );
  }

  return (
    <View style={[styles.wrap, mine ? styles.wrapMine : styles.wrapTheirs]}>
      {message.reply_to ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voir le message cité"
          onPress={onReplyPress}
          style={[styles.replyPreview, { backgroundColor: mine ? alpha(colors.surface, 0.14) : alpha(colors.primary, 0.08) }]}
        >
          <View style={[styles.replyBar, { backgroundColor: mine ? colors.surface : colors.primary }]} />
          <View style={{ flex: 1 }}>
            <AppText variant="caption" weight="700" numberOfLines={1} style={{ color: fg }}>
              {message.reply_to.sender_id === message.sender_id ? 'Réponse à vous-même' : 'En réponse'}
            </AppText>
            <AppText variant="caption" numberOfLines={1} style={{ color: fg, opacity: 0.75 }}>
              {message.reply_to.media_type
                ? `[${message.reply_to.media_type === 'voice' ? 'Message vocal' : message.reply_to.media_type}]`
                : message.reply_to.body ?? ''}
            </AppText>
          </View>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={replyingTo ? 'Message cité' : message.deleted_for_all ? 'Message supprimé' : `Message : ${message.body ?? 'contenu'}`}
        accessibilityState={{ selected }}
        onPress={onPress}
        onLongPress={onLongPress}
        delayLongPress={280}
        style={[
          styles.bubble,
          mine ? styles.bubbleMine : styles.bubbleTheirs,
          selected && styles.bubbleSelected,
          highlight && styles.bubbleHighlight,
        ]}
      >
        {renderContent()}
        <View style={styles.metaRow}>
          <AppText variant="caption" style={{ color: fg, opacity: 0.65 }}>
            {timeAgo(message.created_at)}
          </AppText>
          {showEdited ? (
            <AppText variant="caption" style={{ color: fg, opacity: 0.65, fontStyle: 'italic' }}>
              modifié
            </AppText>
          ) : null}
          {mine ? (
            <Icon
              name={message.deleted_for_all ? 'Trash2' : 'CheckCheck'}
              size={13}
              color={fg}
              style={{ opacity: 0.7 }}
            />
          ) : null}
        </View>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { maxWidth: '82%', gap: 3 },
  wrapMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  wrapTheirs: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: {
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
  },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.line },
  bubbleSelected: { opacity: 0.7, borderColor: colors.info, borderWidth: 2 },
  bubbleHighlight: { backgroundColor: colors.infoSoft },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end' },
  deletedRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  replyPreview: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.sm,
    maxWidth: '95%',
  },
  replyBar: { width: 3, borderRadius: 2 },
  mediaWrap: { borderRadius: radius.md, overflow: 'hidden' },
  mediaImage: { width: 200, height: 160, borderRadius: radius.md },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 180 },
  fileIcon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 190, maxWidth: 240 },
  voiceIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  voiceTrackWrap: { flex: 1, gap: 4 },
  voiceTrack: { height: 4, borderRadius: 2, backgroundColor: alpha(colors.ink, 0.12), overflow: 'hidden' },
  voiceFill: { height: 4, borderRadius: 2 },
  voiceMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
