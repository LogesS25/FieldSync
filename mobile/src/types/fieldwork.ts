export type ReviewDecision = 'pending' | 'approved' | 'rejected';
export interface ReportReview {
  decision: Exclude<ReviewDecision, 'pending'>;
  revision: number;
  comment?: string;
}

export type AttendanceSession = 'morning' | 'evening';
export type TeamRequestDecision = 'pending' | 'accepted' | 'rejected';

export interface AttendanceRecord {
  id: string;
  practicumId: string;
  attendanceDate: string;
  session: AttendanceSession;
  hours: number | null;
  signedInAt: string | null;
  signedOutAt: string | null;
  agencyStatus: ReviewDecision;
  facultyStatus: ReviewDecision;
  revision: number;
  rejectionComment: string | null;
}

export interface ConsolidatedReport {
  id: string;
  practicumId: string;
  summary: string;
  agencyStatus: ReviewDecision;
  facultyStatus: ReviewDecision;
  revision: number;
  rejectionComment: string | null;
  submittedAt: string;
}

export interface TeamRequest {
  id: string;
  studentId: string;
  agencyId: string;
  facultySupervisorId: string;
  agencySupervisorId: string;
  fieldworkDescription: string;
  startDate: string;
  facultyDecision: TeamRequestDecision;
  agencyDecision: TeamRequestDecision;
  formedPracticumId: string | null;
}
