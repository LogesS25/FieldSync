import { router, useLocalSearchParams } from 'expo-router';

import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { FeedbackFormPanel } from '@/features/team/feedback-form-panel';
import { RequestsPanel } from '@/features/team/requests-panel';
import { StudentsPanel } from '@/features/team/students-panel';

type Segment = 'students' | 'requests' | 'feedback';

const SEGMENTS: { value: Segment; label: string }[] = [
  { value: 'students', label: 'Students' },
  { value: 'requests', label: 'Requests' },
  { value: 'feedback', label: 'Feedback' },
];

export default function SupervisorTeam() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const segment = SEGMENTS.find(({ value }) => value === tab)?.value ?? 'students';

  return (
    <ScreenContainer scroll>
      <PageHeader icon="people-circle-outline" title="Team" description="Manage team requests and support your assigned students." />
      <SegmentedTabs options={SEGMENTS} value={segment} label="Team views" onChange={(next) => router.setParams({ tab: next })} />

      {segment === 'students' ? <StudentsPanel /> : null}
      {segment === 'requests' ? <RequestsPanel /> : null}
      {segment === 'feedback' ? <FeedbackFormPanel /> : null}
    </ScreenContainer>
  );
}
