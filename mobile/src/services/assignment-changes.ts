import { apiRequest } from '@/lib/api-client';
import type { ReviewDecision } from '@/types/fieldwork';

interface AssignmentSelection {
  agencyId: string;
  facultySupervisorId: string;
  agencySupervisorId: string;
  reason: string;
}

interface AssignmentChange extends AssignmentSelection {
  id: string;
  status: ReviewDecision;
  createdAt: string;
}

export function listMyAssignmentChanges(): Promise<AssignmentChange[]> {
  return apiRequest('/assignment-changes/me');
}

export function requestAssignmentChange(selection: AssignmentSelection): Promise<AssignmentChange> {
  return apiRequest('/assignment-changes', { method: 'POST', body: selection });
}
