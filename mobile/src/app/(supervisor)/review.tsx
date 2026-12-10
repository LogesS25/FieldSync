import { router, useLocalSearchParams } from 'expo-router';

import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { CompetencyReviewPanel } from '@/features/competencies/review-panel';
import { AttendanceReviewPanel } from '@/features/fieldwork/attendance-review-panel';
import { DailyReportsReviewPanel } from '@/features/fieldwork/daily-reports-review-panel';
import { EvaluationsPanel } from '@/features/fieldwork/evaluations-panel';

type Segment = 'daily' | 'attendance' | 'evaluations' | 'competencies';

const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'daily', label: 'Daily Reports' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'evaluations', label: 'Consolidated' },
  { value: 'competencies', label: 'Competencies' },
];

export default function SupervisorReview() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const segment = SEGMENTS.find(({ value }) => value === tab)?.value ?? 'daily';

  return (
    <ScreenContainer scroll>
      <PageHeader icon="checkmark-done-circle-outline" title="Review" description="Review submissions from the students assigned to you." />
      <SegmentedTabs options={SEGMENTS} value={segment} label="Review queues" onChange={(next) => router.setParams({ tab: next })} />

      {segment === 'daily' ? <DailyReportsReviewPanel /> : null}
      {segment === 'attendance' ? <AttendanceReviewPanel /> : null}
      {segment === 'evaluations' ? <EvaluationsPanel /> : null}
      {segment === 'competencies' ? <CompetencyReviewPanel /> : null}
    </ScreenContainer>
  );
}
