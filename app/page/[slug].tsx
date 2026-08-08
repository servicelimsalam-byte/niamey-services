import { useLocalSearchParams } from 'expo-router';
import { Screen } from '@/shared/ui/Screen';
import { ScreenHeader } from '@/shared/ui/ScreenHeader';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { LoadingView, ErrorView } from '@/shared/ui/StateView';
import { useConfigStore } from '@/features/config/config.store';
import { useHydrateConfig } from '@/features/config/config.hooks';
import { formatDate } from '@/shared/lib/format';
import { spacing } from '@/shared/theme/tokens';

export default function LegalPageScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  useHydrateConfig();
  const pages = useConfigStore((s) => s.legalPages);
  const hydrated = useConfigStore((s) => s.hydrated);

  const page = pages.find((p) => p.slug === slug);

  if (!hydrated) {
    return (
      <Screen>
        <ScreenHeader title="Page" />
        <LoadingView />
      </Screen>
    );
  }
  if (!page) {
    return (
      <Screen>
        <ScreenHeader title="Page" />
        <ErrorView
          error={new Error('PAGE_NOT_FOUND')}
          onRetry={() => undefined}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={page.title} />
      <Card style={{ gap: spacing.md }}>
        <AppText variant="small" muted>
          Mise à jour le {formatDate(page.updated_at)}
        </AppText>
        <AppText variant="body" style={{ lineHeight: 24 }}>
          {page.content}
        </AppText>
      </Card>
    </Screen>
  );
}
