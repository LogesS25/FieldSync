import { RequireRole } from '@/components/require-role';
import { WorkspaceTabs } from '@/components/workspace-tabs';

export default function StudentLayout() {
  return (
    <RequireRole allowedRoles={['student']}>
      <WorkspaceTabs role="student" />
    </RequireRole>
  );
}
