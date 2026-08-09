import { useState } from 'react';
import { Image } from 'expo-image';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Chip } from '@/shared/ui/Chip';
import { Field } from '@/shared/ui/Field';
import { EmptyState } from '@/shared/ui/EmptyState';
import { Icon } from '@/shared/ui/Icon';
import { useProfile } from '@/features/auth/auth.hooks';
import { useCreatePost } from '@/features/feed/feed.hooks';
import { POST_MEDIA_MAX_BYTES, uploadPostMedia } from '@/features/feed/feed.service';
import { listServices } from '@/features/catalog/catalog.service';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';
import type { PostKind } from '@/infrastructure/supabase/types';

const KINDS: { key: PostKind; label: string }[] = [
  { key: 'post', label: 'Publication' },
  { key: 'work', label: 'Réalisation' },
  { key: 'before_after', label: 'Avant / Après' },
  { key: 'product', label: 'Produit' },
  { key: 'offer', label: 'Offre' },
];

export default function PublishScreen() {
  const router = useRouter();
  const { profile } = useProfile();
  const create = useCreatePost();
  const services = useQuery({ queryKey: ['services'], queryFn: () => listServices() });

  const [kind, setKind] = useState<PostKind>('post');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [location, setLocation] = useState('');
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [photo, setPhoto] = useState<{ uri: string; size: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  if (!profile) {
    return (
      <Screen scroll={false}>
        <EmptyState
          icon="PenSquare"
          title="Connectez-vous pour publier"
          subtitle="Créez un compte pour partager vos réalisations et développer votre réputation."
          actionLabel="Se connecter"
          onAction={() => router.push('/auth/sign-in')}
        />
      </Screen>
    );
  }

  async function pickPhoto() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission requise', 'Autorisez l’accès aux photos pour publier un média.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPhoto({ uri: asset.uri, size: asset.fileSize ?? 0 });
      setErrors((prev) => ({ ...prev, photo: '' }));
    } catch {
      Alert.alert('Erreur', 'Impossible d’ouvrir la galerie.');
    }
  }

  async function submit() {
    if (submitting) return; // anti double-clic (upload compris)
    const e: Record<string, string> = {};
    if (body.trim().length < 10) e.body = 'Décrivez votre publication (10 caractères minimum).';
    if (photo && photo.size > POST_MEDIA_MAX_BYTES) e.photo = 'Image trop lourde (10 Mo maximum).';
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    setSubmitting(true);
    try {
      const mediaPath = photo ? await uploadPostMedia(photo.uri) : null;
      await create.mutateAsync({
        kind,
        title: title.trim() || null,
        body,
        mediaPath,
        serviceId,
        location: location.trim() || null,
      });
      setSubmitting(false);
      setTitle('');
      setBody('');
      setLocation('');
      setPhoto(null);
      setServiceId(null);
      setKind('post');
      Alert.alert('Publication en ligne', 'Votre publication est maintenant visible dans le fil.', [
        { text: 'Voir le fil', onPress: () => router.push('/(tabs)/discover') },
      ]);
    } catch (err) {
      setSubmitting(false);
      Alert.alert('Erreur', getErrorMessage(err));
    }
  }

  return (
    <Screen keyboard>
      <AppText variant="title">Publier</AppText>
      <AppText muted>Partagez une réalisation, un produit ou une offre avec votre communauté.</AppText>

      <View style={{ gap: 6 }}>
        <AppText variant="label" weight="600">Type de publication</AppText>
        <View style={styles.chips}>
          {KINDS.map((k) => (
            <Chip key={k.key} label={k.label} selected={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </View>
      </View>

      <Field
        label="Titre (optionnel)"
        value={title}
        onChangeText={setTitle}
        placeholder="Ex : Salon de coiffure à Niamey V"
        maxLength={160}
      />

      <Field
        label="Description"
        value={body}
        onChangeText={setBody}
        placeholder="Décrivez votre travail, votre offre, vos tarifs…"
        multiline
        error={errors.body}
      />

      <View style={{ gap: 6 }}>
        <AppText variant="label" weight="600">Média</AppText>
        {photo ? (
          <View style={styles.photoPreview}>
            <Image source={{ uri: photo.uri }} style={styles.photo} contentFit="cover" transition={150} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retirer la photo"
              onPress={() => setPhoto(null)}
              style={styles.removeBtn}
            >
              <Icon name="X" size={16} color={colors.surface} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ajouter une photo"
            onPress={() => void pickPhoto()}
            style={({ pressed }) => [styles.photoAdd, pressed && { opacity: 0.75 }]}
          >
            <Icon name="ImagePlus" size={26} color={colors.primary} />
            <AppText variant="small" muted>Ajouter une photo</AppText>
          </Pressable>
        )}
        {errors.photo ? (
          <AppText variant="caption" style={{ color: colors.danger }}>{errors.photo}</AppText>
        ) : null}
      </View>

      <View style={{ gap: 6 }}>
        <AppText variant="label" weight="600">Service associé (optionnel)</AppText>
        <View style={styles.chips}>
          {(services.data ?? []).slice(0, 12).map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={serviceId === s.id}
              onPress={() => setServiceId(serviceId === s.id ? null : s.id)}
            />
          ))}
        </View>
      </View>

      <Field
        label="Lieu (optionnel)"
        value={location}
        onChangeText={setLocation}
        placeholder="Ex : Gamkalley, Niamey"
        maxLength={120}
      />

      <Button
        title="Publier"
        icon="Send"
        loading={submitting || create.isPending}
        disabled={submitting || create.isPending}
        onPress={() => void submit()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photoAdd: {
    minHeight: 120,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  photoPreview: { position: 'relative' },
  photo: { width: '100%', aspectRatio: 16 / 10, borderRadius: radius.lg },
  removeBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
