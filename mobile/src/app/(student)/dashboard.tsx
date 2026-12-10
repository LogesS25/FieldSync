import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { MenuRow } from '@/components/menu-row';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SectionTitle } from '@/components/ui/section-title';
import { WorkspaceHero } from '@/components/workspace-hero';
import { ApiError } from '@/lib/api-client';
import { colors } from '@/lib/theme';
import * as attendanceService from '@/services/attendance';
import * as practicumService from '@/services/practicums';
import { useAuthStore } from '@/stores/auth-store';
import type { PracticumSupervisor } from '@/types/practicum';

function openFieldwork(tab: 'attendance' | 'daily' | 'reports', focus?: 'corrections') {
  router.navigate({ pathname: '/(student)/fieldwork', params: { tab, focus } });
}

function formatDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function StudentDashboard() {
  const firstName = useAuthStore((state) => state.user?.fullName.trim().split(/\s+/)[0]);
  const practicum = useQuery({
    queryKey: ['practicums', 'me'],
    queryFn: practicumService.getMyPracticum,
    retry: (failureCount, err) => !(err instanceof ApiError && err.status === 404) && failureCount < 1,
  });
  const attendance = useQuery({
    queryKey: ['attendance'],
    queryFn: attendanceService.listAttendance,
    enabled: Boolean(practicum.data),
  });

  const data = practicum.data;
  const needsTeam = practicum.error instanceof ApiError && practicum.error.status === 404;
  const corrections = attendance.data?.filter((record) =>
    record.agencyStatus === 'rejected' || record.facultyStatus === 'rejected').length ?? 0;

  return (
    <ScreenContainer scroll>
      <PageHeader title={firstName ? `Welcome back, ${firstName}.` : 'Your fieldwork'} />
      {practicum.isLoading ? <LoadingState /> : null}
      {practicum.isError && !needsTeam && !data ? <ErrorState onRetry={() => practicum.refetch()} /> : null}
      {needsTeam && !data ? (
        <WorkspaceHero
          label="Practicum setup"
          title="Build your fieldwork team"
          description="Choose an agency and invite your agency and faculty supervisors."
          action="Open Team"
          onAction={() => router.navigate('/(student)/supervision')}
        />
      ) : null}
      {data ? (
        <>
          <WorkspaceHero
            label="Your field placement"
            title={data.agencyName ?? 'Your practicum'}
            description={data.institutionName}
            action={corrections > 0 ? 'Review attendance corrections' : 'Open fieldwork'}
            onAction={() => corrections > 0 ? openFieldwork('attendance', 'corrections') : openFieldwork('daily')}
          >
            <View className="mt-3 flex-row flex-wrap items-center gap-2">
              <Badge label="Active practicum" tone="success" />
              <Text className="text-xs font-medium text-brand-100">Started {formatDate(data.startDate)}</Text>
            </View>
          </WorkspaceHero>
          <View className="gap-7 lg:flex-row lg:items-start lg:gap-5">
            <View className="min-w-0 lg:flex-[1.25]">
              <SectionTitle title="Fieldwork tasks" />
              <View className="gap-2">
                <MenuRow icon="calendar-outline" label="Attendance" description="Record a morning or evening session" onPress={() => openFieldwork('attendance')}
                  tone={corrections > 0 ? 'danger' : 'default'}
                  detail={corrections > 0 ? `${corrections} to correct` : undefined} />
                <MenuRow icon="document-text-outline" label="Daily reports" description="Upload a handwritten field report" onPress={() => openFieldwork('daily')} />
                <MenuRow icon="albums-outline" label="Consolidated report" description="Submit or track your practicum summary" onPress={() => openFieldwork('reports')} />
                <MenuRow icon="ribbon-outline" label="Competencies" description="Record a fieldwork demonstration"
                  onPress={() => router.navigate('/(student)/competencies')} />
              </View>
            </View>
            <View className="min-w-0 lg:flex-1">
              <SectionTitle title="Supervision team" />
              <Card className="mb-2">
                {data.supervisors.length ? (
                  data.supervisors.map((supervisor, index) => (
                    <SupervisorRow key={supervisor.id} supervisor={supervisor} divider={index > 0} />
                  ))
                ) : <Text className="text-sm text-slate-600">Supervisor assignments will appear here.</Text>}
              </Card>
              <MenuRow icon="chatbubbles-outline" label="Team and feedback" onPress={() => router.navigate('/(student)/supervision')} />
            </View>
          </View>
        </>
      ) : null}
    </ScreenContainer>
  );
}

function SupervisorRow({ supervisor, divider }: { supervisor: PracticumSupervisor; divider: boolean }) {
  const agency = supervisor.role === 'agency_supervisor';
  return (
    <View className={`flex-row items-center gap-3 py-2.5 ${divider ? 'mt-1 border-t border-slate-200 pt-3.5' : ''}`}>
      <View className={`h-10 w-10 items-center justify-center rounded-xl ${agency ? 'bg-accent-100' : 'bg-brand-100'}`}>
        <Ionicons name={agency ? 'business-outline' : 'school-outline'} size={19} color={agency ? colors.clay : colors.fern} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-semibold text-slate-900">{supervisor.fullName}</Text>
        <Text className="mt-0.5 text-xs font-medium text-slate-600">{agency ? 'Agency supervisor' : 'Faculty supervisor'}</Text>
      </View>
    </View>
  );
}
