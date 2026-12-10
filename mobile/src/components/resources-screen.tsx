import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ScreenContainer } from '@/components/ui/screen-container';
import { openAuthenticatedFile } from '@/lib/open-file';
import { colors } from '@/lib/theme';
import * as manualsService from '@/services/manuals';
import { useAuthStore } from '@/stores/auth-store';

export function ResourcesScreen() {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [previewError, setPreviewError] = useState(false);
  const [opening, setOpening] = useState(false);
  const { data: manual, isLoading, isError, refetch } = useQuery({
    queryKey: ['manuals', 'mine'],
    queryFn: manualsService.getMyManual,
  });

  async function viewManual() {
    if (!accessToken || !manual) return;
    setPreviewError(false);
    setOpening(true);
    try {
      await openAuthenticatedFile(manualsService.manualFileUrl(manual.id), accessToken, manual.filename);
    } catch {
      setPreviewError(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <ScreenContainer scroll>
      <PageHeader icon="book-outline" title="Resources" description="Practicum guidance from your university." />
      <View className="max-w-[680px]">
        {isLoading ? <LoadingState /> : isError ? <ErrorState onRetry={() => refetch()} /> : !manual ? (
          <EmptyState icon="book-outline" title="No manual available yet" description="Your university’s manual will appear here once it’s available." />
        ) : (
          <Card>
            <View className="mb-4 flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
                <Ionicons name="document-text-outline" size={20} color={colors.fern} />
              </View>
              <View className="min-w-0 flex-1">
                <Text className="font-semibold text-slate-900">{manual.filename}</Text>
                <Text className="mt-0.5 text-xs text-slate-600">Updated {new Date(manual.updatedAt).toLocaleDateString()}</Text>
              </View>
            </View>
            {previewError ? (
              <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">Could not open the manual. Try again.</Text>
            ) : null}
            <PrimaryButton label="View manual" onPress={viewManual} loading={opening} />
          </Card>
        )}
      </View>
    </ScreenContainer>
  );
}
