import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps, BottomTabHeaderProps } from '@react-navigation/bottom-tabs';
import { Tabs } from 'expo-router';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { HeaderActions } from '@/components/header-actions';
import { colors } from '@/lib/theme';

type Icon = keyof typeof Ionicons.glyphMap;
type Role = 'student' | 'supervisor';

const DESTINATIONS: Record<Role, { name: string; title: string; icon: Icon; selectedIcon: Icon }[]> = {
  student: [
    { name: 'dashboard', title: 'Home', icon: 'grid-outline', selectedIcon: 'grid' },
    { name: 'fieldwork', title: 'Fieldwork', icon: 'journal-outline', selectedIcon: 'journal' },
    { name: 'supervision', title: 'Team', icon: 'people-outline', selectedIcon: 'people' },
    { name: 'more', title: 'More', icon: 'ellipsis-horizontal-circle-outline', selectedIcon: 'ellipsis-horizontal-circle' },
  ],
  supervisor: [
    { name: 'dashboard', title: 'Home', icon: 'grid-outline', selectedIcon: 'grid' },
    { name: 'review', title: 'Review', icon: 'clipboard-outline', selectedIcon: 'clipboard' },
    { name: 'team', title: 'Team', icon: 'people-outline', selectedIcon: 'people' },
    { name: 'more', title: 'More', icon: 'ellipsis-horizontal-circle-outline', selectedIcon: 'ellipsis-horizontal-circle' },
  ],
};

const SECONDARY_SCREENS = {
  resources: 'Resources',
  evaluations: 'Evaluations',
  readiness: 'Readiness',
  notifications: 'Notifications',
  account: 'Account',
  competencies: 'Competencies',
} as const;

export function WorkspaceTabs({ role }: { role: Role }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const reduceMotion = useReducedMotion();

  return (
    <Tabs
      initialRouteName="dashboard"
      backBehavior="history"
      screenOptions={{
        header: (props) => <WorkspaceHeader {...props} role={role} wide={wide} />,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarPosition: wide ? 'left' : 'bottom',
        animation: Platform.OS === 'web' || reduceMotion ? 'none' : 'fade',
      }}
      tabBar={(props) => <WorkspaceNavigation {...props} role={role} wide={wide} />}
    >
      {DESTINATIONS[role].map(({ name, title }) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
      {Object.entries(SECONDARY_SCREENS).filter(([name]) => role === 'student' || (name !== 'competencies' && name !== 'readiness'))
        .map(([name, title]) => (
          <Tabs.Screen key={name} name={name} options={{ title, href: null }} />
        ))}
    </Tabs>
  );
}

function WorkspaceNavigation({ state, navigation, role, wide }: BottomTabBarProps & { role: Role; wide: boolean }) {
  const currentRoute = state.routes[state.index]?.name;
  const isSecondary = Object.keys(SECONDARY_SCREENS).includes(currentRoute ?? '');

  return (
    <SafeAreaView
      edges={wide ? ['top', 'bottom', 'left'] : ['bottom', 'left', 'right']}
      className={wide ? 'w-[222px] bg-forest' : 'border-t border-slate-200 bg-paper'}
    >
      {wide ? <View className="mb-10 mt-6 px-5"><BrandMark light /></View> : null}
      <View
        accessibilityRole="tablist"
        className={wide ? 'gap-1.5 px-3' : 'mx-auto w-full max-w-xl flex-row gap-1 px-3 pb-2 pt-1.5'}
      >
        {DESTINATIONS[role].map((destination) => {
          const route = state.routes.find(({ name }) => name === destination.name);
          if (!route) return null;
          const selected = currentRoute === route.name;
          const highlighted = selected || (isSecondary && currentRoute !== 'notifications' && currentRoute !== 'account' && route.name === 'more');
          const tint = wide ? (highlighted ? colors.leaf : '#b9cbbd') : (highlighted ? colors.pine : colors.muted);

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              aria-selected={selected}
              accessibilityLabel={destination.title}
              accessibilityState={{ selected }}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!selected && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              className={wide
                ? `min-h-12 flex-row items-center gap-3 rounded-xl px-3 hover:bg-brand-800 ${highlighted ? 'bg-brand-800' : ''}`
                : `min-h-[52px] flex-1 items-center justify-center gap-0.5 rounded-xl ${highlighted ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
            >
              <View className={wide ? 'flex-row items-center gap-3' : 'items-center gap-0.5'}>
                <Ionicons name={highlighted ? destination.selectedIcon : destination.icon} size={20} color={tint} />
                <Text className={wide ? 'text-[14px] font-semibold' : 'text-[11px] font-semibold'} style={{ color: tint }}>
                  {destination.title}
                </Text>
              </View>
              {wide && highlighted ? <View className="ml-auto h-1.5 w-1.5 rounded-full bg-leaf" /> : null}
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function WorkspaceHeader({ navigation, options, route, role, wide }: BottomTabHeaderProps & { role: Role; wide: boolean }) {
  const isSecondary = Object.keys(SECONDARY_SCREENS).includes(route.name);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="border-b border-slate-200 bg-paper">
      <View className="mx-auto min-h-[62px] w-full max-w-[1240px] flex-row items-center justify-between gap-3 px-4 lg:min-h-[70px] lg:px-9">
        {isSecondary ? (
          <View className="flex-1 flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('dashboard')}
              className="h-10 w-10 items-center justify-center rounded-full bg-brand-50 active:bg-brand-100"
            >
              <Ionicons name="arrow-back" size={18} color={colors.pine} />
            </Pressable>
            <Text numberOfLines={1} className="shrink text-sm font-semibold text-slate-700">{options.title}</Text>
          </View>
        ) : wide ? (
          <Text className="text-sm font-semibold text-slate-600">
            {role === 'student' ? 'Student workspace' : 'Supervisor workspace'}
          </Text>
        ) : <BrandMark />}
        <HeaderActions role={role} />
      </View>
    </SafeAreaView>
  );
}
