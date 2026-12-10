import type { PropsWithChildren } from 'react';
import { View } from 'react-native';

interface CardProps extends PropsWithChildren {
  className?: string;
}

export function Card({ children, className }: CardProps) {
  return (
    <View className={`rounded-[22px] border border-slate-200 bg-paper p-4 shadow-sm shadow-slate-200/40 sm:p-5 ${className ?? ''}`}>
      {children}
    </View>
  );
}
