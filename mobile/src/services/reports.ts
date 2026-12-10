import { ApiError, apiRequest } from '@/lib/api-client';
import type { ConsolidatedReport, ReportReview } from '@/types/fieldwork';

export function submitConsolidatedReport(summary: string): Promise<ConsolidatedReport> {
  return apiRequest<ConsolidatedReport>('/consolidated-reports', { method: 'POST', body: { summary } });
}

export async function getMyConsolidatedReport(): Promise<ConsolidatedReport | null> {
  try {
    return await apiRequest<ConsolidatedReport>('/consolidated-reports/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function resubmitConsolidatedReport(id: string, summary: string, revision: number): Promise<ConsolidatedReport> {
  return apiRequest<ConsolidatedReport>(`/consolidated-reports/${id}/resubmit`, { method: 'POST', body: { summary, revision } });
}

export function listPendingConsolidatedReports(): Promise<ConsolidatedReport[]> {
  return apiRequest<ConsolidatedReport[]>('/consolidated-reports/pending');
}

export function getConsolidatedReportDeadline(): Promise<{ deadline: string | null }> {
  return apiRequest('/consolidated-reports/deadline');
}

export function agencyReviewReport(id: string, review: ReportReview): Promise<ConsolidatedReport> {
  return apiRequest<ConsolidatedReport>(`/consolidated-reports/${id}/agency-review`, { method: 'POST', body: review });
}

export function facultyReviewReport(id: string, review: ReportReview): Promise<ConsolidatedReport> {
  return apiRequest<ConsolidatedReport>(`/consolidated-reports/${id}/faculty-review`, { method: 'POST', body: review });
}
