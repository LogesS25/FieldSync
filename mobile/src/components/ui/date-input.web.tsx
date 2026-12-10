import { createElement } from 'react';
import { Text, View } from 'react-native';

interface DateInputProps {
  label: string;
  value: string;
  mode?: 'date' | 'time';
  onChange: (value: string) => void;
  error?: string;
}

// react-native-web renders inside the DOM, so on web we use the browser's
// native <input type="date"> (calendar picker built in) instead of
// reimplementing one. `createElement` with a string tag sidesteps
// react-native's JSX.IntrinsicElements typings, which don't include raw DOM
// elements — this file only ever runs on web (Metro resolves `.web.tsx`
// over `.tsx` for web builds), so that's the whole point of it existing.
export function DateInput({ label, value, onChange, error, mode = 'date' }: DateInputProps) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-medium text-slate-700">{label}</Text>
      {createElement('input', {
        type: mode,
        'aria-label': label,
        'aria-invalid': Boolean(error),
        value,
        onChange: (e: { target: { value: string } }) => onChange(e.target.value),
        style: {
          border: `1px solid ${error ? '#fda4af' : '#e2e5d9'}`,
          borderRadius: 12,
          minHeight: 46,
          minWidth: 0,
          padding: '10px 14px',
          fontSize: 15,
          color: '#252f27',
          backgroundColor: '#f6f5ee',
          width: '100%',
          fontFamily: 'inherit',
        },
      })}
      {error ? <Text className="mt-1.5 text-sm text-red-600">{error}</Text> : null}
    </View>
  );
}
