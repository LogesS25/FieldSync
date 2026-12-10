import { Ionicons } from '@expo/vector-icons';
import { Text, View } from 'react-native';

import { colors } from '@/lib/theme';

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <View className="flex-row items-center gap-3">
      <View className={`h-9 w-9 items-center justify-center rounded-xl ${light ? 'bg-leaf' : 'bg-pine'}`}>
        <Ionicons name="leaf-outline" color={light ? colors.forest : colors.leaf} size={21} />
      </View>
      <Text className={`text-[21px] font-bold tracking-tight ${light ? 'text-paper' : 'text-pine'}`}>FieldSync</Text>
    </View>
  );
}
