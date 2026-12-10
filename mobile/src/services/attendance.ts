import { apiRequest } from '@/lib/api-client';
import type { AttendanceRecord, AttendanceSession, ReviewDecision } from '@/types/fieldwork';

interface AttendanceInput {
  attendanceDate: string;
  session: AttendanceSession;
  hours?: number;
  signedInAt?: string;
  signedOutAt?: string;
}

interface AttendanceReview {
  decision: Exclude<ReviewDecision, 'pending'>;
  revision: number;
  comment?: string;
}

export function listAttendance(): Promise<AttendanceRecord[]> {
  return apiRequest<AttendanceRecord[]>('/attendance');
}

export function listPendingAttendance(): Promise<AttendanceRecord[]> {
  return apiRequest<AttendanceRecord[]>('/attendance/pending');
}

export function createAttendance(input: AttendanceInput): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>('/attendance', { method: 'POST', body: input });
}

export function resubmitAttendance(id: string, revision: number, input: AttendanceInput): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>(`/attendance/${id}/resubmit`, {
    method: 'POST',
    body: { ...input, revision },
  });
}

export function agencyReviewAttendance(id: string, review: AttendanceReview): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>(`/attendance/${id}/agency-review`, { method: 'POST', body: review });
}

export function facultyReviewAttendance(id: string, review: AttendanceReview): Promise<AttendanceRecord> {
  return apiRequest<AttendanceRecord>(`/attendance/${id}/faculty-review`, { method: 'POST', body: review });
}
