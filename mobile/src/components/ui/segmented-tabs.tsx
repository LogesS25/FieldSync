import { Pressable, Text, View } from 'react-native';

interface SegmentedTabsProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

// A connected pill-group tab switcher (iOS-style segmented control) for
// screens that consolidate several related record types under one nav
// destination (e.g. Daily Reports / Attendance / Reports under "Fieldwork")
// instead of each getting its own nav slot. Visually distinct from
// PillSelect (that's a multi-option picker for form fields; this is a view
// switcher, always exactly one active segment, no label wrapping).
export function SegmentedTabs<T extends string>({ options, value, onChange }: SegmentedTabsProps<T>) {
  return (
    <View className="mb-5 flex-row rounded-xl bg-slate-100 p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            className={`flex-1 items-center rounded-lg py-2 ${active ? 'bg-white shadow-sm shadow-slate-300' : ''}`}
          >
            <Text
              numberOfLines={1}
              className={`text-[13px] font-semibold ${active ? 'text-brand-700' : 'text-slate-500'}`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
