import { Ionicons } from '@expo/vector-icons';
import type { PropsWithChildren, ReactNode } from 'react';
import { Text, View } from 'react-native';

import { colors, displayStyle } from '@/lib/theme';

interface PageHeaderProps extends PropsWithChildren {
  title: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  action?: ReactNode;
}

export function PageHeader({ title, description, icon, action, children }: PageHeaderProps) {
  return (
    <View className="mb-6 flex-row flex-wrap items-end justify-between gap-3 lg:mb-7">
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-3">
          {icon ? (
            <View className="h-10 w-10 items-center justify-center rounded-xl border border-brand-100 bg-brand-50">
              <Ionicons name={icon} size={19} color={colors.fern} />
            </View>
          ) : null}
          <Text accessibilityRole="header" className="shrink text-[34px] leading-[39px] text-pine lg:text-[44px] lg:leading-[50px]" style={displayStyle}>
            {title}
          </Text>
        </View>
        {description ? <Text className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{description}</Text> : null}
        {children}
      </View>
      {action}
    </View>
  );
}
