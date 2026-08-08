import { memo, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { AppText } from '@/shared/ui/AppText';
import { Icon } from '@/shared/ui/Icon';
import { getErrorMessage } from '@/shared/lib/errors';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';
import type { ComposerState } from '../hooks/useComposer';

interface ComposerProps {
  composer: ComposerState;
  voiceEnabled: boolean;
  mediaEnabled: boolean;
  editing: boolean;
  replyingTo: string | null;
  replyingLabel: string | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onCancelMedia: () => void;
}

/**
 * Barre de composition : texte + photo + micro (vocal chiffré).
 * Le brouillon est transmis au hook parent ; l'envoi est chiffré de bout en
 * bout (texte AES-GCM, médias à clé de fichier enveloppée).
 */
export const Composer = memo(function Composer({
  composer,
  voiceEnabled,
  mediaEnabled,
  editing,
  replyingTo,
  replyingLabel,
  onCancelReply,
  onCancelEdit,
  onCancelMedia,
}: ComposerProps) {
  const insets = useSafeAreaInsets();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [recordStart, setRecordStart] = useState(0);
  const [elapsed, setElapsed] = useState(0);

  const startRecording = async () => {
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission refusée', 'Autorisez le microphone pour envoyer des messages vocaux.');
        return;
      }
      await recorder.prepareToRecordAsync();
      await recorder.record();
      setRecording(true);
      setRecordStart(Date.now());
      setElapsed(0);
    } catch (e) {
      Alert.alert('Erreur', getErrorMessage(e));
    }
  };

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - recordStart) / 1000)), 500);
    return () => clearInterval(t);
  }, [recording, recordStart]);

  const stopRecording = async () => {
    if (!recording) return;
    try {
      await recorder.stop();
      const uri = recorder.uri;
      const duration = (Date.now() - recordStart) / 1000;
      setRecording(false);
      if (!uri || duration < 0.5) return;
      await composer.sendVoice(uri, duration);
    } catch (e) {
      setRecording(false);
      Alert.alert('Erreur', getErrorMessage(e));
    }
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(elapsed % 60).padStart(2, '0');
  const sending = composer.sending;

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {replyingTo && !editing ? (
        <View style={styles.attachBar}>
          <View style={styles.attachBarText}>
            <AppText variant="caption" weight="700">
              Réponse à
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {replyingLabel ?? '[Média]'}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Annuler la réponse" onPress={onCancelReply} hitSlop={8}>
            <Icon name="X" size={16} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
      {editing ? (
        <View style={styles.attachBar}>
          <View style={styles.attachBarText}>
            <AppText variant="caption" weight="700" style={{ color: colors.info }}>
              Modification (15 min)
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Annuler la modification" onPress={onCancelEdit} hitSlop={8}>
            <Icon name="X" size={16} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
      {composer.pendingMedia ? (
        <View style={styles.attachBar}>
          <View style={styles.attachBarText}>
            <AppText variant="caption" weight="700">
              Photo prête
            </AppText>
            <AppText variant="caption" muted numberOfLines={1}>
              {composer.pendingMedia.name}
            </AppText>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Retirer la photo" onPress={onCancelMedia} hitSlop={8}>
            <Icon name="X" size={16} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
      {recording ? (
        <View style={styles.recordingBar}>
          <View style={styles.recDot} />
          <AppText variant="label" weight="700" style={{ color: colors.danger }}>
            {mm}:{ss}
          </AppText>
          <AppText variant="caption" muted style={{ flex: 1 }}>
            Appuyez pour envoyer — le message sera chiffré
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Annuler l'enregistrement"
            onPress={async () => {
              setRecording(false);
              try {
                await recorder.stop();
              } catch {
                // abandon silencieux
              }
            }}
            style={styles.iconBtnSmall}
          >
            <Icon name="X" size={18} color={colors.muted} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Envoyer le message vocal"
            onPress={stopRecording}
            style={styles.recSend}
          >
            <Icon name="Send" size={18} color={colors.surface} />
          </Pressable>
        </View>
      ) : (
        <>
          {mediaEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ajouter une photo"
              onPress={composer.pickImage}
              style={styles.iconBtn}
            >
              <Icon name="ImagePlus" size={22} color={colors.primary} />
            </Pressable>
          ) : null}
          <TextInput
            value={composer.draft}
            onChangeText={composer.setDraft}
            placeholder="Écrire un message…"
            placeholderTextColor={colors.muted}
            multiline
            style={styles.input}
            accessibilityLabel="Message"
            editable={!sending}
          />
          {composer.canSend ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Envoyer"
              onPress={composer.handleSend}
              disabled={sending}
              style={({ pressed }) => [styles.sendBtn, sending && { opacity: 0.5 }, pressed && { opacity: 0.8 }]}
            >
              {sending ? <Icon name="Loader" size={20} color={colors.surface} /> : <Icon name="Send" size={20} color={colors.surface} />}
            </Pressable>
          ) : voiceEnabled ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enregistrer un message vocal"
              onPress={startRecording}
              style={({ pressed }) => [styles.sendBtn, styles.micBtn, pressed && { opacity: 0.8 }]}
            >
              <Icon name="Mic" size={20} color={colors.surface} />
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.surface,
    paddingTop: spacing.sm,
  },
  attachBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  attachBarText: { flex: 1, gap: 1 },
  recordingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
  },
  recDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  recSend: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  iconBtnSmall: { width: 36, height: 36, borderRadius: 10, backgroundColor: alpha(colors.muted, 0.1), alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.canvas,
    color: colors.text,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  micBtn: { backgroundColor: colors.danger },
});
