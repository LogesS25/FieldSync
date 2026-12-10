import type { PropsWithChildren } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/brand-mark';
import { fieldworkPhoto } from '@/components/workspace-hero';
import { displayStyle } from '@/lib/theme';

interface AuthFrameProps extends PropsWithChildren {
  title: string;
  description: string;
}

export function AuthFrame({ title, description, children }: AuthFrameProps) {
  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="flex-1 lg:flex-row">
          <View className="hidden overflow-hidden bg-forest lg:relative lg:flex lg:w-[48%]" importantForAccessibility="no-hide-descendants">
            <Image source={fieldworkPhoto} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} accessible={false} />
            <View className="absolute inset-x-0 bottom-0 bg-forest/95 px-10 py-10">
              <Text className="text-[41px] leading-[46px] text-paper" style={displayStyle}>Social work practicum</Text>
            </View>
          </View>
          <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" contentContainerClassName="grow justify-center px-5 py-7 sm:px-8 lg:py-10">
            <View className="mx-auto w-full max-w-[490px] rounded-[26px] border border-slate-200 bg-paper p-5 sm:p-8">
              <View className="mb-7 lg:mb-9">
                <BrandMark />
              </View>
              <Text accessibilityRole="header" className="text-[36px] leading-[41px] text-pine sm:text-[43px] sm:leading-[49px]" style={displayStyle}>{title}</Text>
              <Text className="mb-6 mt-2 text-sm leading-6 text-slate-600">{description}</Text>
              {children}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
