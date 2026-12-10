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
import * as competencies from '@/services/competencies';

export function CompetencyReviewPanel() {
  const client = useQueryClient();
  const names = useAssignedStudentNames();
  const pending = useQuery({ queryKey: competencies.PENDING_COMPETENCIES_KEY, queryFn: competencies.listPending });
  const decision = useMutation({
    mutationFn: (args: Parameters<typeof competencies.review>) => competencies.review(...args),
    onSuccess: () => client.invalidateQueries({ queryKey: competencies.PENDING_COMPETENCIES_KEY }),
  });

  return (
    <View className="w-full max-w-[800px]">
      <SectionTitle title="Competency review" description="Review individual fieldwork demonstrations submitted by your students." />
      {pending.isLoading ? <LoadingState /> : pending.isError ? <ErrorState onRetry={() => pending.refetch()} /> : pending.data?.length ? (
        <View className="gap-3">
          {pending.data.map((record) => (
            <Card key={`${record.id}-${record.revision}`}>
              <ReviewRecordHeading studentName={names.get(record.practicumId)} detail={record.demonstratedOn} />
              <Text className="mb-2 font-semibold text-slate-900">{record.competencyName}</Text>
              {record.evidence ? <Text className="mb-3 text-sm leading-5 text-slate-700">{record.evidence}</Text> : null}
              {decision.isError && decision.variables?.[0] === record.id ? (
                <Text accessibilityRole="alert" className="mb-3 text-sm text-rose-700">
                  {decision.error instanceof ApiError ? decision.error.message : 'Could not save the review. Try again.'}
                </Text>
              ) : null}
              <ReviewActions pending={decision.isPending}
                onReview={(status, comment) => decision.mutate([record.id, record.revision, status, comment])} />
            </Card>
          ))}
        </View>
      ) : <EmptyState icon="ribbon-outline" title="No competency demonstrations to review" />}
    </View>
  );
}
