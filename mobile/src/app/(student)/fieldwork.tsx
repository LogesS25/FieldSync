import { useState } from 'react';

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
  { value: 'reports', label: 'Reports' },
];

export default function StudentFieldwork() {
  const [segment, setSegment] = useState<Segment>('daily');

  return (
    <ScreenContainer scroll>
      <PageHeader icon="briefcase-outline" title="Fieldwork" />
      <SegmentedTabs options={SEGMENTS} value={segment} onChange={setSegment} />

      {segment === 'daily' ? <DailyReportsPanel /> : null}
      {segment === 'attendance' ? <AttendancePanel /> : null}
      {segment === 'reports' ? <ReportsPanel /> : null}
    </ScreenContainer>
  );
}
