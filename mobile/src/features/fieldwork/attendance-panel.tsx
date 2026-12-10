import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text, View } from 'react-native';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DateInput } from '@/components/ui/date-input';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PillSelect } from '@/components/ui/pill-select';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { localAttendanceTime, displayAttendanceTime } from '@/features/fieldwork/attendance-time';
import { attendanceSchema, type AttendanceFormValues } from '@/features/fieldwork/schemas';
import { ApiError } from '@/lib/api-client';
import * as attendanceService from '@/services/attendance';
import type { AttendanceRecord, AttendanceSession, ReviewDecision } from '@/types/fieldwork';

const STATUS_TONE: Record<ReviewDecision, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
};

const SESSION_OPTIONS: { value: AttendanceSession; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'evening', label: 'Evening' },
];

export function AttendancePanel({ prioritizeHistory = false }: { prioritizeHistory?: boolean }) {
  const { data: records, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance'],
    queryFn: attendanceService.listAttendance,
  });

  return (
    <View className={`gap-6 lg:flex-row lg:items-start ${prioritizeHistory ? 'flex-col-reverse' : ''}`}>
      <View className="min-w-0 lg:max-w-[430px] lg:flex-1">
        <Card>
          <SectionTitle title="Record attendance" description="Log morning and evening separately. Agency reviews first, then faculty." />
          <AttendanceForm />
        </Card>
      </View>
      <View className="min-w-0 lg:flex-[1.2]">
        <SectionTitle title="Attendance history" />
        {isLoading ? (
          <LoadingState />
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : !records || records.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="No attendance recorded yet"
            description="Days you record will show up here."
          />
        ) : (
          <View className="gap-3">
            {records.map((record) => (
              <AttendanceCard key={record.id + '-' + record.revision} record={record} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

function AttendanceCard({ record }: { record: AttendanceRecord }) {
  const [editing, setEditing] = useState(false);
  const isRejected = record.agencyStatus === 'rejected' || record.facultyStatus === 'rejected';

  return (
    <Card>
      <View className="mb-2 flex-row flex-wrap items-center justify-between gap-2">
        <Text className="font-medium text-slate-800">
          {record.attendanceDate} · <Text className="capitalize">{record.session}</Text>
        </Text>
        {record.signedInAt && record.signedOutAt ? (
          <Text className="text-sm text-slate-600">{displayAttendanceTime(record.signedInAt)}–{displayAttendanceTime(record.signedOutAt)}</Text>
        ) : record.hours ? <Text className="text-sm text-slate-500">{record.hours}h</Text> : null}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Badge label={`Agency: ${record.agencyStatus}`} tone={STATUS_TONE[record.agencyStatus]} />
        <Badge label={`Faculty: ${record.facultyStatus}`} tone={STATUS_TONE[record.facultyStatus]} />
      </View>
      {isRejected ? (
        <View className="mt-4 gap-3">
          {record.rejectionComment ? (
            <View className="rounded-xl bg-rose-50 px-4 py-3">
              <Text className="mb-1 text-sm font-semibold text-rose-800">
                Correction from your {record.facultyStatus === 'rejected' ? 'faculty' : 'agency'} supervisor
              </Text>
              <Text className="text-sm leading-5 text-rose-700">{record.rejectionComment}</Text>
            </View>
          ) : null}
          {editing ? (
            <AttendanceForm record={record} onCancel={() => setEditing(false)} />
          ) : (
            <PrimaryButton label="Correct attendance" variant="outline" onPress={() => setEditing(true)} />
          )}
        </View>
      ) : null}
    </Card>
  );
}

function AttendanceForm({ record, onCancel }: { record?: AttendanceRecord; onCancel?: () => void }) {
  const queryClient = useQueryClient();
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AttendanceFormValues>({
    resolver: zodResolver(attendanceSchema),
    defaultValues: {
      attendanceDate: record?.attendanceDate ?? '',
      session: record?.session ?? 'morning',
      hours: record?.hours?.toString() ?? '',
      signIn: localAttendanceTime(record?.signedInAt),
      signOut: localAttendanceTime(record?.signedOutAt),
    },
  });

  const mutation = useMutation({
    mutationFn: (values: AttendanceFormValues) => {
      const { attendanceDate, session, hours, signIn, signOut } = values;
      const input = {
        attendanceDate, session, hours: hours ? Number(hours) : undefined,
        signedInAt: signIn ? new Date(`${attendanceDate}T${signIn}`).toISOString() : undefined,
        signedOutAt: signOut ? new Date(`${attendanceDate}T${signOut}`).toISOString() : undefined,
      };
      return record
        ? attendanceService.resubmitAttendance(record.id, record.revision, input)
        : attendanceService.createAttendance(input);
    },
    onSuccess: async (updated) => {
      queryClient.setQueryData<AttendanceRecord[]>(['attendance'], (previous) =>
        previous?.map((entry) => entry.id === updated.id ? updated : entry),
      );
      if (!record) reset();
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });

  return (
    <View>
      <Controller
        control={control}
        name="attendanceDate"
        render={({ field: { onChange, value } }) => (
          <DateInput label="Date" value={value} onChange={onChange} error={errors.attendanceDate?.message} />
        )}
      />

      <FormField label="Session" error={errors.session?.message}>
        <Controller
          control={control}
          name="session"
          render={({ field: { onChange, value } }) => (
            <PillSelect options={SESSION_OPTIONS} value={value} onChange={onChange} />
          )}
        />
      </FormField>

      <View className="gap-x-3 sm:flex-row">
        <View className="min-w-0 flex-1">
          <Controller control={control} name="signIn" render={({ field }) => (
            <DateInput mode="time" label="Sign-in time" value={field.value} onChange={field.onChange} />
          )} />
        </View>
        <View className="min-w-0 flex-1">
          <Controller control={control} name="signOut" render={({ field }) => (
            <DateInput mode="time" label="Sign-out time" value={field.value} onChange={field.onChange} error={errors.signOut?.message} />
          )} />
        </View>
      </View>

      <Controller
        control={control}
        name="hours"
        render={({ field: { onChange, onBlur, value } }) => (
          <LabeledInput
            label="Hours (optional)"
            placeholder="e.g. 3.5"
            keyboardType="decimal-pad"
            onBlur={onBlur}
            onChangeText={onChange}
            value={value}
            error={errors.hours?.message}
          />
        )}
      />

      {mutation.isError ? (
        <View className="mb-4 flex-row items-center gap-2 rounded-xl bg-rose-50 px-4 py-3">
          <Ionicons name="alert-circle-outline" size={16} color="#e11d48" />
          <Text className="flex-1 text-sm text-rose-700" accessibilityRole="alert">
            {mutation.error instanceof ApiError && mutation.error.status < 500
              ? mutation.error.message
              : 'Something went wrong. Please try again.'}
          </Text>
        </View>
      ) : null}
      <PrimaryButton
        label={record ? 'Resubmit attendance' : 'Record Attendance'}
        onPress={handleSubmit((values) => mutation.mutate(values))}
        disabled={mutation.isPending}
        loading={mutation.isPending}
      />
      {onCancel ? (
        <View className="mt-2">
          <PrimaryButton label="Cancel" variant="neutral" onPress={onCancel} disabled={mutation.isPending} />
        </View>
      ) : null}
    </View>
  );
}
