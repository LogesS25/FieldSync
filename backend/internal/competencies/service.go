// Package competencies manages university competency lists and demonstration reviews.
package competencies

import (
	"context"
	"errors"
	"log"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
	"github.com/fieldsync/backend/internal/practicums"
)

var (
	ErrUnavailable = errors.New("choose an active competency from your university")
	ErrNotAssigned = errors.New("you are not an assigned supervisor for this practicum")
	ErrAgencyFirst = errors.New("agency approval is required before faculty review")
	ErrConflict    = errors.New("the demonstration cannot be changed at this revision; refresh and try again")
	ErrComment     = errors.New("describe the correction needed before rejecting the demonstration")
)

type Service struct {
	queries       *sqlcgen.Queries
	notifications *notifications.Service
}

func NewService(queries *sqlcgen.Queries, notifier *notifications.Service) *Service {
	return &Service{queries: queries, notifications: notifier}
}

func (s *Service) CreateDefinition(ctx context.Context, params sqlcgen.CreateCompetencyParams) (sqlcgen.Competency, error) {
	return s.queries.CreateCompetency(ctx, params)
}

func (s *Service) UpdateDefinition(ctx context.Context, params sqlcgen.UpdateCompetencyParams) (sqlcgen.Competency, error) {
	return s.queries.UpdateCompetency(ctx, params)
}

func (s *Service) DefinitionsForAdmin(ctx context.Context, params sqlcgen.ListCompetenciesForAdminParams) ([]sqlcgen.Competency, error) {
	return s.queries.ListCompetenciesForAdmin(ctx, params)
}

func (s *Service) DefinitionsForStudent(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.Competency, error) {
	return s.queries.ListActiveCompetenciesForStudent(ctx, studentID)
}

func (s *Service) Submit(ctx context.Context, params sqlcgen.CreateCompetencyDemonstrationParams) (sqlcgen.CompetencyDemonstration, error) {
	demonstration, err := s.queries.CreateCompetencyDemonstration(ctx, params)
	if !errors.Is(err, pgx.ErrNoRows) {
		return demonstration, err
	}
	_, err = s.queries.GetActivePracticumIDForStudent(ctx, params.StudentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return demonstration, practicums.ErrNoActivePracticum
	}
	if err != nil {
		return demonstration, err
	}
	return demonstration, ErrUnavailable
}

func (s *Service) ListForStudent(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.CompetencyDemonstration, error) {
	return s.queries.ListCompetencyDemonstrationsForStudent(ctx, studentID)
}

func (s *Service) PendingForSupervisor(ctx context.Context, supervisorID pgtype.UUID) ([]sqlcgen.CompetencyDemonstration, error) {
	return s.queries.ListPendingCompetencyDemonstrations(ctx, supervisorID)
}

func (s *Service) Review(ctx context.Context, params sqlcgen.ReviewCompetencyDemonstrationParams, role string, comment string) (sqlcgen.CompetencyDemonstration, error) {
	if params.Decision == sqlcgen.ReviewDecisionRejected {
		comment = strings.TrimSpace(comment)
		if comment == "" {
			return sqlcgen.CompetencyDemonstration{}, ErrComment
		}
		params.RejectionComment = pgtype.Text{String: comment, Valid: true}
	}
	row, err := s.queries.ReviewCompetencyDemonstration(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return row, s.reviewConflict(ctx, params.ID, params.SupervisorID, role)
	}
	if err != nil {
		return row, err
	}
	s.notifyReview(ctx, row, params.Decision)
	return row, nil
}

func (s *Service) reviewConflict(ctx context.Context, id, supervisorID pgtype.UUID, role string) error {
	demonstration, err := s.queries.GetCompetencyDemonstration(ctx, id)
	if err != nil {
		return err
	}
	assigned, err := s.queries.SupervisorAssignmentExists(ctx, sqlcgen.SupervisorAssignmentExistsParams{
		PracticumID: demonstration.PracticumID, SupervisorID: supervisorID,
	})
	if err != nil {
		return err
	}
	if !assigned {
		return ErrNotAssigned
	}
	if role == string(sqlcgen.UserRoleFacultySupervisor) && demonstration.AgencyStatus != sqlcgen.ReviewDecisionApproved {
		return ErrAgencyFirst
	}
	return ErrConflict
}

func (s *Service) notifyReview(ctx context.Context, row sqlcgen.CompetencyDemonstration, decision sqlcgen.ReviewDecision) {
	practicum, err := s.queries.GetPracticumByID(ctx, row.PracticumID)
	if err == nil {
		message := "Your demonstration of " + row.CompetencyName + " was " + string(decision) + "."
		if decision == sqlcgen.ReviewDecisionApproved && row.FacultyStatus == sqlcgen.ReviewDecisionPending {
			message = "Your agency supervisor approved your demonstration of " + row.CompetencyName + ". Faculty review is pending."
		}
		_, err = s.notifications.Create(ctx, practicum.StudentID, message)
	}
	if err != nil {
		log.Printf("competencies: could not notify student of review: %v", err)
	}
}

func (s *Service) Resubmit(ctx context.Context, params sqlcgen.ResubmitCompetencyDemonstrationParams) (sqlcgen.CompetencyDemonstration, error) {
	row, err := s.queries.ResubmitCompetencyDemonstration(ctx, params)
	if !errors.Is(err, pgx.ErrNoRows) {
		return row, err
	}
	if err := s.checkOwner(ctx, params.ID, params.StudentID); err != nil {
		return row, err
	}
	return row, ErrConflict
}

func (s *Service) History(ctx context.Context, id, studentID pgtype.UUID) ([]sqlcgen.CompetencyRejection, error) {
	if err := s.checkOwner(ctx, id, studentID); err != nil {
		return nil, err
	}
	return s.queries.ListCompetencyRejectionsForOwner(ctx, sqlcgen.ListCompetencyRejectionsForOwnerParams{ID: id, StudentID: studentID})
}

func (s *Service) checkOwner(ctx context.Context, id, studentID pgtype.UUID) error {
	_, err := s.queries.GetOwnedCompetencyDemonstrationID(ctx, sqlcgen.GetOwnedCompetencyDemonstrationIDParams{
		ID: id, StudentID: studentID,
	})
	return err
}
