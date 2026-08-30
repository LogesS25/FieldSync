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

// Shared by Faculty and Agency Supervisors (requirements §4.2/§4.3, §12).
// Daily Reports/Attendance/Evaluations review queues consolidate into one
// "Review" tab (review.tsx); Students/Team Requests/Daily (Formative) Feedback
// consolidate into one "Team" tab (team.tsx) — each with internal segmented
// tabs. Resources sits behind "More"; Notifications and Account are
// reachable via the header bell/avatar as well as from More. See
// AGENTS.md for why the nav surface was cut from 8 items to 4.
export default function SupervisorLayout() {
  const screenOptions = useTabScreenOptions();

  return (
    <RequireRole allowedRoles={['faculty_supervisor', 'agency_supervisor']}>
      <Tabs screenOptions={screenOptions}>
        <Tabs.Screen
          name="dashboard"
          options={{ title: 'Home', tabBarIcon: tabIcon('home', 'home-outline') }}
        />
        <Tabs.Screen
          name="review"
          options={{ title: 'Review', tabBarIcon: tabIcon('checkmark-done-circle', 'checkmark-done-circle-outline') }}
        />
        <Tabs.Screen
          name="team"
          options={{ title: 'Team', tabBarIcon: tabIcon('people-circle', 'people-circle-outline') }}
        />
        <Tabs.Screen
          name="more"
          options={{ title: 'More', tabBarIcon: tabIcon('grid', 'grid-outline') }}
        />
        <Tabs.Screen name="resources" options={{ href: null, title: 'Resources' }} />
        <Tabs.Screen name="notifications" options={{ href: null, title: 'Notifications' }} />
        <Tabs.Screen name="account" options={{ href: null, title: 'Account' }} />
      </Tabs>
    </RequireRole>
  );
}
