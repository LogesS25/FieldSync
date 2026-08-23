import type { BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';

import { HeaderActions } from '@/components/header-actions';

// Shared bottom-tab chrome for both role layouts: 4 primary destinations
// (Home, the consolidated Fieldwork/Review screen, Team/Students, More),
// with a notification bell + avatar in the header instead of Notifications
// and Sign-out needing their own nav slots. Replaces the earlier
// sidebar/drawer — see AGENTS.md for why (a flat 8-item nav list read as
// cluttered regardless of whether it was a drawer or a tab bar; the fix was
// reducing the visible nav surface, not just changing which widget shows it).
export function useTabScreenOptions(): BottomTabNavigationOptions {
  return {
    headerShown: true,
    headerStyle: { backgroundColor: '#ffffff' },
    headerShadowVisible: false,
    headerTitleStyle: { fontWeight: '700', fontSize: 17 },
    headerTintColor: '#1e293b',
    headerRight: () => <HeaderActions />,
    tabBarActiveTintColor: '#4338ca',
    tabBarInactiveTintColor: '#94a3b8',
    tabBarStyle: { borderTopColor: '#f1f5f9', height: 62, paddingBottom: 8, paddingTop: 6 },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
  };
}
