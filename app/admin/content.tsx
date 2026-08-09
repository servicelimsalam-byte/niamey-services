import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/infrastructure/supabase/client';
import type { Post } from '@/infrastructure/supabase/types';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { StatusPill } from '@/shared/ui/StatusPill';
import { EmptyState } from '@/shared/ui/EmptyState';
import { ErrorView } from '@/shared/ui/StateView';
import { SkeletonList } from '@/shared/ui/Skeleton';
import { KIND_LABELS } from '@/features/feed/components/PostCard';
import { colors, radius, spacing } from '@/shared/theme/tokens';

type PostRow = Post & { profiles?: { full_name: string } | null };

export default function AdminContentScreen() {
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ['admin-posts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('posts')
        .select('*, profiles(full_name)')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as PostRow[];
    },
  });

  const moderate = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'published' | 'hidden' }) => {
      const { error } = await supabase.rpc('moderate_post', { p_post_id: id, p_status: status });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-posts'] }),
  });

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safe}>
      <ScreenHeader title="Modération du contenu" subtitle="Publications signalées et à surveiller" />
      {q.isLoading ? (
        <View style={styles.pad}>
          <SkeletonList count={5} height={84} radius={radius.lg} />
        </View>
      ) : q.isError ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : (q.data ?? []).length === 0 ? (
        <EmptyState icon="FileText" title="Aucune publication" subtitle="Les publications des utilisateurs apparaîtront ici." />
      ) : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" weight="700" numberOfLines={1}>
                    {item.profiles?.full_name ?? 'Utilisateur inconnu'}
                  </AppText>
                  <AppText variant="caption" muted numberOfLines={1}>
                    {KIND_LABELS[item.kind] ?? item.kind} · {new Date(item.created_at).toLocaleDateString('fr-FR')}
                  </AppText>
                </View>
                <StatusPill
                  label={item.status === 'published' ? 'Publié' : 'Masqué'}
                  tone={item.status === 'published' ? 'success' : 'info'}
                />
              </View>
              {item.title ? (
                <AppText variant="label" weight="700" numberOfLines={1}>
                  {item.title}
                </AppText>
              ) : null}
              <AppText variant="small" muted numberOfLines={2}>
                {item.body}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.status === 'published' ? 'Masquer la publication' : 'Restaurer la publication'}
                onPress={() =>
                  moderate.mutate({
                    id: item.id,
                    status: item.status === 'published' ? 'hidden' : 'published',
                  })
                }
                disabled={moderate.isPending}
                style={({ pressed }) => [
                  styles.actionBtn,
                  item.status === 'published' && styles.actionBtnDanger,
                  pressed && { opacity: 0.75 },
                ]}
              >
                <AppText
                  variant="label"
                  weight="700"
                  style={{ color: item.status === 'published' ? colors.danger : colors.success }}
                >
                  {item.status === 'published' ? 'Masquer' : 'Restaurer'}
                </AppText>
              </Pressable>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  pad: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 6,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  actionBtn: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    backgroundColor: colors.successSoft,
  },
  actionBtnDanger: { backgroundColor: colors.dangerSoft },
});
