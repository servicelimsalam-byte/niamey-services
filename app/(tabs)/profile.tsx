import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/shared/ui/AppText';
import { Avatar } from '@/shared/ui/Avatar';
import { ListRow } from '@/shared/ui/ListRow';
import { SectionHeader } from '@/shared/ui/SectionHeader';
import { Button } from '@/shared/ui/Button';
import { Icon } from '@/shared/ui/Icon';
import { useProfile, useSignOut } from '@/features/auth/auth.hooks';
import { useMyMissions } from '@/features/missions/mission.hooks';
import { useDeletePost, useMyPosts } from '@/features/feed/feed.hooks';
import { useMyFavorites } from '@/features/providers/provider.public.hooks';
import { useConfigStore } from '@/features/config/config.store';
import { KIND_LABELS } from '@/features/feed/components/PostCard';
import { alpha, colors, radius, spacing } from '@/shared/theme/tokens';

const ROLE_LABELS: Record<string, string> = {
  customer: 'Client',
  provider: 'Prestataire',
  admin: 'Administrateur',
};

export default function ProfileScreen() {
  const router = useRouter();
  const { profile } = useProfile();
  const signOut = useSignOut();
  const missions = useMyMissions();
  const myPosts = useMyPosts();
  const favorites = useMyFavorites();
  const removePost = useDeletePost();
  const legalPages = useConfigStore((s) => s.legalPages);

  const published = (myPosts.data ?? []).filter((p) => p.status === 'published');
  const activeCount = (missions.data ?? []).filter((m) =>
    ['assigned', 'in_progress'].includes(m.status),
  ).length;
  const completedCount = (missions.data ?? []).filter((m) => m.status === 'completed').length;

  function confirmSignOut() {
    Alert.alert('Se déconnecter', 'Voulez-vous vraiment vous déconnecter ?', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Se déconnecter', style: 'destructive', onPress: () => signOut.mutate() },
    ]);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <AppText variant="title">Profil</AppText>

        <View style={styles.userCard}>
          <Avatar
            name={profile?.full_name}
            uri={profile?.avatar_url?.startsWith('http') ? profile.avatar_url : null}
            size={64}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="h3" weight="800" numberOfLines={1}>
              {profile?.full_name ?? 'Invité'}
            </AppText>
            {profile ? (
              <>
                <AppText variant="small" muted>{profile.phone}</AppText>
                <View style={styles.rolePill}>
                  <AppText variant="caption" weight="700" style={{ color: colors.primary }}>
                    {ROLE_LABELS[profile.role] ?? profile.role}
                  </AppText>
                </View>
              </>
            ) : (
              <Button
                title="Se connecter"
                icon="LogIn"
                onPress={() => router.push('/auth/sign-in')}
                style={{ marginTop: spacing.sm }}
              />
            )}
          </View>
        </View>

        {profile ? (
          <>
            <View style={styles.stats}>
              <View style={styles.stat}>
                <AppText variant="h3" weight="800">{activeCount}</AppText>
                <AppText variant="caption" muted>En cours</AppText>
              </View>
              <View style={styles.stat}>
                <AppText variant="h3" weight="800">{completedCount}</AppText>
                <AppText variant="caption" muted>Terminées</AppText>
              </View>
              <View style={styles.stat}>
                <AppText variant="h3" weight="800">{favorites.data?.length ?? 0}</AppText>
                <AppText variant="caption" muted>Favoris</AppText>
              </View>
            </View>

            <SectionHeader title="Activité" />
            <View style={styles.group}>
              <ListRow
                icon="ClipboardList"
                label="Mes missions"
                subtitle={`${missions.data?.length ?? 0} mission(s)`}
                onPress={() => router.push('/(tabs)/missions')}
              />
              {profile.role === 'provider' ? (
                <ListRow
                  icon="PenSquare"
                  label="Mes publications"
                  subtitle={`${published.length} en ligne`}
                  onPress={() => router.push('/(tabs)/publish')}
                />
              ) : null}
            </View>

            {profile.role === 'provider' ? (
              <>
                <SectionHeader title="Dernières publications" actionLabel="Publier" onAction={() => router.push('/(tabs)/publish')} />
                <View style={styles.group}>
                  {(myPosts.data ?? []).slice(0, 3).map((p) => (
                    <ListRow
                      key={p.id}
                      icon="FileText"
                      label={p.title ?? KIND_LABELS[p.kind] ?? 'Publication'}
                      subtitle={p.body.slice(0, 60)}
                      onPress={() => router.push('/(tabs)/discover')}
                      trailing={
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Supprimer la publication ${p.title ?? ''}`}
                          onPress={() => {
                            Alert.alert('Supprimer la publication', 'Cette action est définitive.', [
                              { text: 'Annuler', style: 'cancel' },
                              {
                                text: 'Supprimer',
                                style: 'destructive',
                                onPress: () => removePost.mutate(p.id),
                              },
                            ]);
                          }}
                          hitSlop={10}
                          style={({ pressed }) => [styles.deleteBtn, pressed && { opacity: 0.6 }]}
                        >
                          <Icon name="Trash2" size={17} color={colors.danger} />
                        </Pressable>
                      }
                    />
                  ))}
                  {(myPosts.data ?? []).length === 0 ? (
                    <AppText variant="small" muted>Vous n’avez pas encore publié.</AppText>
                  ) : null}
                </View>
              </>
            ) : null}

            <SectionHeader title="Finances" />
            <View style={styles.group}>
              <ListRow icon="Wallet" label="Portefeuille" onPress={() => router.push('/wallet')} />
              <ListRow icon="CreditCard" label="Paiements" onPress={() => router.push('/payments')} />
            </View>

            <SectionHeader title="Préférences" />
            <View style={styles.group}>
              <ListRow icon="MapPin" label="Adresses" onPress={() => router.push('/addresses')} />
              <ListRow icon="Bell" label="Notifications" onPress={() => router.push('/notifications')} />
              <ListRow icon="ShieldCheck" label="Sécurité" onPress={() => router.push('/security')} />
              <ListRow icon="Settings" label="Paramètres" onPress={() => router.push('/settings')} />
            </View>

            {profile.role === 'provider' ? (
              <>
                <SectionHeader title="Espace prestataire" />
                <View style={styles.group}>
                  <ListRow
                    icon="BriefcaseBusiness"
                    label="Tableau de bord"
                    subtitle="Missions, revenus, disponibilité"
                    onPress={() => router.push('/provider')}
                  />
                </View>
              </>
            ) : null}
            {profile.role === 'admin' ? (
              <>
                <SectionHeader title="Administration" />
                <View style={styles.group}>
                  <ListRow
                    icon="ShieldAlert"
                    label="Pilotage de la plateforme"
                    subtitle="Utilisateurs, prestataires, contenu"
                    onPress={() => router.push('/admin')}
                  />
                </View>
              </>
            ) : null}

            <SectionHeader title="Support & informations" />
            <View style={styles.group}>
              <ListRow icon="LifeBuoy" label="Centre d’aide" onPress={() => router.push('/support')} />
              {legalPages
                .filter((p) => p.status === 'published')
                .map((p) => (
                  <ListRow
                    key={p.id}
                    icon="FileText"
                    label={p.title}
                    onPress={() => router.push({ pathname: '/page/[slug]', params: { slug: p.slug } })}
                  />
                ))}
            </View>

            <Button
              title="Se déconnecter"
              icon="LogOut"
              variant="danger"
              loading={signOut.isPending}
              onPress={confirmSignOut}
              style={{ marginTop: spacing.lg }}
            />
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  scroll: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    marginTop: spacing.sm,
  },
  rolePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  stats: { flexDirection: 'row', marginTop: spacing.lg },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  group: { gap: spacing.sm },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: alpha(colors.danger, 0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
});
