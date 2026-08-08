import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { useProfile, useSignOut } from '@/features/auth/auth.hooks';
import { supabase } from '@/infrastructure/supabase/client';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function Security() {
  const router = useRouter();
  const { profile } = useProfile();
  const signOut = useSignOut();

  const [newPhone, setNewPhone] = useState('');
  const [token, setToken] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function sendCode() {
    setError('');
    if (!newPhone.trim() || newPhone.replace(/\s/g, '').length < 8) {
      setError('Saisissez un numéro valide avec l’indicatif (ex. +227…).');
      return;
    }
    setLoading(true);
    try {
      await supabase.auth.signInWithOtp({ phone: newPhone.trim() });
      setStep('code');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function confirmCode() {
    setError('');
    if (token.trim().length < 4) {
      setError('Saisissez le code reçu par SMS.');
      return;
    }
    setLoading(true);
    try {
      await supabase.auth.updateUser({ phone: newPhone.trim() });
      await supabase.auth.verifyOtp({ phone: newPhone.trim(), token: token.trim(), type: 'phone_change' });
      Alert.alert('Numéro mis à jour', 'Votre numéro de téléphone a bien été changé.');
      setNewPhone('');
      setToken('');
      setStep('phone');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  function onSignOut() {
    Alert.alert('Se déconnecter', 'Voulez-vous vraiment vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Se déconnecter',
        style: 'destructive',
        onPress: () =>
          signOut.mutate(undefined, { onSuccess: () => router.replace('/auth/sign-in') }),
      },
    ]);
  }

  return (
    <Screen>
      <ScreenHeader title="Sécurité" subtitle="Protégez votre compte" />

      <Card style={styles.infoCard}>
        <View style={styles.infoIcon}>
          <Icon name="Smartphone" size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="small" muted>Numéro actuel</AppText>
          <AppText variant="body" style={{ fontWeight: '700' }}>{profile?.phone ?? 'Non renseigné'}</AppText>
        </View>
        <View style={styles.secureChip}>
          <Icon name="ShieldCheck" size={14} color={colors.success} />
          <AppText variant="caption" style={{ color: colors.success, fontWeight: '700' }}>Protégé</AppText>
        </View>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="h3" style={{ fontWeight: '700' }}>Changer de téléphone</AppText>
        {step === 'phone' ? (
          <>
            <Field
              label="Nouveau numéro"
              value={newPhone}
              onChangeText={setNewPhone}
              keyboardType="phone-pad"
              placeholder="+227 …"
              error={error}
              accessibilityLabel="Nouveau numéro de téléphone"
            />
            <Button title="Recevoir un code" icon="MessageCircle" loading={loading} onPress={sendCode} />
          </>
        ) : (
          <>
            <Field
              label="Code de vérification"
              value={token}
              onChangeText={setToken}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="••••••"
              error={error}
              accessibilityLabel="Code de vérification"
            />
            <Button title="Confirmer le changement" icon="ShieldCheck" loading={loading} onPress={confirmCode} />
            <Button title="Annuler" variant="ghost" onPress={() => setStep('phone')} />
          </>
        )}
      </View>

      <Card>
        <View style={styles.infoRow}>
          <Icon name="Lock" size={18} color={colors.muted} />
          <AppText variant="small" muted style={{ flex: 1 }}>
            Votre session est sécurisée et stockée localement de façon chiffrée. Vous recevez un
            code SMS à chaque connexion.
          </AppText>
        </View>
      </Card>

      <Button title="Se déconnecter" icon="LogOut" variant="danger" loading={signOut.isPending} onPress={onSignOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  infoCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  infoIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.primary + '12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.success + '14',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  infoRow: { flexDirection: 'row', gap: spacing.sm },
});
