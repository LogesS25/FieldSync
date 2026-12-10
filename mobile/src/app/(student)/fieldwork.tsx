import { router, useLocalSearchParams } from 'expo-router';

import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { AttendancePanel } from '@/features/fieldwork/attendance-panel';
import { DailyReportsPanel } from '@/features/fieldwork/daily-reports-panel';
import { ReportsPanel } from '@/features/fieldwork/reports-panel';

type Segment = 'daily' | 'attendance' | 'reports';

const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'daily', label: 'Daily Reports' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'reports', label: 'Consolidated' },
];

export default function StudentFieldwork() {
  const { tab, focus } = useLocalSearchParams<{ tab?: string; focus?: string }>();
  const segment = SEGMENTS.find(({ value }) => value === tab)?.value ?? 'daily';

  return (
    <ScreenContainer scroll>
      <PageHeader icon="briefcase-outline" title="Fieldwork" description="Record attendance and manage your practicum reports." />
      <SegmentedTabs options={SEGMENTS} value={segment} label="Fieldwork views" onChange={(next) => router.setParams({ tab: next })} />

      {segment === 'daily' ? <DailyReportsPanel /> : null}
      {segment === 'attendance' ? <AttendancePanel prioritizeHistory={focus === 'corrections'} /> : null}
      {segment === 'reports' ? <ReportsPanel /> : null}
    </ScreenContainer>
  );
}
