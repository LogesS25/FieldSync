import { apiRequest } from '@/lib/api-client';

export type EvaluationStage = 'interim' | 'final';

interface Mark {
  score: number;
  feedback: string;
  evidenceTypes: string[];
  weightedContribution: number;
}

export interface EvaluationCriterion {
  id: string;
  name: string;
  agency: Mark | null;
  faculty: Mark | null;
  combinedScore: number | null;
}

export interface Evaluation {
  availability: 'missing_policy' | 'missing_competencies' | 'closed' | 'scheduled' | 'awaiting_report' | 'open';
  opensOn: string | null;
  minimumScore: number | null;
  maximumScore: number | null;
  agencyWeight: number | null;
  facultyWeight: number | null;
  evidenceTypes: string[];
  criteria: EvaluationCriterion[];
}

export function getMyEvaluation(stage: EvaluationStage): Promise<Evaluation> {
  return apiRequest(`/evaluations/me/${stage}`);
}

export function getAssignedEvaluation(practicumId: string, stage: EvaluationStage): Promise<Evaluation> {
  return apiRequest(`/practicums/${practicumId}/evaluations/${stage}`);
}

export function recordEvaluationMark(practicumId: string, stage: EvaluationStage, input: {
  competencyId: string;
  score: number;
  feedback: string;
  evidenceTypes: string[];
}): Promise<void> {
  return apiRequest(`/practicums/${practicumId}/evaluations/${stage}/marks`, { method: 'POST', body: input });
}
