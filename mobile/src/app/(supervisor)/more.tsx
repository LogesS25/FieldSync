import { router } from 'expo-router';
import { View } from 'react-native';

import { MenuRow } from '@/components/menu-row';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';

export default function SupervisorMore() {
  return (
    <ScreenContainer scroll>
      <PageHeader icon="grid-outline" title="More" description="Practicum resources and account settings." />
      <View className="gap-3">
        <MenuRow icon="clipboard-outline" label="Evaluations" description="Interim and final competency assessments"
          onPress={() => router.navigate('/(supervisor)/evaluations')} />
        <MenuRow
          icon="book-outline"
          label="Resources"
          description="Guidelines & practicum manual"
          onPress={() => router.navigate('/(supervisor)/resources')}
        />
        <MenuRow
          icon="notifications-outline"
          label="Notifications"
          description="Updates on requests and submissions"
          onPress={() => router.navigate('/(supervisor)/notifications')}
        />
        <MenuRow
          icon="person-circle-outline"
          label="Account"
          description="Your profile and sign out"
          onPress={() => router.navigate('/(supervisor)/account')}
        />
      </View>
    </ScreenContainer>
  );
}
