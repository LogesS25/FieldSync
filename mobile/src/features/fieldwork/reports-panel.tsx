import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { consolidatedReportSchema, type ConsolidatedReportFormValues } from '@/features/fieldwork/schemas';
import { ApiError } from '@/lib/api-client';
import * as reportsService from '@/services/reports';
import type { ReviewDecision } from '@/types/fieldwork';

const STATUS_TONE: Record<ReviewDecision, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function ReportsPanel() {
  const queryClient = useQueryClient();

  const { data: report, isLoading, isError, refetch } = useQuery({
    queryKey: ['consolidated-report', 'me'],
    queryFn: reportsService.getMyConsolidatedReport,
  });
  const { data: deadline, isError: deadlineError, refetch: retryDeadline } = useQuery({
    queryKey: ['consolidated-report', 'deadline'],
    queryFn: reportsService.getConsolidatedReportDeadline,
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ConsolidatedReportFormValues>({
    resolver: zodResolver(consolidatedReportSchema),
    defaultValues: { summary: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: ConsolidatedReportFormValues) => reportsService.submitConsolidatedReport(values.summary),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consolidated-report', 'me'] });
    },
  });

  const resubmitMutation = useMutation({
    mutationFn: (values: ConsolidatedReportFormValues) =>
      reportsService.resubmitConsolidatedReport(report!.id, values.summary, report!.revision),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consolidated-report', 'me'] });
    },
  });

  const onSubmit = handleSubmit((values) => mutation.mutate(values));
  const onResubmit = handleSubmit((values) => resubmitMutation.mutate(values));

  const isRejected = report && (report.agencyStatus === 'rejected' || report.facultyStatus === 'rejected');

  return (
    <View className="w-full max-w-[760px]">
      <SectionTitle title="Consolidated report" description="Submit one summary for your practicum. Agency reviews first, then faculty." />
      {deadlineError ? <ErrorState title="Could not load the submission deadline" onRetry={() => retryDeadline()} /> : null}
      {deadline?.deadline ? (
        <Text className="mb-3 rounded-xl bg-brand-50 p-3 text-sm text-slate-800">
          Submission deadline: {new Date(deadline.deadline).toLocaleString()}
        </Text>
      ) : null}
      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : report ? (
        <View className="gap-4">
          <Card>
            <View className="mb-3 flex-row flex-wrap gap-2">
              <Badge label={`Agency: ${report.agencyStatus}`} tone={STATUS_TONE[report.agencyStatus]} />
              <Badge label={`Faculty: ${report.facultyStatus}`} tone={STATUS_TONE[report.facultyStatus]} />
            </View>
            <Text className="text-sm text-slate-700">{report.summary}</Text>
          </Card>

          {isRejected ? (
            <Card>
              <Text className="mb-1 text-base font-semibold text-slate-900">Resubmit report</Text>
              <Text className="mb-3 text-sm text-slate-500">
                Your report was rejected. Update your summary and resubmit for review.
              </Text>
              {report.rejectionComment ? (
                <Text className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{report.rejectionComment}</Text>
              ) : null}
              <Controller
                control={control}
                name="summary"
                render={({ field: { onChange, onBlur, value } }) => (
                  <LabeledInput
                    label="Summary"
                    placeholder="Summarize your fieldwork for the whole period…"
                    multiline
                    numberOfLines={6}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    error={errors.summary?.message}
                  />
                )}
              />
              {resubmitMutation.isError ? (
                <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
                  <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
                  <Text className="flex-1 text-sm text-rose-600">
                    {resubmitMutation.error instanceof ApiError
                      ? resubmitMutation.error.message
                      : 'Something went wrong. Please try again.'}
                  </Text>
                </View>
              ) : null}
              <PrimaryButton
                label="Resubmit report"
                onPress={onResubmit}
                disabled={resubmitMutation.isPending}
                loading={resubmitMutation.isPending}
              />
            </Card>
          ) : null}
        </View>
      ) : (
        <Card>
          <Controller
            control={control}
            name="summary"
            render={({ field: { onChange, onBlur, value } }) => (
              <LabeledInput
                label="Summary"
                placeholder="Summarize your fieldwork for the whole period…"
                multiline
                numberOfLines={6}
                onBlur={onBlur}
                onChangeText={onChange}
                value={value}
                error={errors.summary?.message}
              />
            )}
          />
          {mutation.isError ? (
            <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
              <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
              <Text className="flex-1 text-sm text-rose-600">
                {mutation.error instanceof ApiError && mutation.error.status < 500
                  ? mutation.error.message
                  : 'Something went wrong. Please try again.'}
              </Text>
            </View>
          ) : null}
          <PrimaryButton
            label="Submit Report"
            onPress={onSubmit}
            disabled={mutation.isPending}
            loading={mutation.isPending}
          />
        </Card>
      )}
    </View>
  );
}
