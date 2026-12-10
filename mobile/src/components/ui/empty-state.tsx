import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
}

export function EmptyState({ title, description, icon = 'file-tray-outline' }: EmptyStateProps) {
  return (
    <View className="items-center rounded-[22px] border border-dashed border-slate-300 bg-paper px-5 py-8">
      <View className="mb-3 h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
        <Ionicons name={icon} size={20} color="#2d604a" />
      </View>
      <Text className="text-center text-base font-semibold text-slate-900">{title}</Text>
      {description ? (
        <Text className="mt-1 max-w-sm text-center text-sm leading-5 text-slate-600">{description}</Text>
      ) : null}
    </View>
  );
}
