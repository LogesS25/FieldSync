import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

interface MenuRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  description?: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
}

export function MenuRow({ icon, label, description, onPress, tone = 'default' }: MenuRowProps) {
  const isDanger = tone === 'danger';
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-2xl border border-slate-100 bg-white px-4 py-3.5 active:bg-slate-50"
    >
      <View className={`h-10 w-10 items-center justify-center rounded-xl ${isDanger ? 'bg-rose-50' : 'bg-brand-50'}`}>
        <Ionicons name={icon} size={18} color={isDanger ? '#e11d48' : '#4f46e5'} />
      </View>
      <View className="flex-1">
        <Text className={`font-semibold ${isDanger ? 'text-rose-600' : 'text-slate-900'}`}>{label}</Text>
        {description ? <Text className="mt-0.5 text-xs text-slate-500">{description}</Text> : null}
      </View>
      {!isDanger ? <Ionicons name="chevron-forward" size={18} color="#cbd5e1" /> : null}
    </Pressable>
  );
}
