import { Tabs } from 'expo-router';
import { AppTabBar } from '@/shared/ui/AppTabBar';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <AppTabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Accueil' }} />
      <Tabs.Screen name="discover" options={{ title: 'Découvrir' }} />
      <Tabs.Screen name="publish" options={{ title: 'Publier' }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
      {/* Conservés comme routes (accédés depuis Accueil/Profil), masqués de la barre */}
      <Tabs.Screen name="services" options={{ href: null }} />
      <Tabs.Screen name="missions" options={{ href: null }} />
    </Tabs>
  );
}
