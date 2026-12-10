import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import { colors } from '@/lib/theme';

interface MenuRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  description?: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
  detail?: string;
}

export function MenuRow({ icon, label, description, onPress, tone = 'default', detail }: MenuRowProps) {
  const isDanger = tone === 'danger';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityHint={description}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-paper px-3.5 py-3 hover:bg-brand-50 active:bg-brand-100 sm:px-4"
    >
      <View className={`h-10 w-10 items-center justify-center rounded-xl ${isDanger ? 'bg-accent-50' : 'bg-brand-50'}`}>
        <Ionicons name={icon} size={19} color={isDanger ? colors.clay : colors.fern} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className={`font-semibold ${isDanger ? 'text-accent-800' : 'text-slate-900'}`}>{label}</Text>
        {description ? <Text className="mt-0.5 text-xs leading-5 text-slate-600">{description}</Text> : null}
      </View>
      {detail ? (
        <Text className={`shrink rounded-full px-2 py-1 text-xs font-semibold ${isDanger ? 'bg-accent-100 text-accent-800' : 'bg-brand-50 text-pine'}`}>
          {detail}
        </Text>
      ) : null}
      <Ionicons name="chevron-forward" size={17} color={colors.muted} />
    </Pressable>
  );
}
