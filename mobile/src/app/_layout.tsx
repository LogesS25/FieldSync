import '@/global.css';

import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppQueryProvider } from '@/lib/query-client';
import { usePushRegistration } from '@/lib/use-push-registration';

export default function RootLayout() {
  usePushRegistration();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppQueryProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(student)" />
          <Stack.Screen name="(supervisor)" />
        </Stack>
      </AppQueryProvider>
    </GestureHandlerRootView>
  );
}
