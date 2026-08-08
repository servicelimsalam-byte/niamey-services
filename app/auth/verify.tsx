import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { signIn, verifyOtp } from '@/features/auth/auth.service';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

export default function Verify() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [token, setToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function submit(code?: string) {
    if (submitting.current) return;
    const value = (code ?? token).trim();
    setError('');
    if (value.length < 4) {
      setError('Saisissez le code reçu par SMS.');
      return;
    }
    submitting.current = true;
    setLoading(true);
    try {
      await verifyOtp(phone, value);
      router.replace('/(tabs)');
    } catch (e) {
      setError(getErrorMessage(e, 'Code invalide ou expiré.'));
      submitting.current = false;
    } finally {
      setLoading(false);
    }
  }

  // Envoi automatique dès que les 6 chiffres sont saisis (différé pour ne pas
  // déclencher d'état pendant l'effet).
  useEffect(() => {
    if (token.trim().length !== 6 || loading) return;
    const t = setTimeout(() => {
      void submit(token);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, loading]);

  async function resend() {
    setLoading(true);
    setError('');
    try {
      await signIn(phone);
      Alert.alert('Code renvoyé', 'Vérifiez vos messages SMS.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen keyboard>
      <View style={styles.brand}>
        <View style={styles.iconWrap}>
          <Icon name="MessageSquareText" size={28} color={colors.primary} />
        </View>
        <AppText variant="title" weight="800">
          Vérification
        </AppText>
        <AppText muted style={{ textAlign: 'center' }}>
          Entrez le code à 6 chiffres envoyé au {phone ?? 'votre numéro'}.
        </AppText>
      </View>

      <View style={styles.otpBox}>
        <Icon name="ShieldCheck" size={20} color={colors.primary} />
        <TextInput
          value={token}
          onChangeText={(t) => {
            setToken(t.replace(/\D/g, '').slice(0, 6));
            if (error) setError('');
          }}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="••••••"
          placeholderTextColor={colors.muted}
          style={styles.otpInput}
          accessibilityLabel="Code de vérification"
          autoFocus
        />
      </View>

      <Button
        title="Vérifier"
        icon="ShieldCheck"
        loading={loading}
        onPress={() => submit()}
        disabled={token.trim().length < 4}
      />

      <Button title="Renvoyer le code" variant="ghost" disabled={loading} onPress={resend} />

      {error ? (
        <View style={styles.errorBox}>
          <Icon name="TriangleAlert" size={16} color={colors.danger} />
          <AppText variant="small" style={{ color: colors.danger, flex: 1 }}>
            {error}
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.huge, marginBottom: spacing.xl },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  otpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  otpInput: {
    flex: 1,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 10,
    color: colors.text,
    textAlign: 'center',
    paddingVertical: spacing.xs,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
