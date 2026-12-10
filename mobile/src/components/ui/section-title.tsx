import { Text, View } from 'react-native';

import { displayStyle } from '@/lib/theme';

export function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <View className="mb-3">
      <Text accessibilityRole="header" className="text-[26px] leading-8 text-pine" style={displayStyle}>{title}</Text>
      {description ? <Text className="mt-1 text-sm leading-5 text-slate-600">{description}</Text> : null}
    </View>
  );
}
