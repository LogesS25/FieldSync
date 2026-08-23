import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { AttendanceReviewPanel } from '@/features/fieldwork/attendance-review-panel';
import { DailyReportsReviewPanel } from '@/features/fieldwork/daily-reports-review-panel';
import { EvaluationsPanel } from '@/features/fieldwork/evaluations-panel';

type Segment = 'daily' | 'attendance' | 'evaluations';

const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'daily', label: 'Daily Reports' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'evaluations', label: 'Evaluations' },
];

const VALID_SEGMENTS: Segment[] = ['daily', 'attendance', 'evaluations'];

export default function SupervisorReview() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialSegment = VALID_SEGMENTS.includes(tab as Segment) ? (tab as Segment) : 'daily';
  const [segment, setSegment] = useState<Segment>(initialSegment);

  return (
    <ScreenContainer scroll>
      <PageHeader icon="checkmark-done-circle-outline" title="Review" />
      <SegmentedTabs options={SEGMENTS} value={segment} onChange={setSegment} />

      {segment === 'daily' ? <DailyReportsReviewPanel /> : null}
      {segment === 'attendance' ? <AttendanceReviewPanel /> : null}
      {segment === 'evaluations' ? <EvaluationsPanel /> : null}
    </ScreenContainer>
  );
}
