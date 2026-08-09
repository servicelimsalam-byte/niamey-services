import { Pressable, StyleSheet, View } from 'react-native';
import type { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { colors, shadows, spacing } from '../theme/tokens';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Accueil', icon: 'House' },
  discover: { label: 'Découvrir', icon: 'Compass' },
  publish: { label: 'Publier', icon: 'Plus' },
  messages: { label: 'Messages', icon: 'MessageCircle' },
  profile: { label: 'Profil', icon: 'UserRound' },
};

// Props dérivées du type `tabBar` d'expo-router lui-même : aucune copie du
// package ne peut diverger (conflit de versions entre copies de bottom-tabs).
type TabBarProps = NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>;

export function AppTabBar(props: Parameters<TabBarProps>[0]) {
  const { state, navigation } = props;
  const insets = useSafeAreaInsets();
  const tabs = state.routes.filter((r) => r.name in TABS);

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {tabs.map((route) => {
        const meta = TABS[route.name];
        if (!meta) return null;
        const focused = state.routes.indexOf(route) === state.index;

        if (route.name === 'publish') {
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel="Publier une publication"
              onPress={() => navigation.navigate(route.name)}
              style={({ pressed }) => [styles.slot, pressed && { transform: [{ scale: 0.94 }] }]}
            >
              <View style={[styles.publishButton, shadows.pop]}>
                <Icon name="Plus" size={28} color={colors.surface} />
              </View>
              <AppText variant="caption" weight="700" style={{ color: colors.primary }}>
                {meta.label}
              </AppText>
            </Pressable>
          );
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={meta.label}
            accessibilityState={{ selected: focused }}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
            }}
            onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
            style={({ pressed }) => [styles.slot, pressed && { opacity: 0.7 }]}
          >
            <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
              <Icon name={meta.icon} size={22} color={focused ? colors.primary : colors.muted} />
            </View>
            <AppText
              variant="caption"
              weight={focused ? '700' : '500'}
              style={{ color: focused ? colors.primary : colors.muted }}
            >
              {meta.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
    paddingHorizontal: spacing.sm,
  },
  slot: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  iconWrap: {
    width: 40,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: { backgroundColor: colors.primarySoft },
  publishButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    borderWidth: 3,
    borderColor: colors.surface,
  },
});
