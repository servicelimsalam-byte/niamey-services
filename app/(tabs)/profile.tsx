import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { AppText } from '@/shared/ui/AppText';
import { Avatar } from '@/shared/ui/Avatar';
import { ListRow } from '@/shared/ui/ListRow';
import { Button } from '@/shared/ui/Button';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { Icon } from '@/shared/ui/Icon';
import { LoadingView } from '@/shared/ui/StateView';
import { useProfile, useSignOut } from '@/features/auth/auth.hooks';
import { useConfigStore } from '@/features/config/config.store';
import { useHydrateConfig } from '@/features/config/config.hooks';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

export default function ProfileScreen() {
  useHydrateConfig();
  const router = useRouter();
  const { profile, isLoading } = useProfile();
  const signOut = useSignOut();
  const appSettings = useConfigStore((s) => s.appSettings);
  const legalPages = useConfigStore((s) => s.legalPages);
  const supportPhone = appSettings?.support_phone ?? null;

  const roleLabel =
    profile?.role === 'admin' ? 'Administrateur' : profile?.role === 'provider' ? 'Prestataire' : 'Client';
  const roleColor = profile?.role === 'admin' ? colors.info : profile?.role === 'provider' ? colors.primary : colors.success;

  function confirmSignOut() {
    Alert.alert('Se déconnecter', 'Voulez-vous vraiment vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Se déconnecter',
        style: 'destructive',
        onPress: () =>
          signOut.mutate(undefined, {
            onSuccess: () => router.replace('/auth/sign-in'),
          }),
      },
    ]);
  }

  if (isLoading) {
    return (
      <Screen>
        <AppText variant="title">Mon compte</AppText>
        <LoadingView />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppText variant="title">Mon compte</AppText>

      <View style={styles.header}>
        <Avatar name={profile?.full_name} size={60} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="h3" weight="800">
            {profile?.full_name?.trim() || 'Utilisateur'}
          </AppText>
          <AppText variant="small" muted>
            {profile?.phone ?? 'Numéro non renseigné'}
          </AppText>
        </View>
        <View style={[styles.roleChip, { backgroundColor: alpha(roleColor, 0.12) }]}>
          <AppText variant="caption" weight="800" style={{ color: roleColor }}>
            {roleLabel}
          </AppText>
        </View>
      </View>

      {profile?.role === 'provider' ? (
        <Button title="Espace prestataire" icon="BriefcaseBusiness" onPress={() => router.push('/provider')} />
      ) : null}
      {profile?.role === 'admin' ? (
        <Button title="Administration" icon="ShieldCheck" variant="secondary" onPress={() => router.push('/admin')} />
      ) : null}

      <SectionHeader title="Mon espace" />
      <ListRow icon="MapPin" label="Adresses" subtitle="Vos adresses enregistrées" onPress={() => router.push('/addresses')} />
      <ListRow icon="CreditCard" label="Paiements" subtitle="Historique et moyens de paiement" onPress={() => router.push('/payments')} />
      <ListRow icon="Wallet" label="Portefeuille" subtitle="Solde et transactions" onPress={() => router.push('/wallet')} />
      <ListRow icon="Star" label="Mes avis" subtitle="Vos évaluations" onPress={() => router.push('/reviews')} />
      <ListRow icon="Bell" label="Notifications" subtitle="Centre de notifications" onPress={() => router.push('/notifications')} />
      <ListRow icon="Settings" label="Paramètres" subtitle="Informations du compte" onPress={() => router.push('/settings')} />

      <SectionHeader title="Assistance" />
      <ListRow icon="ShieldCheck" label="Sécurité" subtitle="Téléphone et session" onPress={() => router.push('/security')} />
      <ListRow icon="LifeBuoy" label="Aide & support" subtitle="Centre d'aide et tickets" onPress={() => router.push('/support')} />
      {supportPhone ? (
        <ListRow icon="Phone" label="Support téléphonique" subtitle={supportPhone} onPress={() => router.push('/support')} />
      ) : null}

      {legalPages.length > 0 ? (
        <>
          <SectionHeader title="Informations légales" />
          {legalPages.map((p) => (
            <ListRow
              key={p.id}
              icon="FileText"
              label={p.title}
              subtitle={`Page /${p.slug}`}
              onPress={() => router.push({ pathname: '/page/[slug]', params: { slug: p.slug } })}
            />
          ))}
        </>
      ) : null}

      <Button
        title="Se déconnecter"
        icon="LogOut"
        variant="danger"
        loading={signOut.isPending}
        onPress={confirmSignOut}
      />

      <View style={styles.footer}>
        <Icon name="ShieldCheck" size={14} color={colors.muted} />
        <AppText variant="caption" muted>
          Vos données sont protégées et soumises à des contrôles d’accès.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
  },
  roleChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.sm,
  },
});
