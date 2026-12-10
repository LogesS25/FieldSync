import { apiRequest } from '@/lib/api-client';
import type { ReviewDecision } from '@/types/fieldwork';

export interface Competency {
  id: string;
  name: string;
  description: string;
}

export interface DemonstrationEvidence {
  demonstratedOn: string;
  evidence: string;
}

export interface Demonstration extends DemonstrationEvidence {
  id: string;
  practicumId: string;
  competencyId: string;
  competencyName: string;
  revision: number;
  agencyStatus: ReviewDecision;
  facultyStatus: ReviewDecision;
  rejectionComment: string | null;
}

export interface Rejection extends DemonstrationEvidence {
  revision: number;
  comment: string;
  reviewedAt: string;
}

export const CATALOG_KEY = ['competencies', 'catalog'] as const;
export const DEMONSTRATIONS_KEY = ['competencies', 'demonstrations'] as const;
export const PENDING_COMPETENCIES_KEY = ['competencies', 'pending'] as const;

const demonstrations = '/competency-demonstrations';

export function listCatalog(): Promise<Competency[]> {
  return apiRequest('/competencies/mine');
}

export function listDemonstrations(): Promise<Demonstration[]> {
  return apiRequest(demonstrations);
}

export function listPending(): Promise<Demonstration[]> {
  return apiRequest(`${demonstrations}/pending`);
}

export function submit(competencyId: string, evidence: DemonstrationEvidence): Promise<Demonstration> {
  return apiRequest(demonstrations, { method: 'POST', body: { ...evidence, competencyId } });
}

export function resubmit(id: string, revision: number, evidence: DemonstrationEvidence): Promise<Demonstration> {
  return apiRequest(`${demonstrations}/${id}/resubmit`, { method: 'POST', body: { ...evidence, revision } });
}

export function review(id: string, revision: number, decision: Exclude<ReviewDecision, 'pending'>, comment?: string): Promise<Demonstration> {
  return apiRequest(`${demonstrations}/${id}/review`, { method: 'POST', body: { decision, revision, comment } });
}

export function listRejections(id: string): Promise<Rejection[]> {
  return apiRequest(`${demonstrations}/${id}/history`);
}
