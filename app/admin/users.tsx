import { Alert, StyleSheet, View } from 'react-native';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Button } from '@/shared/ui/Button';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { EmptyState } from '@/shared/ui/EmptyState';
import { useAdminUsers, useAdminSetUserRole } from '@/features/admin/admin.hooks';
import { formatDate, initials } from '@/shared/lib/format';
import { getErrorMessage } from '@/shared/lib/errors';
import type { Profile } from '@/infrastructure/supabase/types';
import { colors, spacing } from '@/shared/theme/tokens';

const ROLES: Profile['role'][] = ['customer', 'provider', 'admin'];
const ROLE_LABELS: Record<Profile['role'], string> = {
  customer: 'Client',
  provider: 'Prestataire',
  admin: 'Admin',
};

export default function AdminUsers() {
  const { data, isLoading, isError, error, refetch } = useAdminUsers();
  const setRole = useAdminSetUserRole();

  function changeRole(user: Profile, role: Profile['role']) {
    if (role === user.role) return;
    Alert.alert(
      `Passer ${user.full_name || 'l’utilisateur'} en ${ROLE_LABELS[role].toLowerCase()}`,
      'Cette action est tracée dans le journal d’audit.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: () =>
            setRole.mutate(
              { userId: user.id, role },
              { onError: (e) => Alert.alert('Erreur', getErrorMessage(e)) },
            ),
        },
      ],
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Utilisateurs" subtitle="Gérez les rôles de la plateforme" />

      {isLoading ? <LoadingView /> : null}
      {isError ? <ErrorView error={error} onRetry={refetch} /> : null}
      {!isLoading && !isError && (data ?? []).length === 0 ? (
        <EmptyState icon="Users" title="Aucun utilisateur" />
      ) : null}

      {(data ?? []).map((u) => (
        <Card key={u.id} style={{ gap: spacing.md }}>
          <View style={styles.userTop}>
            <View style={styles.avatar}>
              <AppText variant="body" style={{ color: colors.surface, fontWeight: '800' }}>
                {initials(u.full_name)}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                {u.full_name || 'Utilisateur'}
              </AppText>
              <AppText variant="small" muted>{u.phone ?? '—'}</AppText>
            </View>
            <AppText variant="caption" muted>{formatDate(u.created_at)}</AppText>
          </View>
          <View style={styles.roles}>
            {ROLES.map((r) => (
              <Button
                key={r}
                title={ROLE_LABELS[r]}
                variant={u.role === r ? 'secondary' : 'ghost'}
                onPress={() => changeRole(u, r)}
                disabled={u.role === r}
              />
            ))}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  userTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roles: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
