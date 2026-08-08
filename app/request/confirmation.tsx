import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { colors, spacing } from '@/shared/theme/tokens';

export default function Confirmation() {
  const router = useRouter();
  return (
    <Screen>
      <View style={styles.wrap}>
        <View style={styles.iconWrap}>
          <Icon name="CircleCheckBig" size={56} color={colors.success} />
        </View>
        <AppText variant="title" style={{ textAlign: 'center', fontWeight: '800' }}>
          Demande enregistrée
        </AppText>
        <AppText muted style={{ textAlign: 'center', lineHeight: 22 }}>
          Votre demande est maintenant visible par les prestataires disponibles. Vous serez
          notifié dès qu’une prise en charge sera proposée.
        </AppText>
        <View style={styles.actions}>
          <Button
            title="Voir mes missions"
            icon="ClipboardList"
            onPress={() => router.replace('/(tabs)/missions')}
          />
          <Button
            title="Retour à l'accueil"
            icon="House"
            variant="secondary"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xxxl },
  iconWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: colors.success + '14',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  actions: { width: '100%', gap: spacing.md, marginTop: spacing.lg },
});
