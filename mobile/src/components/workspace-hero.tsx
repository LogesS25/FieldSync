import { Ionicons } from '@expo/vector-icons';
import type { PropsWithChildren } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, displayStyle } from '@/lib/theme';

export const fieldworkPhoto = require('../../assets/images/fieldwork-courtyard.jpg');

interface HeroProps extends PropsWithChildren {
  label: string;
  title: string;
  description?: string;
  action: string;
  onAction: () => void;
}

export function WorkspaceHero({ label, title, description, action, onAction, children }: HeroProps) {
  return (
    <View className="mb-7 overflow-hidden rounded-[26px] bg-pine lg:mb-8 lg:min-h-[278px] lg:flex-row">
      <View className="min-w-0 justify-center px-5 py-6 sm:px-7 lg:flex-1 lg:px-8 lg:py-8">
        <Text className="mb-2.5 text-[11px] font-bold uppercase tracking-[2px] text-leaf">{label}</Text>
        <Text accessibilityRole="header" className="text-[32px] leading-[36px] text-paper sm:text-[39px] sm:leading-[44px] lg:text-[45px] lg:leading-[50px]" style={displayStyle}>
          {title}
        </Text>
        {description ? <Text className="mt-2 text-sm leading-6 text-brand-100">{description}</Text> : null}
        {children}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action}
          onPress={onAction}
          className="mt-5 min-h-[44px] flex-row items-center gap-2 rounded-xl bg-leaf px-3.5 py-2.5 active:bg-brand-100 self-start"
        >
          <Text className="font-semibold text-forest">{action}</Text>
          <Ionicons name="arrow-forward" size={17} color={colors.forest} />
        </Pressable>
      </View>
      <View className="h-36 overflow-hidden bg-forest sm:h-44 lg:h-auto lg:w-[44%]" importantForAccessibility="no-hide-descendants">
        <Image source={fieldworkPhoto} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} accessible={false} />
      </View>
    </View>
  );
}
