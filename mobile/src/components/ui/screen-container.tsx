import type { PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface ScreenContainerProps extends PropsWithChildren {
  scroll?: boolean;
}

export function ScreenContainer({ scroll = false, children }: ScreenContainerProps) {
  const content = (
    <View className={`mx-auto w-full max-w-[1240px] px-4 pb-8 pt-6 sm:px-6 lg:px-9 lg:pt-8 ${scroll ? '' : 'flex-1'}`}>
      {children}
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['left', 'right']}>
      {scroll ? (
        <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
          {content}
        </ScrollView>
      ) : content}
    </SafeAreaView>
  );
}
