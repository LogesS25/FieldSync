import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { MenuRow } from '@/components/menu-row';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SectionTitle } from '@/components/ui/section-title';
import { WorkspaceHero } from '@/components/workspace-hero';
import * as attendanceService from '@/services/attendance';
import * as competencies from '@/services/competencies';
import * as dailyReportsService from '@/services/dailyreports';
import * as practicumService from '@/services/practicums';
import * as reportsService from '@/services/reports';
import { useAuthStore } from '@/stores/auth-store';

function openReview(tab: 'attendance' | 'daily' | 'evaluations' | 'competencies') {
  router.navigate({ pathname: '/(supervisor)/review', params: { tab } });
}

export default function SupervisorDashboard() {
  const user = useAuthStore((state) => state.user);
  const firstName = user?.fullName.trim().split(/\s+/)[0];
  const students = useQuery({ queryKey: ['students'], queryFn: practicumService.listMyStudents });
  const attendance = useQuery({ queryKey: ['attendance', 'pending'], queryFn: attendanceService.listPendingAttendance });
  const reports = useQuery({ queryKey: ['daily-reports', 'pending'], queryFn: dailyReportsService.listPendingDailyReports });
  const consolidated = useQuery({ queryKey: ['consolidated-reports', 'pending'], queryFn: reportsService.listPendingConsolidatedReports });
  const competencyQueue = useQuery({ queryKey: competencies.PENDING_COMPETENCIES_KEY, queryFn: competencies.listPending });
  const queues = [attendance, reports, consolidated, competencyQueue];
  const loading = queues.some((queue) => queue.isLoading);
  const queueError = queues.some((queue) => queue.isError);
  const attendanceCount = attendance.data?.length ?? 0;
  const dailyCount = reports.data?.length ?? 0;
  const consolidatedCount = consolidated.data?.length ?? 0;
  const competencyCount = competencyQueue.data?.length ?? 0;
  const reviewQueues = [
    { tab: 'attendance', label: 'Attendance', description: 'Morning and evening sessions', count: attendanceCount, icon: 'calendar-outline' },
    { tab: 'daily', label: 'Daily reports', description: 'Handwritten field reports', count: dailyCount, icon: 'document-text-outline' },
    { tab: 'evaluations', label: 'Consolidated reports', description: 'End-of-practicum summaries', count: consolidatedCount, icon: 'albums-outline' },
    { tab: 'competencies', label: 'Competencies', description: 'Individual fieldwork demonstrations', count: competencyCount, icon: 'ribbon-outline' },
  ] as const;
  const total = reviewQueues.reduce((sum, queue) => sum + queue.count, 0);

  return (
    <ScreenContainer scroll>
      <PageHeader title={firstName ? `Welcome back, ${firstName}.` : 'Your workspace'} />
      <WorkspaceHero
        label={user?.role === 'agency_supervisor' ? 'Agency supervision' : 'Faculty supervision'}
        title="Your review desk"
        description={loading || queueError ? 'Review submissions from your assigned students.'
          : total === 0 ? 'You’re all caught up on reviews.'
          : `${total} ${total === 1 ? 'submission is' : 'submissions are'} ready for your review.`}
        action="Open review queue"
        onAction={() => openReview(reviewQueues.find((queue) => queue.count > 0)?.tab ?? 'daily')}
      />
      <View className="gap-7 lg:flex-row lg:items-start lg:gap-5">
        <View className="min-w-0 lg:flex-[1.25]">
          <SectionTitle title="Review queues" />
          {loading ? <LoadingState /> : queueError ? <ErrorState onRetry={() => queues.forEach((queue) => queue.refetch())} /> : (
            <View className="gap-2">
              {reviewQueues.map((queue) => (
                <MenuRow key={queue.tab} icon={queue.icon} label={queue.label} description={queue.description}
                  detail={String(queue.count)} onPress={() => openReview(queue.tab)} />
              ))}
            </View>
          )}
        </View>
        <View className="min-w-0 lg:flex-1">
          <SectionTitle title="Your students" />
          {students.isLoading ? <LoadingState /> : students.isError ? <ErrorState onRetry={() => students.refetch()} />
            : students.data?.length ? (
              <Card className="mb-2">
                {students.data.slice(0, 4).map((student, index) => (
                  <View key={student.practicumId} className={`flex-row items-center gap-3 py-2.5 ${index > 0 ? 'mt-1 border-t border-slate-200 pt-3.5' : ''}`}>
                    <Avatar name={student.studentName} />
                    <View className="min-w-0 flex-1">
                      <Text className="text-[14px] font-semibold text-slate-900">{student.studentName}</Text>
                      <Text className="mt-0.5 text-xs text-slate-600">{student.agencyName ?? student.institutionName}</Text>
                    </View>
                  </View>
                ))}
              </Card>
            ) : (
              <View className="mb-2">
                <EmptyState icon="people-outline" title="No students yet" description="Students appear here once both supervisors accept their team request." />
              </View>
            )}
          <MenuRow icon="people-outline" label="Open Team" onPress={() => router.navigate({ pathname: '/(supervisor)/team', params: { tab: 'students' } })} />
        </View>
      </View>
    </ScreenContainer>
  );
}
