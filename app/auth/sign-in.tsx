import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Field } from '@/shared/ui/Field';
import { Button } from '@/shared/ui/Button';
import { Icon, type IconName } from '@/shared/ui/Icon';
import { signIn, signInWithPassword, signUpWithPassword } from '@/features/auth/auth.service';
import { getErrorMessage } from '@/shared/lib/errors';
import { colors, radius, spacing } from '@/shared/theme/tokens';

const ASSURANCES: { icon: IconName; label: string }[] = [
  { icon: 'Radio', label: 'Suivi en temps réel' },
  { icon: 'ShieldCheck', label: 'Prestataires vérifiés' },
  { icon: 'LockKeyhole', label: 'Paiement sécurisé' },
];

type Mode = 'signin' | 'signup';

export default function SignIn() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function validate(): boolean {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 13) {
      setError('Saisissez un numéro valide avec l’indicatif (ex. +227 90 12 34 56).');
      return false;
    }
    if (password.length < 6) {
      setError('Le mot de passe doit contenir au moins 6 caractères.');
      return false;
    }
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Saisissez votre nom complet.');
      return false;
    }
    setError('');
    return true;
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
    setPassword('');
  }

  async function submit() {
    if (!validate()) return;
    setLoading(true);
    try {
      if (mode === 'signup') {
        await signUpWithPassword(phone.trim(), password, fullName.trim());
      } else {
        await signInWithPassword(phone.trim(), password);
      }
      router.replace('/(tabs)');
    } catch (e) {
      const msg = getErrorMessage(e);
      if (msg.includes('Invalid login credentials')) {
        setError('Numéro ou mot de passe incorrect. Vérifiez vos informations ou créez un compte.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function sendOtp() {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 13) {
      setError('Saisissez d’abord un numéro valide.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await signIn(phone.trim());
      router.push({ pathname: '/auth/verify', params: { phone: phone.trim() } });
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen keyboard>
      <View style={styles.brand}>
        <View style={styles.logoWrap}>
          <View style={styles.logo}>
            <Icon name="MapPin" size={30} color={colors.surface} />
          </View>
          <View style={styles.logoBadge}>
            <Icon name="ShieldCheck" size={14} color={colors.success} />
          </View>
        </View>
        <AppText variant="title" weight="800">
          Niamey Services
        </AppText>
        <AppText muted style={{ textAlign: 'center' }}>
          {mode === 'signin'
            ? 'Connectez-vous avec votre numéro et votre mot de passe.'
            : 'Créez votre compte en quelques secondes.'}
        </AppText>
      </View>

      <View style={styles.tabs}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'signin' }}
          accessibilityLabel="Connexion"
          onPress={() => switchMode('signin')}
          style={[styles.tab, mode === 'signin' && styles.tabActive]}
        >
          <AppText variant="body" weight="700" style={mode === 'signin' ? { color: colors.surface } : undefined}>
            Connexion
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'signup' }}
          accessibilityLabel="Inscription"
          onPress={() => switchMode('signup')}
          style={[styles.tab, mode === 'signup' && styles.tabActive]}
        >
          <AppText variant="body" weight="700" style={mode === 'signup' ? { color: colors.surface } : undefined}>
            Inscription
          </AppText>
        </Pressable>
      </View>

      {mode === 'signup' ? (
        <Field
          label="Nom complet"
          value={fullName}
          onChangeText={(t) => {
            setFullName(t);
            if (error) setError('');
          }}
          placeholder="Votre nom et prénom"
          leftIcon="UserRound"
          autoCapitalize="words"
          accessibilityLabel="Nom complet"
        />
      ) : null}

      <Field
        label="Numéro de téléphone"
        value={phone}
        onChangeText={(t) => {
          setPhone(t);
          if (error) setError('');
        }}
        keyboardType="phone-pad"
        placeholder="+227 …"
        leftIcon="Phone"
        error={error}
        helper="Ex. +227 90 12 34 56"
        accessibilityLabel="Numéro de téléphone"
      />

      <Field
        label="Mot de passe"
        value={password}
        onChangeText={(t) => {
          setPassword(t);
          if (error) setError('');
        }}
        secureTextEntry={!showPassword}
        placeholder="Votre mot de passe"
        leftIcon="LockKeyhole"
        rightIcon={showPassword ? 'EyeOff' : 'Eye'}
        onRightIconPress={() => setShowPassword((v) => !v)}
        helper={mode === 'signup' ? 'Au moins 6 caractères.' : undefined}
        accessibilityLabel="Mot de passe"
      />

      <Button
        title={mode === 'signin' ? 'Se connecter' : 'Créer mon compte'}
        icon={mode === 'signin' ? 'LogIn' : 'UserPlus'}
        loading={loading}
        onPress={submit}
      />

      {mode === 'signin' ? (
        <View style={styles.otpRow}>
          <AppText variant="small" muted>
            Mot de passe oublié ?
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Se connecter avec un code SMS"
            disabled={loading}
            onPress={sendOtp}
            hitSlop={8}
          >
            <AppText variant="small" weight="700" style={{ color: colors.primary }}>
              Recevoir un code SMS
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.assurances}>
        {ASSURANCES.map((a) => (
          <View key={a.label} style={styles.assurance}>
            <Icon name={a.icon} size={15} color={colors.primary} />
            <AppText variant="caption" muted>
              {a.label}
            </AppText>
          </View>
        ))}
      </View>

      <View style={styles.note}>
        <Icon name="ShieldCheck" size={16} color={colors.muted} />
        <AppText variant="caption" muted style={{ flex: 1 }}>
          Vos identifiants sont protégés. Vous pourrez aussi recevoir un code par SMS si vous le
          préférez.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.huge, marginBottom: spacing.lg },
  logoWrap: { marginBottom: spacing.sm },
  logo: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  logoBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 4,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary },
  otpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  assurances: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: spacing.md },
  assurance: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
