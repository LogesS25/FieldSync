// Package teamrequests implements student-initiated practicum team
// formation: a student names an agency, a faculty supervisor, and an agency
// supervisor; each supervisor independently accepts or rejects; the
// practicum team (Practicum + Placement + both SupervisorAssignments) forms
// automatically once both have accepted. Replaces the old admin-unilateral
// assignment flow — see docs/ARCHITECTURE.md §3a #1.
package teamrequests

import (
	"context"
	"errors"
	"log"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
)

var (
	ErrStudentNotFound                   = errors.New("student not found")
	ErrUserIsNotStudent                  = errors.New("target user is not a student")
	ErrStudentHasNoUniversity            = errors.New("student is not associated with a university yet")
	ErrAgencyNotFound                    = errors.New("agency not found")
	ErrAgencyWrongUniversity             = errors.New("agency does not belong to the student's university")
	ErrFacultyNotFound                   = errors.New("faculty supervisor not found")
	ErrFacultyWrongRole                  = errors.New("target user is not a faculty supervisor")
	ErrFacultyWrongUniversity            = errors.New("faculty supervisor does not belong to the student's university")
	ErrAgencySupNotFound                 = errors.New("agency supervisor not found")
	ErrAgencySupWrongRole                = errors.New("target user is not an agency supervisor")
	ErrAgencySupWrongAgency              = errors.New("agency supervisor does not belong to the selected agency")
	ErrFieldworkComponentNotFound        = errors.New("fieldwork component not found")
	ErrFieldworkComponentWrongUniversity = errors.New("fieldwork component does not belong to the student's university")
	ErrRequestNotFound                   = errors.New("team request not found")
	ErrNotYourRequest                    = errors.New("this request was not sent to you")
	ErrAlreadyDecided                    = errors.New("you have already responded to this request")
	ErrActivePracticum                   = errors.New("the student already has an active practicum")
)

type Service struct {
	queries       *sqlcgen.Queries
	notifications *notifications.Service
}

func NewService(queries *sqlcgen.Queries, notificationsService *notifications.Service) *Service {
	return &Service{queries: queries, notifications: notificationsService}
}

// notify is best-effort: a failed notification insert must never fail the
// business action that triggered it.
func (s *Service) notify(ctx context.Context, recipientID pgtype.UUID, message string) {
	if _, err := s.notifications.Create(ctx, recipientID, message); err != nil {
		log.Printf("teamrequests: failed to create notification for %s: %v", recipientID, err)
	}
}

type CreateRequestInput struct {
	StudentID            pgtype.UUID
	AgencyID             pgtype.UUID
	FacultySupervisorID  pgtype.UUID
	AgencySupervisorID   pgtype.UUID
	FieldworkComponentID pgtype.UUID
	FieldworkDescription string
	StartDate            pgtype.Date
}

func (s *Service) CreateRequest(ctx context.Context, in CreateRequestInput) (sqlcgen.PracticumTeamRequest, error) {
	institutionID, err := s.validateSelection(ctx, in)
	if err != nil {
		return sqlcgen.PracticumTeamRequest{}, err
	}

	component, err := s.queries.GetFieldworkComponentByID(ctx, in.FieldworkComponentID)
	if err != nil {
		return sqlcgen.PracticumTeamRequest{}, ErrFieldworkComponentNotFound
	}
	if component.InstitutionID != institutionID {
		return sqlcgen.PracticumTeamRequest{}, ErrFieldworkComponentWrongUniversity
	}

	request, err := s.queries.CreateTeamRequest(ctx, sqlcgen.CreateTeamRequestParams{
		StudentID:            in.StudentID,
		InstitutionID:        institutionID,
		AgencyID:             in.AgencyID,
		FacultySupervisorID:  in.FacultySupervisorID,
		AgencySupervisorID:   in.AgencySupervisorID,
		FieldworkComponentID: in.FieldworkComponentID,
		FieldworkDescription: in.FieldworkDescription,
		StartDate:            in.StartDate,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return sqlcgen.PracticumTeamRequest{}, ErrActivePracticum
	}
	if err != nil {
		return sqlcgen.PracticumTeamRequest{}, err
	}

	// Business requirements §8: "the supervisors must receive a
	// notification" when a student sends a team request.
	s.notify(ctx, in.FacultySupervisorID, "You have a new practicum team request awaiting your response.")
	s.notify(ctx, in.AgencySupervisorID, "You have a new practicum team request awaiting your response.")

	return request, nil
}

func (s *Service) validateSelection(ctx context.Context, in CreateRequestInput) (pgtype.UUID, error) {
	student, err := s.queries.GetUserByID(ctx, in.StudentID)
	if err != nil {
		return pgtype.UUID{}, ErrStudentNotFound
	}
	if student.Role != sqlcgen.UserRoleStudent {
		return pgtype.UUID{}, ErrUserIsNotStudent
	}
	if !student.InstitutionID.Valid {
		return pgtype.UUID{}, ErrStudentHasNoUniversity
	}

	agency, err := s.queries.GetAgencyByID(ctx, in.AgencyID)
	if err != nil {
		return pgtype.UUID{}, ErrAgencyNotFound
	}
	if agency.InstitutionID != student.InstitutionID {
		return pgtype.UUID{}, ErrAgencyWrongUniversity
	}

	faculty, err := s.queries.GetUserByID(ctx, in.FacultySupervisorID)
	if err != nil {
		return pgtype.UUID{}, ErrFacultyNotFound
	}
	if faculty.Role != sqlcgen.UserRoleFacultySupervisor {
		return pgtype.UUID{}, ErrFacultyWrongRole
	}
	if faculty.InstitutionID != student.InstitutionID {
		return pgtype.UUID{}, ErrFacultyWrongUniversity
	}

	agencySup, err := s.queries.GetUserByID(ctx, in.AgencySupervisorID)
	if err != nil {
		return pgtype.UUID{}, ErrAgencySupNotFound
	}
	if agencySup.Role != sqlcgen.UserRoleAgencySupervisor {
		return pgtype.UUID{}, ErrAgencySupWrongRole
	}
	if agencySup.AgencyID != in.AgencyID {
		return pgtype.UUID{}, ErrAgencySupWrongAgency
	}

	return student.InstitutionID, nil
}

func (s *Service) ListForStudent(ctx context.Context, studentID pgtype.UUID) ([]sqlcgen.PracticumTeamRequest, error) {
	return s.queries.ListTeamRequestsForStudent(ctx, studentID)
}

func (s *Service) ListForSupervisor(ctx context.Context, supervisorID pgtype.UUID) ([]sqlcgen.PracticumTeamRequest, error) {
	return s.queries.ListTeamRequestsForSupervisor(ctx, supervisorID)
}

func (s *Service) RespondAsFaculty(ctx context.Context, requestID, supervisorID pgtype.UUID, accept bool) (sqlcgen.PracticumTeamRequest, error) {
	return s.respond(ctx, requestID, supervisorID, accept, true)
}

func (s *Service) RespondAsAgency(ctx context.Context, requestID, supervisorID pgtype.UUID, accept bool) (sqlcgen.PracticumTeamRequest, error) {
	return s.respond(ctx, requestID, supervisorID, accept, false)
}

func (s *Service) respond(ctx context.Context, requestID, supervisorID pgtype.UUID, accept, isFaculty bool) (sqlcgen.PracticumTeamRequest, error) {
	decision := sqlcgen.TeamRequestDecisionRejected
	if accept {
		decision = sqlcgen.TeamRequestDecisionAccepted
	}
	request, err := s.queries.RespondToTeamRequest(ctx, sqlcgen.RespondToTeamRequestParams{
		ID: requestID, SupervisorID: supervisorID, IsFaculty: isFaculty, Decision: decision,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return request, s.responseConflict(ctx, requestID, supervisorID, isFaculty)
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "practicums_one_active_per_student" {
		return request, ErrActivePracticum
	}
	if err != nil {
		return request, err
	}

	role := "agency"
	if isFaculty {
		role = "faculty"
	}
	s.notify(ctx, request.StudentID, "Your "+role+" supervisor "+string(decision)+" your team request.")
	if request.FormedPracticumID.Valid {
		s.notify(ctx, request.StudentID, "Your practicum team has been formed.")
		s.notify(ctx, request.FacultySupervisorID, "The practicum team has been formed.")
		s.notify(ctx, request.AgencySupervisorID, "The practicum team has been formed.")
	}
	return request, nil
}

func (s *Service) responseConflict(ctx context.Context, requestID, supervisorID pgtype.UUID, isFaculty bool) error {
	request, err := s.queries.GetTeamRequestByID(ctx, requestID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrRequestNotFound
	}
	if err != nil {
		return err
	}
	assignedSupervisor := request.AgencySupervisorID
	decision := request.AgencyDecision
	if isFaculty {
		assignedSupervisor = request.FacultySupervisorID
		decision = request.FacultyDecision
	}
	if assignedSupervisor != supervisorID {
		return ErrNotYourRequest
	}
	if decision == sqlcgen.TeamRequestDecisionPending {
		_, err := s.queries.GetActivePracticumIDForStudent(ctx, request.StudentID)
		if err == nil {
			return ErrActivePracticum
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return err
		}
	}
	return ErrAlreadyDecided
}
