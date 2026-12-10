import { API_URL } from '@/lib/env';
import { apiRequest, apiUpload } from '@/lib/api-client';
import type { DailyReport } from '@/types/dailyreport';
import type { ReportReview } from '@/types/fieldwork';

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  webFile?: File;
}

export function submitDailyReport(input: { reportDate: string; file: PickedFile }): Promise<DailyReport> {
  const formData = new FormData();
  formData.append('reportDate', input.reportDate);
  appendFile(formData, input.file);
  return apiUpload<DailyReport>('/daily-reports', formData);
}

export function resubmitDailyReport(id: string, revision: number, file: PickedFile): Promise<DailyReport> {
  const formData = new FormData();
  formData.append('revision', String(revision));
  appendFile(formData, file);
  return apiUpload<DailyReport>(`/daily-reports/${id}/resubmit`, formData);
}

function appendFile(formData: FormData, file: PickedFile) {
  if (file.webFile) {
    formData.append('file', file.webFile, file.name);
  } else {
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType,
    } as unknown as Blob);
  }
}

export function listMyDailyReports(): Promise<DailyReport[]> {
  return apiRequest<DailyReport[]>('/daily-reports');
}

export function listPendingDailyReports(): Promise<DailyReport[]> {
  return apiRequest<DailyReport[]>('/daily-reports/pending');
}

export function agencyReviewDailyReport(id: string, review: ReportReview): Promise<DailyReport> {
  return apiRequest<DailyReport>(`/daily-reports/${id}/agency-review`, { method: 'POST', body: review });
}

export function facultyReviewDailyReport(id: string, review: ReportReview): Promise<DailyReport> {
  return apiRequest<DailyReport>(`/daily-reports/${id}/faculty-review`, { method: 'POST', body: review });
}

// The file endpoint requires an Authorization header, so it can't be a
// plain <a href>/Linking.openURL URL — callers fetch it with the current
// access token and hand the viewer a blob/data URL instead.
export function dailyReportFileUrl(id: string): string {
  return `${API_URL}/daily-reports/${id}/file`;
}
