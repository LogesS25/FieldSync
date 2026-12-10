import { PageHeader } from '@/components/ui/page-header';
import { ScreenContainer } from '@/components/ui/screen-container';
import { StudentCompetenciesPanel } from '@/features/competencies/student-panel';

export default function StudentCompetencies() {
  return (
    <ScreenContainer scroll>
      <PageHeader icon="ribbon-outline" title="Competencies" description="Record how you apply your skills in the field and track supervisor review." />
      <StudentCompetenciesPanel />
    </ScreenContainer>
  );
}
