import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import * as notificationsService from '@/services/notifications';
import { useAuthStore } from '@/stores/auth-store';

// Shared top-bar actions (both role layouts): a notification bell with an
// unread badge instead of "Notifications" permanently occupying a nav slot,
// and the user's avatar as the entry point to account/sign-out instead of a
// dedicated nav item for that too. Together with the 4-tab bottom nav and
// the segmented-tab consolidation, this is what took the visible nav
// surface from 8 items down to 4.
export function HeaderActions() {
  const user = useAuthStore((state) => state.user);

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsService.listNotifications,
    refetchInterval: 60_000,
  });
  const unreadCount = data?.filter((n) => !n.readAt).length ?? 0;

  return (
    <View className="mr-4 flex-row items-center gap-4">
      <Pressable onPress={() => router.push('/notifications')} className="relative active:opacity-70">
        <Ionicons name="notifications-outline" size={23} color="#334155" />
        {unreadCount > 0 ? (
          <View className="absolute -right-1 -top-1 h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1">
            <Text className="text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable onPress={() => router.push('/account')} className="active:opacity-70">
        <Avatar name={user?.fullName ?? '?'} size="sm" />
      </Pressable>
    </View>
  );
}
