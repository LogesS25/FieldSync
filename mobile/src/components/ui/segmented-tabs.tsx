import { Pressable, Text, View } from 'react-native';

interface SegmentedTabsProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}

export function SegmentedTabs<T extends string>({ options, value, onChange, label }: SegmentedTabsProps<T>) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="mb-5 flex-row self-stretch rounded-2xl border border-slate-200 bg-paper p-1 sm:self-start lg:mb-6">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            aria-selected={active}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            className={`min-h-[42px] flex-1 items-center justify-center rounded-xl px-2 py-2 sm:flex-none sm:px-5 ${active ? 'bg-pine' : 'active:bg-brand-50'}`}
          >
            <Text className={`text-center text-[12px] font-semibold sm:text-sm ${active ? 'text-paper' : 'text-slate-600'}`}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
