// Package attendance implements twice-daily (morning/evening) attendance
// recording with sequential agency-then-faculty approval (business
// requirements §9.1/§9.3). Hours are optional, free-form input — the
// attendance-to-hours calculation is explicitly TBD in the business
// requirements (§15) and must not be hard-coded; there is deliberately no
// "total hours" aggregate here, unlike the previous implementation.
package attendance

import (
	"context"
	"errors"
	"log"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
	"github.com/fieldsync/backend/internal/practicums"
)

var (
	ErrNotAssignedSupervisor = errors.New("you are not an assigned supervisor for this student")
	ErrAgencyReviewFirst     = errors.New("agency supervisor must approve before faculty review")
	ErrRecordNotFound        = errors.New("attendance record not found")
	ErrAlreadyReviewedByRole = errors.New("you have already reviewed this record")
	ErrNotYourRecord         = errors.New("you can only resubmit your own attendance")
	ErrNotRejected           = errors.New("only rejected attendance can be resubmitted")
	ErrRevisionChanged       = errors.New("attendance changed; refresh and try again")
	ErrInvalidTimestamps     = errors.New("provide both sign-in and sign-out times, with sign-out after sign-in")
	ErrCorrectionRequired    = errors.New("describe the correction needed before rejecting attendance")
)

type Service struct {
	queries       *sqlcgen.Queries
	practicums    *practicums.Service
	notifications *notifications.Service
}

func NewService(queries *sqlcgen.Queries, practicumsService *practicums.Service, notificationsService *notifications.Service) *Service {
	return &Service{queries: queries, practicums: practicumsService, notifications: notificationsService}
}

// notify is best-effort: a failed notification insert must never fail the
// business action that triggered it.
func (s *Service) notify(ctx context.Context, recipientID pgtype.UUID, message string) {
	if _, err := s.notifications.Create(ctx, recipientID, message); err != nil {
		log.Printf("attendance: failed to create notification for %s: %v", recipientID, err)
	}
}

type CreateInput struct {
	StudentID      pgtype.UUID
	AttendanceDate pgtype.Date
	Session        sqlcgen.AttendanceSession
	Hours          *float64
	SignedInAt     *time.Time
	SignedOutAt    *time.Time
}

func (s *Service) Create(ctx context.Context, in CreateInput) (sqlcgen.AttendanceRecord, error) {
	practicumID, err := s.practicums.GetActivePracticumID(ctx, in.StudentID)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	signedIn, signedOut, err := in.timestamps()
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	hours, err := parseOptionalHours(in.Hours)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	return s.queries.CreateAttendanceRecord(ctx, sqlcgen.CreateAttendanceRecordParams{
		StudentID:      in.StudentID,
		PracticumID:    practicumID,
		AttendanceDate: in.AttendanceDate,
		Session:        in.Session,
		HoursLogged:    hours,
		SignedInAt:     signedIn, SignedOutAt: signedOut,
	})
}

func (in CreateInput) timestamps() (pgtype.Timestamptz, pgtype.Timestamptz, error) {
	var start, end pgtype.Timestamptz
	if in.SignedInAt == nil && in.SignedOutAt == nil {
		return start, end, nil
	}
	if in.SignedInAt == nil || in.SignedOutAt == nil || !in.SignedOutAt.Truncate(time.Microsecond).After(in.SignedInAt.Truncate(time.Microsecond)) {
		return start, end, ErrInvalidTimestamps
	}
	return pgtype.Timestamptz{Time: *in.SignedInAt, Valid: true}, pgtype.Timestamptz{Time: *in.SignedOutAt, Valid: true}, nil
}

func parseOptionalHours(hours *float64) (pgtype.Numeric, error) {
	if hours == nil {
		return pgtype.Numeric{}, nil
	}
	return db.ParseHours(*hours)
}

func (s *Service) Resubmit(ctx context.Context, recordID pgtype.UUID, revision int32, in CreateInput) (sqlcgen.AttendanceRecord, error) {
	record, err := s.getRecord(ctx, recordID)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	if record.StudentID != in.StudentID {
		return sqlcgen.AttendanceRecord{}, ErrNotYourRecord
	}
	if record.Revision != revision {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	if record.AgencyStatus != sqlcgen.ReviewDecisionRejected && record.FacultyStatus != sqlcgen.ReviewDecisionRejected {
		return sqlcgen.AttendanceRecord{}, ErrNotRejected
	}
	signedIn, signedOut, err := in.timestamps()
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	hours, err := parseOptionalHours(in.Hours)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	updated, err := s.queries.ResubmitAttendance(ctx, sqlcgen.ResubmitAttendanceParams{
		ID:             recordID,
		StudentID:      in.StudentID,
		Revision:       revision,
		AttendanceDate: in.AttendanceDate,
		Session:        in.Session,
		HoursLogged:    hours,
		SignedInAt:     signedIn, SignedOutAt: signedOut,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	return updated, err
}

func (s *Service) ListForStudent(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.AttendanceRecord, error) {
	return s.queries.ListAttendanceForStudent(ctx, studentID)
}

func (s *Service) ListPendingForSupervisor(ctx context.Context, supervisorID pgtype.UUID) ([]sqlcgen.AttendanceRecord, error) {
	return s.queries.ListPendingAttendanceForSupervisor(ctx, supervisorID)
}

type ReviewInput struct {
	Approve  bool
	Comment  string
	Revision int32
}

func (s *Service) AgencyReview(ctx context.Context, recordID, supervisorID pgtype.UUID, review ReviewInput) (sqlcgen.AttendanceRecord, error) {
	record, err := s.getRecord(ctx, recordID)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	if err := s.requireAssignedSupervisor(ctx, record.PracticumID, supervisorID); err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	if record.Revision != review.Revision {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	if record.AgencyStatus != sqlcgen.ReviewDecisionPending {
		return sqlcgen.AttendanceRecord{}, ErrAlreadyReviewedByRole
	}

	decision, comment, err := review.decision()
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	updated, err := s.queries.SetAttendanceAgencyDecision(ctx, sqlcgen.SetAttendanceAgencyDecisionParams{
		ID:               recordID,
		AgencyStatus:     decision,
		AgencyReviewedBy: supervisorID,
		Revision:         record.Revision,
		RejectionComment: comment,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	s.notify(ctx, updated.StudentID, "Your "+string(updated.Session)+" attendance for "+dateString(updated.AttendanceDate)+" was "+string(decision)+" by your agency supervisor.")
	return updated, nil
}

func (s *Service) FacultyReview(ctx context.Context, recordID, supervisorID pgtype.UUID, review ReviewInput) (sqlcgen.AttendanceRecord, error) {
	record, err := s.getRecord(ctx, recordID)
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	if err := s.requireAssignedSupervisor(ctx, record.PracticumID, supervisorID); err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}
	if record.Revision != review.Revision {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	if record.AgencyStatus != sqlcgen.ReviewDecisionApproved {
		return sqlcgen.AttendanceRecord{}, ErrAgencyReviewFirst
	}
	if record.FacultyStatus != sqlcgen.ReviewDecisionPending {
		return sqlcgen.AttendanceRecord{}, ErrAlreadyReviewedByRole
	}

	decision, comment, err := review.decision()
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	updated, err := s.queries.SetAttendanceFacultyDecision(ctx, sqlcgen.SetAttendanceFacultyDecisionParams{
		ID:                recordID,
		FacultyStatus:     decision,
		FacultyReviewedBy: supervisorID,
		Revision:          record.Revision,
		RejectionComment:  comment,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.AttendanceRecord{}, ErrRevisionChanged
	}
	if err != nil {
		return sqlcgen.AttendanceRecord{}, err
	}

	s.notify(ctx, updated.StudentID, "Your "+string(updated.Session)+" attendance for "+dateString(updated.AttendanceDate)+" was "+string(decision)+" by your faculty supervisor.")
	return updated, nil
}

func (r ReviewInput) decision() (sqlcgen.ReviewDecision, pgtype.Text, error) {
	if r.Approve {
		return sqlcgen.ReviewDecisionApproved, pgtype.Text{}, nil
	}
	comment := strings.TrimSpace(r.Comment)
	if comment == "" {
		return "", pgtype.Text{}, ErrCorrectionRequired
	}
	return sqlcgen.ReviewDecisionRejected, pgtype.Text{String: comment, Valid: true}, nil
}

func (s *Service) getRecord(ctx context.Context, recordID pgtype.UUID) (sqlcgen.AttendanceRecord, error) {
	record, err := s.queries.GetAttendanceRecordByID(ctx, recordID)
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.AttendanceRecord{}, ErrRecordNotFound
	}
	return record, err
}

func dateString(d pgtype.Date) string {
	if !d.Valid {
		return "an unknown date"
	}
	return d.Time.Format("2006-01-02")
}

func (s *Service) requireAssignedSupervisor(ctx context.Context, practicumID, supervisorID pgtype.UUID) error {
	exists, err := s.queries.SupervisorAssignmentExists(ctx, sqlcgen.SupervisorAssignmentExistsParams{
		PracticumID:  practicumID,
		SupervisorID: supervisorID,
	})
	if err != nil {
		return err
	}
	if !exists {
		return ErrNotAssignedSupervisor
	}
	return nil
}
