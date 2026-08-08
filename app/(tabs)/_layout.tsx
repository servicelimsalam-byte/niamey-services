import { Tabs } from 'expo-router';
import { Icon } from '@/shared/ui/Icon';
import { colors } from '@/shared/theme/tokens';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: 74,
          paddingTop: 10,
          paddingBottom: 10,
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
        },
        tabBarLabelStyle: { fontWeight: '600', fontSize: 11 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Accueil', tabBarIcon: ({ color }) => <Icon name="House" color={color} /> }}
      />
      <Tabs.Screen
        name="services"
        options={{ title: 'Services', tabBarIcon: ({ color }) => <Icon name="Grid2x2" color={color} /> }}
      />
      <Tabs.Screen
        name="missions"
        options={{ title: 'Missions', tabBarIcon: ({ color }) => <Icon name="ClipboardList" color={color} /> }}
      />
      <Tabs.Screen
        name="messages"
        options={{ title: 'Messages', tabBarIcon: ({ color }) => <Icon name="MessageCircle" color={color} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Compte', tabBarIcon: ({ color }) => <Icon name="UserRound" color={color} /> }}
      />
    </Tabs>
  );
}
