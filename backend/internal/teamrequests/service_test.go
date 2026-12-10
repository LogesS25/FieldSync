package teamrequests_test

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
	"github.com/fieldsync/backend/internal/teamrequests"
	"github.com/fieldsync/backend/internal/testutil"
)

func parseDate(t *testing.T, s string) pgtype.Date {
	t.Helper()
	d, err := db.ParseDate(s)
	if err != nil {
		t.Fatalf("ParseDate(%q): %v", s, err)
	}
	return d
}

// createScopedUser inserts a user with institution_id/agency_id set
// directly — mirrors what real registration now requires (see
// internal/auth.RegisterInput). testutil.CreateTestUser doesn't set these
// since most packages don't need them.
func createScopedUser(t *testing.T, queries *sqlcgen.Queries, role sqlcgen.UserRole, institutionID, agencyID pgtype.UUID) sqlcgen.User {
	t.Helper()
	hash, err := auth.HashPassword("password123")
	if err != nil {
		t.Fatalf("HashPassword: %v", err)
	}
	user, err := queries.CreateUser(context.Background(), sqlcgen.CreateUserParams{
		Email:         fmt.Sprintf("%s-%d@example.com", role, time.Now().UnixNano()),
		PasswordHash:  hash,
		Role:          role,
		FullName:      "Test " + string(role),
		InstitutionID: institutionID,
		AgencyID:      agencyID,
	})
	if err != nil {
		t.Fatalf("CreateUser: %v", err)
	}
	return user
}

func createFieldworkComponent(t *testing.T, queries *sqlcgen.Queries, institutionID pgtype.UUID) sqlcgen.FieldworkComponent {
	t.Helper()
	component, err := queries.CreateFieldworkComponent(context.Background(), sqlcgen.CreateFieldworkComponentParams{
		InstitutionID: institutionID,
		Name:          fmt.Sprintf("Test Component %d", time.Now().UnixNano()),
	})
	if err != nil {
		t.Fatalf("CreateFieldworkComponent: %v", err)
	}
	return component
}

type testFixture struct {
	svc         *teamrequests.Service
	queries     *sqlcgen.Queries
	institution sqlcgen.Institution
	agency      sqlcgen.Agency
	component   sqlcgen.FieldworkComponent
	student     sqlcgen.User
	faculty     sqlcgen.User
	agencySup   sqlcgen.User
}

func newFixture(t *testing.T) testFixture {
	t.Helper()
	queries := testutil.NewTestQueries(t)

	institution := testutil.CreateTestInstitution(t, queries)
	agency := testutil.CreateTestAgency(t, queries, institution.ID)
	component := createFieldworkComponent(t, queries, institution.ID)

	student := createScopedUser(t, queries, sqlcgen.UserRoleStudent, institution.ID, pgtype.UUID{})
	faculty := createScopedUser(t, queries, sqlcgen.UserRoleFacultySupervisor, institution.ID, pgtype.UUID{})
	agencySup := createScopedUser(t, queries, sqlcgen.UserRoleAgencySupervisor, pgtype.UUID{}, agency.ID)

	return testFixture{
		svc:         teamrequests.NewService(queries, notifications.NewService(queries)),
		queries:     queries,
		institution: institution,
		agency:      agency,
		component:   component,
		student:     student,
		faculty:     faculty,
		agencySup:   agencySup,
	}
}

func (f testFixture) baseInput() teamrequests.CreateRequestInput {
	return teamrequests.CreateRequestInput{
		StudentID:            f.student.ID,
		AgencyID:             f.agency.ID,
		FacultySupervisorID:  f.faculty.ID,
		AgencySupervisorID:   f.agencySup.ID,
		FieldworkComponentID: f.component.ID,
		FieldworkDescription: "Casework at a community clinic.",
		StartDate:            pgtype.Date{},
	}
}

func TestCreateRequest_Success(t *testing.T) {
	f := newFixture(t)
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")

	request, err := f.svc.CreateRequest(context.Background(), in)
	if err != nil {
		t.Fatalf("CreateRequest returned error: %v", err)
	}
	if request.FacultyDecision != sqlcgen.TeamRequestDecisionPending {
		t.Errorf("FacultyDecision = %v, want pending", request.FacultyDecision)
	}
	if request.AgencyDecision != sqlcgen.TeamRequestDecisionPending {
		t.Errorf("AgencyDecision = %v, want pending", request.AgencyDecision)
	}
	if request.FieldworkComponentID != f.component.ID {
		t.Errorf("FieldworkComponentID mismatch")
	}
}

func TestCreateRequest_AgencyFromDifferentUniversityRejected(t *testing.T) {
	f := newFixture(t)
	otherInstitution := testutil.CreateTestInstitution(t, f.queries)
	otherAgency := testutil.CreateTestAgency(t, f.queries, otherInstitution.ID)

	in := f.baseInput()
	in.AgencyID = otherAgency.ID
	in.StartDate = parseDate(t, "2026-01-01")

	_, err := f.svc.CreateRequest(context.Background(), in)
	if !errors.Is(err, teamrequests.ErrAgencyWrongUniversity) {
		t.Fatalf("error = %v, want ErrAgencyWrongUniversity", err)
	}
}

func TestCreateRequest_AgencySupervisorFromDifferentAgencyRejected(t *testing.T) {
	f := newFixture(t)
	otherAgency := testutil.CreateTestAgency(t, f.queries, f.institution.ID)
	mismatchedSup := createScopedUser(t, f.queries, sqlcgen.UserRoleAgencySupervisor, pgtype.UUID{}, otherAgency.ID)

	in := f.baseInput()
	in.AgencySupervisorID = mismatchedSup.ID
	in.StartDate = parseDate(t, "2026-01-01")

	_, err := f.svc.CreateRequest(context.Background(), in)
	if !errors.Is(err, teamrequests.ErrAgencySupWrongAgency) {
		t.Fatalf("error = %v, want ErrAgencySupWrongAgency", err)
	}
}

func TestCreateRequest_StudentWithoutUniversityRejected(t *testing.T) {
	f := newFixture(t)
	homelessStudent := createScopedUser(t, f.queries, sqlcgen.UserRoleStudent, pgtype.UUID{}, pgtype.UUID{})

	in := f.baseInput()
	in.StudentID = homelessStudent.ID
	in.StartDate = parseDate(t, "2026-01-01")

	_, err := f.svc.CreateRequest(context.Background(), in)
	if !errors.Is(err, teamrequests.ErrStudentHasNoUniversity) {
		t.Fatalf("error = %v, want ErrStudentHasNoUniversity", err)
	}
}

func TestCreateRequest_FieldworkComponentFromDifferentUniversityRejected(t *testing.T) {
	f := newFixture(t)
	otherInstitution := testutil.CreateTestInstitution(t, f.queries)
	otherComponent := createFieldworkComponent(t, f.queries, otherInstitution.ID)

	in := f.baseInput()
	in.FieldworkComponentID = otherComponent.ID
	in.StartDate = parseDate(t, "2026-01-01")

	_, err := f.svc.CreateRequest(context.Background(), in)
	if !errors.Is(err, teamrequests.ErrFieldworkComponentWrongUniversity) {
		t.Fatalf("error = %v, want ErrFieldworkComponentWrongUniversity", err)
	}
}

func TestCreateRequest_UnknownFieldworkComponentRejected(t *testing.T) {
	f := newFixture(t)
	fakeID, err := db.ParseUUID("00000000-0000-0000-0000-000000000000")
	if err != nil {
		t.Fatalf("ParseUUID: %v", err)
	}

	in := f.baseInput()
	in.FieldworkComponentID = fakeID
	in.StartDate = parseDate(t, "2026-01-01")

	_, err = f.svc.CreateRequest(context.Background(), in)
	if !errors.Is(err, teamrequests.ErrFieldworkComponentNotFound) {
		t.Fatalf("error = %v, want ErrFieldworkComponentNotFound", err)
	}
}

func TestRespond_BothAcceptFormsTheTeam(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")

	request, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatalf("CreateRequest returned error: %v", err)
	}

	afterFaculty, err := f.svc.RespondAsFaculty(ctx, request.ID, f.faculty.ID, true)
	if err != nil {
		t.Fatalf("RespondAsFaculty returned error: %v", err)
	}
	if afterFaculty.FormedPracticumID.Valid {
		t.Fatal("practicum should not form until both supervisors accept")
	}

	afterAgency, err := f.svc.RespondAsAgency(ctx, request.ID, f.agencySup.ID, true)
	if err != nil {
		t.Fatalf("RespondAsAgency returned error: %v", err)
	}
	if !afterAgency.FormedPracticumID.Valid {
		t.Fatal("expected FormedPracticumID to be set once both supervisors accepted")
	}
}

func TestRespond_OneRejectionDoesNotFormTeam(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")

	request, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatalf("CreateRequest returned error: %v", err)
	}

	if _, err := f.svc.RespondAsFaculty(ctx, request.ID, f.faculty.ID, true); err != nil {
		t.Fatalf("RespondAsFaculty returned error: %v", err)
	}
	afterAgency, err := f.svc.RespondAsAgency(ctx, request.ID, f.agencySup.ID, false)
	if err != nil {
		t.Fatalf("RespondAsAgency returned error: %v", err)
	}
	if afterAgency.FormedPracticumID.Valid {
		t.Fatal("practicum must not form when either supervisor rejects")
	}
}

func TestRespond_WrongSupervisorRejected(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	otherFaculty := createScopedUser(t, f.queries, sqlcgen.UserRoleFacultySupervisor, f.institution.ID, pgtype.UUID{})
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")

	request, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatalf("CreateRequest returned error: %v", err)
	}

	_, err = f.svc.RespondAsFaculty(ctx, request.ID, otherFaculty.ID, true)
	if !errors.Is(err, teamrequests.ErrNotYourRequest) {
		t.Fatalf("error = %v, want ErrNotYourRequest", err)
	}
}

func TestRespond_CannotDecideTwice(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")

	request, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatalf("CreateRequest returned error: %v", err)
	}

	if _, err := f.svc.RespondAsFaculty(ctx, request.ID, f.faculty.ID, true); err != nil {
		t.Fatalf("first RespondAsFaculty returned error: %v", err)
	}
	_, err = f.svc.RespondAsFaculty(ctx, request.ID, f.faculty.ID, false)
	if !errors.Is(err, teamrequests.ErrAlreadyDecided) {
		t.Fatalf("error = %v, want ErrAlreadyDecided", err)
	}
}

func TestFormedPracticumBlocksNewAndEarlierRequests(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	in := f.baseInput()
	in.StartDate = parseDate(t, "2026-01-01")
	first, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatal(err)
	}
	stale, err := f.svc.CreateRequest(ctx, in)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.RespondAsAgency(ctx, first.ID, f.agencySup.ID, true); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.RespondAsFaculty(ctx, first.ID, f.faculty.ID, true); err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.CreateRequest(ctx, in); !errors.Is(err, teamrequests.ErrActivePracticum) {
		t.Fatalf("new request: got %v, want conflict", err)
	}
	if _, err := f.svc.RespondAsAgency(ctx, stale.ID, f.agencySup.ID, true); !errors.Is(err, teamrequests.ErrActivePracticum) {
		t.Fatalf("earlier request: got %v, want conflict", err)
	}
}

func TestAssignmentChangeKeepsHistoryAndReplacesAccess(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	input := f.baseInput()
	input.StartDate = parseDate(t, "2026-01-01")
	first, err := f.svc.CreateRequest(ctx, input)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.RespondAsAgency(ctx, first.ID, f.agencySup.ID, true); err != nil {
		t.Fatal(err)
	}
	formed, err := f.svc.RespondAsFaculty(ctx, first.ID, f.faculty.ID, true)
	if err != nil {
		t.Fatal(err)
	}
	otherAgency := testutil.CreateTestAgency(t, f.queries, f.institution.ID)
	otherSupervisor := createScopedUser(t, f.queries, sqlcgen.UserRoleAgencySupervisor, pgtype.UUID{}, otherAgency.ID)
	admin := testutil.CreateTestUser(t, f.queries, sqlcgen.UserRoleAdministrator)
	input.AgencyID = otherAgency.ID
	input.AgencySupervisorID = otherSupervisor.ID

	request, err := f.svc.RequestAssignmentChange(ctx, input, "New agency placement")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := f.svc.ReviewAssignmentChange(ctx, request.ID, f.faculty.ID, sqlcgen.ReviewDecisionApproved); !errors.Is(err, teamrequests.ErrChangeNotFound) {
		t.Fatalf("unconfigured faculty approved a change: %v", err)
	}
	applied, err := f.svc.ReviewAssignmentChange(ctx, request.ID, admin.ID, sqlcgen.ReviewDecisionApproved)
	if err != nil {
		t.Fatal(err)
	}
	if applied.PreviousAgencyID != f.agency.ID || applied.PreviousAgencySupervisorID != f.agencySup.ID ||
		applied.PreviousFacultySupervisorID != f.faculty.ID || applied.ReviewedBy != admin.ID {
		t.Fatalf("invalid assignment history: %+v", applied)
	}
	for supervisor, want := range map[pgtype.UUID]bool{f.agencySup.ID: false, f.faculty.ID: true, otherSupervisor.ID: true} {
		got, err := f.queries.SupervisorAssignmentExists(ctx, sqlcgen.SupervisorAssignmentExistsParams{
			PracticumID: formed.FormedPracticumID, SupervisorID: supervisor,
		})
		if err != nil || got != want {
			t.Fatalf("supervisor %v membership: got %v, err = %v, want %v", supervisor, got, err, want)
		}
	}
	summary, err := f.queries.GetPracticumSummaryForStudent(ctx, f.student.ID)
	if err != nil || summary.AgencyID != otherAgency.ID {
		t.Fatalf("current agency = %v, err = %v, want %v", summary.AgencyID, err, otherAgency.ID)
	}
	if _, err := f.svc.ReviewAssignmentChange(ctx, request.ID, admin.ID, sqlcgen.ReviewDecisionRejected); !errors.Is(err, teamrequests.ErrChangeClosed) {
		t.Fatalf("reviewed again: got %v, want conflict", err)
	}
}
