import { Text, TextInput, type TextInputProps, View } from 'react-native';

interface LabeledInputProps extends TextInputProps {
  label: string;
  error?: string;
}

export function LabeledInput({ label, error, ...inputProps }: LabeledInputProps) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-slate-700">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        className={`min-h-[46px] rounded-xl border bg-canvas px-3.5 py-3 text-slate-900 focus:border-brand-500 ${
          error ? 'border-rose-300' : 'border-slate-200'
        } ${inputProps.multiline ? 'min-h-[105px] align-top' : ''}`}
        placeholderTextColor="#657064"
        {...inputProps}
      />
      {error ? <Text accessibilityRole="alert" className="mt-1.5 text-sm text-red-700">{error}</Text> : null}
    </View>
  );
}
