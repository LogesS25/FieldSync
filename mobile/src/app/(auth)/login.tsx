import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { LabeledInput } from '@/components/ui/labeled-input';
import { PrimaryButton } from '@/components/ui/primary-button';
import { AuthFrame } from '@/features/auth/auth-frame';
import { loginSchema, type LoginFormValues } from '@/features/auth/schemas';
import { ApiError } from '@/lib/api-client';
import { ALLOW_SELF_REGISTRATION } from '@/lib/env';
import * as authService from '@/services/auth';
import { useAuthStore } from '@/stores/auth-store';

export default function LoginScreen() {
  const setSession = useAuthStore((state) => state.setSession);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: LoginFormValues) => authService.login(values.email, values.password),
    onSuccess: (data) => {
      setSession(data.user, data.accessToken, data.refreshToken);
      // Updating the store alone doesn't move the router off the login
      // screen — route to "/" and let index.tsx's role-based redirect send
      // the user to the right dashboard from one place.
      router.replace('/');
    },
  });

  const onSubmit = handleSubmit((values) => mutation.mutate(values));

  return (
    <AuthFrame title="Welcome back" description="Sign in to your field practicum workspace.">
      <Controller
        control={control}
        name="email"
        render={({ field: { onChange, onBlur, value } }) => (
          <LabeledInput
            label="Email"
            autoCapitalize="none"
              autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@university.edu"
            onBlur={onBlur}
            onChangeText={onChange}
            value={value}
            error={errors.email?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="password"
        render={({ field: { onChange, onBlur, value } }) => (
          <LabeledInput
            label="Password"
            autoCapitalize="none"
            autoComplete="password"
            secureTextEntry
              returnKeyType="go"
              onSubmitEditing={mutation.isPending ? undefined : onSubmit}
            placeholder="••••••••"
            onBlur={onBlur}
            onChangeText={onChange}
            value={value}
            error={errors.password?.message}
          />
        )}
      />

      {mutation.isError ? (
        <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
          <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
          <Text className="flex-1 text-sm text-rose-600">
            {mutation.error instanceof ApiError && mutation.error.status === 401
              ? 'Incorrect email or password.'
              : 'Something went wrong. Please try again.'}
          </Text>
        </View>
      ) : null}

      <PrimaryButton
        label="Sign In"
        onPress={onSubmit}
        disabled={mutation.isPending}
        loading={mutation.isPending}
      />

      {ALLOW_SELF_REGISTRATION ? (
        <Link replace href="/(auth)/register" className="mt-6 text-center text-sm font-medium text-brand-600">
          Don&apos;t have an account? Register
        </Link>
      ) : (
        <Text className="mt-6 text-center text-sm text-slate-600">Use the account provided by your pilot coordinator.</Text>
      )}
    </AuthFrame>
  );
}
