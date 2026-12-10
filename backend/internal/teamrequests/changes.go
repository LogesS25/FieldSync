package teamrequests

import (
	"context"
	"errors"
	"log"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/practicums"
)

var (
	ErrPendingChange  = errors.New("there is already an assignment change awaiting review")
	ErrUnchangedTeam  = errors.New("select at least one change to the current team")
	ErrChangeNotFound = errors.New("assignment change request not found")
	ErrChangeClosed   = errors.New("this assignment change can no longer be applied")
)

func (s *Service) RequestAssignmentChange(ctx context.Context, selection CreateRequestInput, reason string) (sqlcgen.AssignmentChangeRequest, error) {
	if _, err := s.validateSelection(ctx, selection); err != nil {
		return sqlcgen.AssignmentChangeRequest{}, err
	}
	request, err := s.queries.CreateAssignmentChange(ctx, sqlcgen.CreateAssignmentChangeParams{
		StudentID: selection.StudentID, AgencyID: selection.AgencyID, FacultySupervisorID: selection.FacultySupervisorID,
		AgencySupervisorID: selection.AgencySupervisorID, Reason: reason,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		_, activeErr := s.queries.GetActivePracticumIDForStudent(ctx, selection.StudentID)
		if errors.Is(activeErr, pgx.ErrNoRows) {
			return request, practicums.ErrNoActivePracticum
		}
		if activeErr != nil {
			return request, activeErr
		}
		return request, ErrUnchangedTeam
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "assignment_change_requests_one_pending" {
		return request, ErrPendingChange
	}
	return request, err
}

func (s *Service) StudentAssignmentChanges(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.AssignmentChangeRequest, error) {
	return s.queries.ListStudentAssignmentChanges(ctx, studentID)
}

func (s *Service) PendingAssignmentChanges(ctx context.Context, adminID pgtype.UUID) ([]sqlcgen.AssignmentChangeRequest, error) {
	return s.queries.ListPendingAssignmentChanges(ctx, adminID)
}

func (s *Service) ReviewAssignmentChange(ctx context.Context, id, adminID pgtype.UUID, decision sqlcgen.ReviewDecision) (sqlcgen.AssignmentChangeRequest, error) {
	request, err := s.queries.RespondToAssignmentChange(ctx, sqlcgen.RespondToAssignmentChangeParams{
		ID: id, AdminID: adminID, Decision: decision,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		_, getErr := s.queries.GetAssignmentChangeForAdmin(ctx, sqlcgen.GetAssignmentChangeForAdminParams{ID: id, AdminID: adminID})
		if errors.Is(getErr, pgx.ErrNoRows) {
			return request, ErrChangeNotFound
		}
		if getErr != nil {
			return request, getErr
		}
		return request, ErrChangeClosed
	}
	if err != nil {
		return request, err
	}
	practicum, err := s.queries.GetPracticumByID(ctx, request.PracticumID)
	if err != nil {
		log.Printf("teamrequests: could not look up practicum after assignment change: %v", err)
		return request, nil
	}
	s.notify(ctx, practicum.StudentID, "Your practicum assignment change was "+string(decision)+".")
	return request, nil
}
