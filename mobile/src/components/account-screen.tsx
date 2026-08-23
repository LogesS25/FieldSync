import { Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { LogoutButton } from '@/components/logout-button';
import { useAuthStore } from '@/stores/auth-store';

// Shared by both role route files — profile summary + sign out has no
// role-specific variation.
export function AccountScreen() {
  const user = useAuthStore((state) => state.user);

  return (
    <ScreenContainer scroll>
      <PageHeader icon="person-circle-outline" title="Account" />

      <Card className="mb-6">
        <View className="flex-row items-center gap-4">
          <Avatar name={user?.fullName ?? '?'} size="lg" />
          <View className="flex-1">
            <Text className="text-lg font-bold text-slate-900">{user?.fullName ?? 'Account'}</Text>
            <Text className="text-sm capitalize text-slate-500">{user?.role?.replace(/_/g, ' ')}</Text>
          </View>
        </View>

        {user?.email ? (
          <View className="mt-5 border-t border-slate-100 pt-4">
            <Text className="text-xs font-medium text-slate-400">Email</Text>
            <Text className="mt-0.5 text-sm text-slate-700">{user.email}</Text>
          </View>
        ) : null}
      </Card>

      <LogoutButton fullWidth />
    </ScreenContainer>
  );
}
