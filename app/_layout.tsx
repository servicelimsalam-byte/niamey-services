import { Stack, Redirect, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSession } from '@/features/auth/auth.hooks';
import { useHydrateConfig } from '@/features/config/config.hooks';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { colors } from '@/shared/theme/tokens';

const client = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 30000 } },
});

function AppHydrator({ children }: { children: React.ReactNode }) {
  useHydrateConfig();
  return <>{children}</>;
}

function RootNavigator() {
  const { isAuthenticated, isLoading } = useSession();
  const segments = useSegments();
  const inAuthGroup = segments[0] === 'auth';

  if (isLoading) return null;

  if (!isAuthenticated && !inAuthGroup) return <Redirect href="/auth/sign-in" />;
  if (isAuthenticated && inAuthGroup) return <Redirect href="/(tabs)" />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <AppHydrator>
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </AppHydrator>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
