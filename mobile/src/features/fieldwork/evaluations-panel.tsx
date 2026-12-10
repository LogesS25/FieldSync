import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { SectionTitle } from '@/components/ui/section-title';
import { ReviewActions } from '@/features/fieldwork/review-actions';
import { ReviewRecordHeading, useAssignedStudentNames } from '@/features/fieldwork/review-record';
import { ApiError } from '@/lib/api-client';
import * as reportsService from '@/services/reports';
import { useAuthStore } from '@/stores/auth-store';
import type { ReportReview } from '@/types/fieldwork';

export function EvaluationsPanel() {
  const queryClient = useQueryClient();
  const studentNames = useAssignedStudentNames();
  const user = useAuthStore((state) => state.user);
  const isAgency = user?.role === 'agency_supervisor';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['consolidated-reports', 'pending'],
    queryFn: reportsService.listPendingConsolidatedReports,
  });

  const mutation = useMutation({
    mutationFn: ({ id, ...review }: ReportReview & { id: string }) =>
      isAgency ? reportsService.agencyReviewReport(id, review) : reportsService.facultyReviewReport(id, review),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['consolidated-reports', 'pending'] }),
  });

  return (
    <View className="w-full max-w-[800px]">
      <SectionTitle
        title="Consolidated report queue"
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
              <ReviewRecordHeading
                studentName={studentNames.get(report.practicumId)}
                detail={`Submitted ${new Date(report.submittedAt).toLocaleDateString()}`}
              />
              <Text className="mb-3 rounded-xl bg-canvas p-3 text-sm leading-6 text-slate-700">{report.summary}</Text>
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
