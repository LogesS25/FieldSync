import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { RequireRole } from '@/components/require-role';
import { useTabScreenOptions } from '@/lib/use-tab-screen-options';

type IconName = keyof typeof Ionicons.glyphMap;

function tabIcon(active: IconName, inactive: IconName) {
  function TabIcon({ focused, color, size }: { focused: boolean; color: string; size: number }) {
    return <Ionicons name={focused ? active : inactive} size={size} color={color} />;
  }
  return TabIcon;
}

// Screens correspond to the Student module capabilities in the requirements
// (§4.1, §5.2, §12): practicum overview, daily reports, attendance,
// consolidated reports, supervision/team, competency progress,
// notifications, and the standardized resource library. Daily
// Reports/Attendance/Reports are consolidated into one "Fieldwork" tab with
// internal segmented tabs (see fieldwork.tsx); Competencies/Resources sit
// behind "More"; Notifications and Account are reachable via the header
// bell/avatar (see lib/use-tab-screen-options.tsx) as well as from More —
// see AGENTS.md for why the nav surface was cut from 8 items to 4.
export default function StudentLayout() {
  const screenOptions = useTabScreenOptions();

  return (
    <RequireRole allowedRoles={['student']}>
      <Tabs screenOptions={screenOptions}>
        <Tabs.Screen
          name="dashboard"
          options={{ title: 'Home', tabBarIcon: tabIcon('home', 'home-outline') }}
        />
        <Tabs.Screen
          name="fieldwork"
          options={{ title: 'Fieldwork', tabBarIcon: tabIcon('briefcase', 'briefcase-outline') }}
        />
        <Tabs.Screen
          name="supervision"
          options={{ title: 'Team', tabBarIcon: tabIcon('people-circle', 'people-circle-outline') }}
        />
        <Tabs.Screen
          name="more"
          options={{ title: 'More', tabBarIcon: tabIcon('grid', 'grid-outline') }}
        />
        <Tabs.Screen name="competencies" options={{ href: null, title: 'Competencies' }} />
        <Tabs.Screen name="resources" options={{ href: null, title: 'Resources' }} />
        <Tabs.Screen name="notifications" options={{ href: null, title: 'Notifications' }} />
        <Tabs.Screen name="account" options={{ href: null, title: 'Account' }} />
      </Tabs>
    </RequireRole>
  );
}
