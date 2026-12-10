import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { colors } from '@/lib/theme';
import * as notificationsService from '@/services/notifications';
import { useAuthStore } from '@/stores/auth-store';

export function HeaderActions({ role }: { role: 'student' | 'supervisor' }) {
  const user = useAuthStore((state) => state.user);
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsService.listNotifications,
    refetchInterval: 60_000,
  });
  const unreadCount = data?.filter((notification) => !notification.readAt).length ?? 0;

  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        onPress={() => router.navigate(role === 'student' ? '/(student)/notifications' : '/(supervisor)/notifications')}
        className="relative h-11 w-11 items-center justify-center rounded-full border border-slate-200 active:bg-brand-50"
      >
        <Ionicons name="notifications-outline" size={20} color={colors.pine} />
        {unreadCount > 0 ? (
          <View className="absolute -right-0.5 -top-0.5 min-w-[17px] items-center rounded-full border border-paper bg-clay px-0.5">
            <Text className="text-[10px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Account"
        onPress={() => router.navigate(role === 'student' ? '/(student)/account' : '/(supervisor)/account')}
        className="h-11 w-11 items-center justify-center rounded-full border border-slate-200 active:bg-brand-50"
      >
        <Avatar name={user?.fullName ?? '?'} size="sm" />
      </Pressable>
    </View>
  );
}
