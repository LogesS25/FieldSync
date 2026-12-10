import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { ReportPdfPicker } from '@/features/fieldwork/report-pdf-picker';
import { dailyReportSchema, type DailyReportFormValues } from '@/features/fieldwork/schemas';
import { ApiError } from '@/lib/api-client';
import { openAuthenticatedFile } from '@/lib/open-file';
import * as dailyReportsService from '@/services/dailyreports';
import type { PickedFile } from '@/services/dailyreports';
import { useAuthStore } from '@/stores/auth-store';
import type { DailyReport } from '@/types/dailyreport';
import type { ReviewDecision } from '@/types/fieldwork';

const STATUS_TONE: Record<ReviewDecision, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

export function DailyReportsPanel() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [previewError, setPreviewError] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['daily-reports', 'mine'],
    queryFn: dailyReportsService.listMyDailyReports,
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<DailyReportFormValues>({
    resolver: zodResolver(dailyReportSchema),
    defaultValues: { reportDate: '' },
  });

  const mutation = useMutation({
    mutationFn: (values: DailyReportFormValues) => {
      if (!pickedFile) throw new Error('no file picked');
      return dailyReportsService.submitDailyReport({ reportDate: values.reportDate, file: pickedFile });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['daily-reports', 'mine'] });
      reset({ reportDate: '' });
      setPickedFile(null);
    },
  });

  const onSubmit = handleSubmit((values) => mutation.mutate(values));

  const viewFile = async (report: DailyReport) => {
    if (!accessToken) return;
    setPreviewError(false);
    try {
      await openAuthenticatedFile(dailyReportsService.dailyReportFileUrl(report.id), accessToken, report.filename);
    } catch {
      setPreviewError(true);
    }
  };

  return (
    <View className="gap-6 lg:flex-row lg:items-start">
      <View className="min-w-0 lg:max-w-[430px] lg:flex-1">
        <Card>
          <SectionTitle title="Upload a daily report" description="Choose a PDF of your handwritten report. Maximum size is 20 MiB." />
          <Controller
            control={control}
            name="reportDate"
            render={({ field: { onChange, value } }) => (
              <DateInput label="Report date" value={value} onChange={onChange} error={errors.reportDate?.message} />
            )}
          />

          <ReportPdfPicker file={pickedFile} onChange={setPickedFile} disabled={mutation.isPending} />

          {mutation.isError ? (
            <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
              <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
              <Text className="flex-1 text-sm text-rose-600">
                {mutation.error instanceof ApiError ? mutation.error.message : 'Something went wrong. Please try again.'}
              </Text>
            </View>
          ) : null}

          <PrimaryButton
            label="Submit Report"
            onPress={onSubmit}
            disabled={mutation.isPending || !pickedFile}
            loading={mutation.isPending}
          />
        </Card>
      </View>
      <View className="min-w-0 lg:flex-[1.2]">
        <SectionTitle title="Submitted reports" />
        {previewError ? (
          <Text accessibilityRole="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            Could not open this PDF. Try opening it again.
          </Text>
        ) : null}
        {isLoading ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !data || data.length === 0 ? (
          <EmptyState
            icon="document-text-outline"
            title="No reports submitted yet"
            description="Reports you submit will show up here."
          />
        ) : (
          <View className="gap-3">
            {data.map((report) => (
              <ReportCard key={report.id} report={report} onView={() => viewFile(report)} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function ReportCard({ report, onView }: { report: DailyReport; onView: () => void }) {
  const queryClient = useQueryClient();
  const [isCorrecting, setCorrecting] = useState(false);
  const [replacement, setReplacement] = useState<PickedFile | null>(null);
  const isRejected = report.agencyStatus === 'rejected' || report.facultyStatus === 'rejected';
  const resubmit = useMutation({
    mutationFn: (file: PickedFile) => dailyReportsService.resubmitDailyReport(report.id, report.revision, file),
    onSuccess: () => {
      setCorrecting(false);
      setReplacement(null);
      return queryClient.invalidateQueries({ queryKey: ['daily-reports', 'mine'] });
    },
  });
  return (
    <Card>
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-medium text-slate-800">{report.reportDate}</Text>
        <View className="flex-row flex-wrap gap-2">
          <Badge label={`Agency: ${report.agencyStatus}`} tone={STATUS_TONE[report.agencyStatus]} />
          <Badge label={`Faculty: ${report.facultyStatus}`} tone={STATUS_TONE[report.facultyStatus]} />
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${report.filename}`} onPress={onView} className="min-h-10 flex-row items-center gap-1.5 self-start active:opacity-70">
        <Ionicons name="document-attach-outline" size={14} color="#2d604a" />
        <Text numberOfLines={2} className="shrink text-sm font-medium text-brand-600">{report.filename}</Text>
      </Pressable>
      {isRejected ? (
        <View className="mt-3 gap-3">
          {report.rejectionComment ? (
            <Text className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{report.rejectionComment}</Text>
          ) : null}
          {isCorrecting ? (
            <>
              <ReportPdfPicker replacement file={replacement} onChange={setReplacement} disabled={resubmit.isPending} />
              {resubmit.isError ? (
                <Text accessibilityRole="alert" className="text-sm text-rose-700">
                  {resubmit.error instanceof ApiError ? resubmit.error.message : 'Could not resubmit this report.'}
                </Text>
              ) : null}
              <PrimaryButton label="Resubmit report" disabled={!replacement} loading={resubmit.isPending}
                onPress={() => { if (replacement) resubmit.mutate(replacement); }} />
              <PrimaryButton label="Cancel" variant="outline" disabled={resubmit.isPending} onPress={() => {
                setCorrecting(false);
                setReplacement(null);
                resubmit.reset();
              }} />
            </>
          ) : (
            <PrimaryButton label="Replace rejected PDF" variant="outline" onPress={() => setCorrecting(true)} />
          )}
        </View>
      ) : null}
    </Card>
  );
}
