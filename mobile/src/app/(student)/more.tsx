import { router } from 'expo-router';
import { View } from 'react-native';

import { MenuRow } from '@/components/menu-row';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';

export default function StudentMore() {
  return (
    <ScreenContainer scroll>
      <PageHeader icon="grid-outline" title="More" description="Practicum resources and account settings." />
      <View className="gap-3">
        <MenuRow icon="flag-outline" label="Readiness" description="Attendance, reports, and competency requirements"
          onPress={() => router.navigate('/(student)/readiness')} />
        <MenuRow icon="clipboard-outline" label="Evaluations" description="Interim and final competency assessments"
          onPress={() => router.navigate('/(student)/evaluations')} />
        <MenuRow
          icon="ribbon-outline"
          label="Competencies"
          description="Track your competency progress"
          onPress={() => router.navigate('/(student)/competencies')}
        />
        <MenuRow
          icon="book-outline"
          label="Resources"
          description="Guidelines & practicum manual"
          onPress={() => router.navigate('/(student)/resources')}
        />
        <MenuRow
          icon="notifications-outline"
          label="Notifications"
          description="Updates on your requests and reviews"
          onPress={() => router.navigate('/(student)/notifications')}
        />
        <MenuRow
          icon="person-circle-outline"
          label="Account"
          description="Your profile and sign out"
          onPress={() => router.navigate('/(student)/account')}
        />
      </View>
    </ScreenContainer>
  );
}
