import { router } from 'expo-router';
import { View } from 'react-native';

import { MenuRow } from '@/components/menu-row';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';

export default function StudentMore() {
  return (
    <ScreenContainer scroll>
      <PageHeader icon="grid-outline" title="More" />
      <View className="gap-3">
        <MenuRow
          icon="ribbon-outline"
          label="Competencies"
          description="Track your competency progress"
          onPress={() => router.push('/competencies')}
        />
        <MenuRow
          icon="book-outline"
          label="Resources"
          description="Guidelines & practicum manual"
          onPress={() => router.push('/resources')}
        />
        <MenuRow
          icon="notifications-outline"
          label="Notifications"
          description="Updates on your requests and reviews"
          onPress={() => router.push('/notifications')}
        />
        <MenuRow
          icon="person-circle-outline"
          label="Account"
          description="Your profile and sign out"
          onPress={() => router.push('/account')}
        />
      </View>
    </ScreenContainer>
  );
}
