import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LabeledInput } from '@/components/ui/labeled-input';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionTitle } from '@/components/ui/section-title';
import { displayAttendanceTime } from '@/features/fieldwork/attendance-time';
import { ReviewRecordHeading, useAssignedStudentNames } from '@/features/fieldwork/review-record';
import { ApiError } from '@/lib/api-client';
import * as attendanceService from '@/services/attendance';
import { useAuthStore } from '@/stores/auth-store';
import type { AttendanceRecord } from '@/types/fieldwork';

export function AttendanceReviewPanel() {
  const queryClient = useQueryClient();
  const studentNames = useAssignedStudentNames();
  const user = useAuthStore((state) => state.user);
  const isAgency = user?.role === 'agency_supervisor';
  const [rejecting, setRejecting] = useState<AttendanceRecord | null>(null);
  const [comment, setComment] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance', 'pending'],
    queryFn: attendanceService.listPendingAttendance,
  });

  const mutation = useMutation({
    mutationFn: ({ id, ...review }: { id: string; revision: number; decision: 'approved' | 'rejected'; comment?: string }) =>
      isAgency ? attendanceService.agencyReviewAttendance(id, review) : attendanceService.facultyReviewAttendance(id, review),
    onSuccess: async (_record, review) => {
      if (review.decision === 'rejected') setRejecting(null);
      await queryClient.invalidateQueries({ queryKey: ['attendance', 'pending'] });
    },
  });

  return (
    <View className="w-full max-w-[800px]">
      <SectionTitle
        title="Attendance queue"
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
          description="Attendance awaiting your approval will show up here."
        />
      ) : (
        <View className="gap-3">
          {data.map((record) => (
            <Card key={record.id}>
              <ReviewRecordHeading
                studentName={studentNames.get(record.practicumId)}
                detail={`${record.attendanceDate} · ${record.session}${record.hours ? ` · ${record.hours} hours` : ''}`}
              />
              {record.signedInAt && record.signedOutAt ? (
                <Text className="mb-3 text-sm text-slate-700">
                  Signed in {displayAttendanceTime(record.signedInAt)} · Signed out {displayAttendanceTime(record.signedOutAt)}
                </Text>
              ) : null}
              {mutation.isError && mutation.variables?.id === record.id ? (
                <Text className="mb-3 text-sm text-rose-700" accessibilityRole="alert">
                  {mutation.error instanceof ApiError && mutation.error.status < 500
                    ? mutation.error.message
                    : 'Could not save this review. Please try again.'}
                </Text>
              ) : null}
              {rejecting?.id === record.id && rejecting.revision === record.revision ? (
                <View>
                  <LabeledInput
                    label="Correction needed"
                    placeholder="Describe what the student should correct"
                    multiline
                    maxLength={2000}
                    value={comment}
                    onChangeText={setComment}
                    editable={!mutation.isPending}
                  />
                  <View className="flex-row gap-3">
                    <View className="flex-1">
                      <PrimaryButton
                        label="Cancel"
                        variant="outline"
                        disabled={mutation.isPending}
                        onPress={() => {
                          setRejecting(null);
                          mutation.reset();
                        }}
                      />
                    </View>
                    <View className="flex-1">
                      <PrimaryButton
                        label="Send correction"
                        variant="danger"
                        disabled={!comment.trim() || mutation.isPending}
                        loading={mutation.isPending && mutation.variables?.id === record.id}
                        onPress={() => mutation.mutate({
                          id: record.id,
                          revision: record.revision,
                          decision: 'rejected',
                          comment: comment.trim(),
                        })}
                      />
                    </View>
                  </View>
                </View>
              ) : (
                <View className="flex-row gap-3">
                  <View className="flex-1">
                    <PrimaryButton
                      label="Approve"
                      onPress={() => mutation.mutate({ id: record.id, revision: record.revision, decision: 'approved' })}
                      disabled={mutation.isPending}
                      loading={mutation.isPending && mutation.variables?.id === record.id}
                    />
                  </View>
                  <View className="flex-1">
                    <PrimaryButton
                      label="Reject"
                      variant="danger"
                      onPress={() => {
                        mutation.reset();
                        setComment('');
                        setRejecting(record);
                      }}
                      disabled={mutation.isPending}
                    />
                  </View>
                </View>
              )}
            </Card>
          ))}
        </View>
      )}
    </View>
  );
}
