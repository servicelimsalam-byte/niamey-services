import { Stack, Redirect, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useSession, useProfile } from '@/features/auth/auth.hooks';
import { useHydrateConfig } from '@/features/config/config.hooks';
import { ThemeProvider } from '@/shared/theme/ThemeProvider';
import { colors } from '@/shared/theme/tokens';

const client = new QueryClient({
  defaultOptions: { queries: { retry: 2, staleTime: 30000 } },
});

/** Routes internes de l'espace prestataire — la vitrine publique /provider/[id] en est exclue. */
const PRIVATE_PROVIDER_ROUTES = new Set([
  'index',
  'jobs',
  'earnings',
  'availability',
  'profile',
  'support',
]);

function AppHydrator({ children }: { children: React.ReactNode }) {
  useHydrateConfig();
  return <>{children}</>;
}

/**
 * Cloisonnement des rôles au niveau navigation : un utilisateur ne peut pas
 * accéder à un espace qui n'est pas le sien, même en connaissant la route
 * (/admin/*, /provider/*). La protection reste complétée par RLS/RPC côté
 * Supabase — ce guard est une barrière UX, pas une mesure de sécurité.
 */
function RoleGuard({ children }: { children: React.ReactNode }) {
  const { profile, isLoading: profileLoading } = useProfile();
  const segments = useSegments();

  // Attente du profil (évite d'afficher un espace interdit le temps du fetch).
  if (profileLoading && !profile) return null;

  const role = profile?.role ?? null;
  const first = segments[0];

  if (first === 'admin' && role !== 'admin') return <Redirect href="/(tabs)" />;
  if (first === 'provider' && role !== 'provider') {
    // /provider/[id] est la VITRINE PUBLIQUE d'un prestataire (consultable par
    // tous, depuis la recherche/l'accueil). Seules les routes privées de
    // l'espace prestataire (jobs, earnings, availability, profile, support…)
    // restent réservées au rôle provider.
    const second = segments[1];
    if (!second || PRIVATE_PROVIDER_ROUTES.has(second)) return <Redirect href="/(tabs)" />;
  }

  return <>{children}</>;
}

function RootNavigator() {
  const { isAuthenticated, isLoading } = useSession();
  const segments = useSegments();
  const inAuthGroup = segments[0] === 'auth';

  if (isLoading) return null;

  if (!isAuthenticated && !inAuthGroup) return <Redirect href="/auth/sign-in" />;
  if (isAuthenticated && inAuthGroup) return <Redirect href="/(tabs)" />;

  const stack = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }} />
  );

  if (isAuthenticated) return <RoleGuard>{stack}</RoleGuard>;
  return stack;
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
