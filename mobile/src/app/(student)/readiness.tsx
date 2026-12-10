import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SectionTitle } from '@/components/ui/section-title';
import { ApiError, apiRequest } from '@/lib/api-client';

const statuses = {
  met: { label: 'Met', tone: 'success' },
  not_met: { label: 'In progress', tone: 'info' },
  pending_approvals: { label: 'Pending approvals', tone: 'warning' },
  missing_information: { label: 'Missing information', tone: 'warning' },
  unconfigured: { label: 'Minimum not set', tone: 'neutral' },
} as const;

type Measurement = { value: number | null; minimum: number | null; pending: number; status: keyof typeof statuses };
type Readiness = { attendance: Measurement; dailyReports: Measurement; competencies: Measurement; scheduled: number; attended: number };

export default function ReadinessScreen() {
  const query = useQuery({
    queryKey: ['readiness'],
    queryFn: () => apiRequest<Readiness>('/readiness/me'),
    staleTime: 0,
  });
  const data = query.data;
  return (
    <ScreenContainer scroll>
      <PageHeader icon="flag-outline" title="Readiness" description="See your progress against your university’s practicum requirements." />
      {query.isLoading ? <LoadingState /> : query.isError ? (
        query.error instanceof ApiError && query.error.status === 404 ? (
          <EmptyState icon="flag-outline" title="No active practicum" />
        ) : <ErrorState onRetry={() => query.refetch()} />
      ) : data ? (
        <View className="max-w-[840px] gap-3">
          <Requirement title="Attendance" measurement={data.attendance} suffix="%"
            description={data.scheduled ? `${data.attended} of ${data.scheduled} scheduled sessions approved` : 'Your university hasn’t added scheduled sessions.'} />
          <Requirement title="Approved daily reports" measurement={data.dailyReports} />
          <Requirement title="Completed competencies" measurement={data.competencies} description="Each competency is counted once after both supervisors approve a demonstration." />
        </View>
      ) : null}
    </ScreenContainer>
  );
}

function Requirement({ title, measurement, description, suffix = '' }: {
  title: string; measurement: Measurement; description?: string; suffix?: string;
}) {
  const { value, minimum, pending, status } = measurement;
  const format = (number: number) => number.toLocaleString(undefined, { maximumFractionDigits: 2 }) + suffix;
  return (
    <Card>
      <SectionTitle title={title} description={description} />
      <View className="flex-row flex-wrap items-center gap-3">
        {value !== null ? <Text className="text-2xl font-bold text-slate-900">{format(value)}</Text> : null}
        <Badge {...statuses[status]} />
      </View>
      {minimum !== null ? <Text className="mt-2 text-sm text-slate-700">Required minimum {format(minimum)}</Text> : null}
      {pending > 0 ? <Text className="mt-1 text-sm text-slate-700">{pending} awaiting approval</Text> : null}
    </Card>
  );
}
