import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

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

const VALID_SEGMENTS: Segment[] = ['students', 'requests', 'feedback'];

export default function SupervisorTeam() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialSegment = VALID_SEGMENTS.includes(tab as Segment) ? (tab as Segment) : 'students';
  const [segment, setSegment] = useState<Segment>(initialSegment);

  return (
    <ScreenContainer scroll>
      <PageHeader icon="people-circle-outline" title="Team" />
      <SegmentedTabs options={SEGMENTS} value={segment} onChange={setSegment} />

      {segment === 'students' ? <StudentsPanel /> : null}
      {segment === 'requests' ? <RequestsPanel /> : null}
      {segment === 'feedback' ? <FeedbackFormPanel /> : null}
    </ScreenContainer>
  );
}
