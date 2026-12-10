import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { SectionTitle } from '@/components/ui/section-title';
import { ReviewActions } from '@/features/fieldwork/review-actions';
import { ReviewRecordHeading, useAssignedStudentNames } from '@/features/fieldwork/review-record';
import { ApiError } from '@/lib/api-client';
import { openAuthenticatedFile } from '@/lib/open-file';
import * as dailyReportsService from '@/services/dailyreports';
import { useAuthStore } from '@/stores/auth-store';
import type { ReportReview } from '@/types/fieldwork';
import type { DailyReport } from '@/types/dailyreport';

export function DailyReportsReviewPanel() {
  const queryClient = useQueryClient();
  const studentNames = useAssignedStudentNames();
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const [failedPreviewID, setFailedPreviewID] = useState<string | null>(null);
  const isAgency = user?.role === 'agency_supervisor';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['daily-reports', 'pending'],
    queryFn: dailyReportsService.listPendingDailyReports,
  });

  const mutation = useMutation({
    mutationFn: ({ id, ...review }: ReportReview & { id: string }) =>
      isAgency
        ? dailyReportsService.agencyReviewDailyReport(id, review)
        : dailyReportsService.facultyReviewDailyReport(id, review),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['daily-reports', 'pending'] }),
  });

  const viewFile = async (report: DailyReport) => {
    if (!accessToken) return;
    setFailedPreviewID(null);
    try {
      await openAuthenticatedFile(dailyReportsService.dailyReportFileUrl(report.id), accessToken, report.filename);
    } catch {
      setFailedPreviewID(report.id);
    }
  };

  return (
    <View className="w-full max-w-[800px]">
      <SectionTitle
        title="Daily report queue"
        description={isAgency ? 'Review each submission before it goes to faculty.' : 'These submissions have already been approved by the agency supervisor.'}
      />

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon="checkmark-done-outline"
          title="Nothing to review"
          description="Reports awaiting your approval will show up here."
        />
      ) : (
        <View className="gap-3">
          {data.map((report) => (
            <Card key={report.id}>
              <ReviewRecordHeading studentName={studentNames.get(report.practicumId)} detail={report.reportDate} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${report.filename}`}
                onPress={() => viewFile(report)}
                className="mb-3 flex-row items-center gap-1.5 self-start active:opacity-70"
              >
                <Ionicons name="document-attach-outline" size={14} color="#2d604a" />
                <Text numberOfLines={2} className="shrink text-sm font-medium text-brand-600">{report.filename}</Text>
              </Pressable>
              {failedPreviewID === report.id ? (
                <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">Could not open this PDF. Try again.</Text>
              ) : null}
              {mutation.isError && mutation.variables?.id === report.id ? (
                <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">
                  {mutation.error instanceof ApiError && mutation.error.status < 500
                    ? mutation.error.message : 'Could not save this review. Please try again.'}
                </Text>
              ) : null}
              <ReviewActions
                key={report.revision}
                pending={mutation.isPending}
                onReview={(decision, comment) => mutation.mutate({ id: report.id, revision: report.revision, decision, comment })}
              />
            </Card>
          ))}
        </View>
      )}
    </View>
  );
}
