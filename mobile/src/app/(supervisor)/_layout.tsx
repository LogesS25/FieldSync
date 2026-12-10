import { RequireRole } from '@/components/require-role';
import { WorkspaceTabs } from '@/components/workspace-tabs';

export default function SupervisorLayout() {
  return (
    <RequireRole allowedRoles={['faculty_supervisor', 'agency_supervisor']}>
      <WorkspaceTabs role="supervisor" />
    </RequireRole>
  );
}
