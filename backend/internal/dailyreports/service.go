// Package dailyreports implements the student's daily handwritten fieldwork
// report (business requirements §10): a PDF upload per fieldwork day, with
// the same agency-then-faculty sequential review pattern already used by
// attendance_records/consolidated_reports. A rejected PDF and its correction
// are retained when the student submits a replacement.
package dailyreports

import (
	"context"
	"errors"
	"io"
	"log"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
	"github.com/fieldsync/backend/internal/practicums"
	"github.com/fieldsync/backend/internal/reportreview"
	"github.com/fieldsync/backend/internal/storage"
)

var (
	ErrNotAssignedSupervisor = errors.New("you are not an assigned supervisor for this student")
	ErrAgencyReviewFirst     = errors.New("agency supervisor must approve before faculty review")
	ErrReportNotFound        = errors.New("daily report not found")
	ErrAlreadyReviewedByRole = errors.New("you have already reviewed this report")
	ErrNotYourReport         = errors.New("this report does not belong to you")
	ErrNotRejected           = errors.New("only a rejected report can be resubmitted")
)

const storageSubdir = "daily-reports"

type Service struct {
	queries       *sqlcgen.Queries
	practicums    *practicums.Service
	storage       *storage.Storage
	notifications *notifications.Service
}

func NewService(queries *sqlcgen.Queries, practicumsService *practicums.Service, store *storage.Storage, notificationsService *notifications.Service) *Service {
	return &Service{queries: queries, practicums: practicumsService, storage: store, notifications: notificationsService}
}

// notify is best-effort: a failed notification insert must never fail the
// business action that triggered it.
func (s *Service) notify(ctx context.Context, recipientID pgtype.UUID, message string) {
	if _, err := s.notifications.Create(ctx, recipientID, message); err != nil {
		log.Printf("dailyreports: failed to create notification for %s: %v", recipientID, err)
	}
}

func (s *Service) Create(ctx context.Context, studentID pgtype.UUID, reportDate pgtype.Date, originalFilename string, file io.Reader) (sqlcgen.DailyReport, error) {
	practicumID, err := s.practicums.GetActivePracticumID(ctx, studentID)
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	filePath, err := s.storage.Save(storageSubdir, ".pdf", file)
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	report, err := s.queries.CreateDailyReport(ctx, sqlcgen.CreateDailyReportParams{
		StudentID:        studentID,
		PracticumID:      practicumID,
		ReportDate:       reportDate,
		FilePath:         filePath,
		OriginalFilename: originalFilename,
	})
	if err != nil {
		s.discardUnstoredFile(filePath, err)
		return report, err
	}
	s.notifySupervisors(ctx, practicumID, "A student submitted a new daily report awaiting your review.")
	return report, nil
}

func (s *Service) Resubmit(ctx context.Context, reportID, studentID pgtype.UUID, revision int32, filename string, file io.Reader) (sqlcgen.DailyReport, error) {
	report, err := s.queries.GetDailyReportByID(ctx, reportID)
	if errors.Is(err, pgx.ErrNoRows) {
		return report, ErrReportNotFound
	}
	if err != nil {
		return report, err
	}
	if report.StudentID != studentID {
		return sqlcgen.DailyReport{}, ErrNotYourReport
	}
	if report.Revision != revision {
		return sqlcgen.DailyReport{}, reportreview.ErrChanged
	}
	if report.AgencyStatus != sqlcgen.ReviewDecisionRejected && report.FacultyStatus != sqlcgen.ReviewDecisionRejected {
		return sqlcgen.DailyReport{}, ErrNotRejected
	}

	filePath, err := s.storage.Save(storageSubdir, ".pdf", file)
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}
	updated, err := s.queries.ResubmitDailyReport(ctx, sqlcgen.ResubmitDailyReportParams{
		ID: reportID, StudentID: studentID, Revision: revision, FilePath: filePath, OriginalFilename: filename,
	})
	if err != nil {
		s.discardUnstoredFile(filePath, err)
		if errors.Is(err, pgx.ErrNoRows) {
			return updated, reportreview.ErrChanged
		}
		return updated, err
	}
	s.notifySupervisors(ctx, updated.PracticumID, "A student resubmitted a daily report for review.")
	return updated, nil
}

func (s *Service) discardUnstoredFile(path string, err error) {
	// Keep the file when a connection failure leaves the write outcome uncertain.
	var rejected *pgconn.PgError
	if errors.As(err, &rejected) || errors.Is(err, pgx.ErrNoRows) {
		if removeErr := s.storage.Remove(path); removeErr != nil {
			log.Printf("dailyreports: failed to remove file for rejected write: %v", removeErr)
		}
	}
}

func (s *Service) notifySupervisors(ctx context.Context, practicumID pgtype.UUID, message string) {
	supervisorIDs, err := s.practicums.ListSupervisorIDs(ctx, practicumID)
	if err != nil {
		log.Printf("dailyreports: failed to list supervisors to notify for practicum %s: %v", practicumID, err)
		return
	}
	for _, supervisorID := range supervisorIDs {
		s.notify(ctx, supervisorID, message)
	}
}

func (s *Service) ListForStudent(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.DailyReport, error) {
	return s.queries.ListDailyReportsForStudent(ctx, studentID)
}

func (s *Service) ListPendingForSupervisor(ctx context.Context, supervisorID pgtype.UUID) ([]sqlcgen.DailyReport, error) {
	return s.queries.ListPendingDailyReportsForSupervisor(ctx, supervisorID)
}

func (s *Service) AgencyReview(ctx context.Context, reportID, supervisorID pgtype.UUID, review reportreview.Input) (sqlcgen.DailyReport, error) {
	report, err := s.queries.GetDailyReportByID(ctx, reportID)
	if err != nil {
		return sqlcgen.DailyReport{}, ErrReportNotFound
	}
	if err := s.requireAssignedSupervisor(ctx, report.PracticumID, supervisorID); err != nil {
		return sqlcgen.DailyReport{}, err
	}
	if report.Revision != reportreview.InitialIfOmitted(review.Revision) {
		return sqlcgen.DailyReport{}, reportreview.ErrChanged
	}
	if report.AgencyStatus != sqlcgen.ReviewDecisionPending {
		return sqlcgen.DailyReport{}, ErrAlreadyReviewedByRole
	}

	decision, comment, err := review.Values()
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	updated, err := s.queries.SetDailyReportAgencyDecision(ctx, sqlcgen.SetDailyReportAgencyDecisionParams{
		ID:               reportID,
		AgencyStatus:     decision,
		AgencyReviewedBy: supervisorID,
		Revision:         report.Revision,
		RejectionComment: comment,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.DailyReport{}, reportreview.ErrChanged
	}
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	s.notify(ctx, updated.StudentID, "Your daily report for "+dateString(updated.ReportDate)+" was "+string(decision)+" by your agency supervisor.")
	return updated, nil
}

func (s *Service) FacultyReview(ctx context.Context, reportID, supervisorID pgtype.UUID, review reportreview.Input) (sqlcgen.DailyReport, error) {
	report, err := s.queries.GetDailyReportByID(ctx, reportID)
	if err != nil {
		return sqlcgen.DailyReport{}, ErrReportNotFound
	}
	if err := s.requireAssignedSupervisor(ctx, report.PracticumID, supervisorID); err != nil {
		return sqlcgen.DailyReport{}, err
	}
	if report.Revision != reportreview.InitialIfOmitted(review.Revision) {
		return sqlcgen.DailyReport{}, reportreview.ErrChanged
	}
	if report.AgencyStatus != sqlcgen.ReviewDecisionApproved {
		return sqlcgen.DailyReport{}, ErrAgencyReviewFirst
	}
	if report.FacultyStatus != sqlcgen.ReviewDecisionPending {
		return sqlcgen.DailyReport{}, ErrAlreadyReviewedByRole
	}

	decision, comment, err := review.Values()
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	updated, err := s.queries.SetDailyReportFacultyDecision(ctx, sqlcgen.SetDailyReportFacultyDecisionParams{
		ID:                reportID,
		FacultyStatus:     decision,
		FacultyReviewedBy: supervisorID,
		Revision:          report.Revision,
		RejectionComment:  comment,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.DailyReport{}, reportreview.ErrChanged
	}
	if err != nil {
		return sqlcgen.DailyReport{}, err
	}

	s.notify(ctx, updated.StudentID, "Your daily report for "+dateString(updated.ReportDate)+" was "+string(decision)+" by your faculty supervisor.")
	return updated, nil
}

func dateString(d pgtype.Date) string {
	if !d.Valid {
		return "an unknown date"
	}
	return d.Time.Format("2006-01-02")
}

// GetFileForDownload returns the absolute on-disk path and original
// filename for a report, after checking the caller is either the owning
// student or an assigned supervisor on that report's practicum.
func (s *Service) GetFileForDownload(ctx context.Context, reportID, callerID pgtype.UUID, callerIsStudent bool) (absolutePath, filename string, err error) {
	report, getErr := s.queries.GetDailyReportByID(ctx, reportID)
	if getErr != nil {
		return "", "", ErrReportNotFound
	}

	if callerIsStudent {
		if report.StudentID != callerID {
			return "", "", ErrNotYourReport
		}
	} else if assignedErr := s.requireAssignedSupervisor(ctx, report.PracticumID, callerID); assignedErr != nil {
		return "", "", assignedErr
	}

	return s.storage.AbsolutePath(report.FilePath), report.OriginalFilename, nil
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
