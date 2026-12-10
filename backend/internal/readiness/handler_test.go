package readiness_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/readiness"
	"github.com/fieldsync/backend/internal/testutil"
)

const secret = "readiness-test-secret"

type fixture struct {
	router                                    *gin.Engine
	queries                                   *sqlcgen.Queries
	admin, student, agency, faculty, outsider sqlcgen.User
	university, other                         sqlcgen.Institution
	practicum                                 sqlcgen.Practicum
}

func setup(t *testing.T) fixture {
	t.Helper()
	q := testutil.NewTestQueries(t)
	f := fixture{router: gin.New(), queries: q, university: testutil.CreateTestInstitution(t, q), other: testutil.CreateTestInstitution(t, q)}
	f.admin = createUser(t, q, sqlcgen.UserRoleAdministrator, f.university.ID)
	f.student = createUser(t, q, sqlcgen.UserRoleStudent, f.university.ID)
	f.agency = createUser(t, q, sqlcgen.UserRoleAgencySupervisor, f.university.ID)
	f.faculty = createUser(t, q, sqlcgen.UserRoleFacultySupervisor, f.university.ID)
	f.outsider = createUser(t, q, sqlcgen.UserRoleFacultySupervisor, f.other.ID)

	date, err := db.ParseDate("2026-01-01")
	if err != nil {
		t.Fatal(err)
	}
	p, err := q.CreatePracticum(context.Background(), sqlcgen.CreatePracticumParams{
		StudentID: f.student.ID, InstitutionID: f.university.ID, StartDate: date,
	})
	if err != nil {
		t.Fatal(err)
	}
	f.practicum = p
	for _, supervisor := range []sqlcgen.User{f.agency, f.faculty} {
		_, err := q.CreateSupervisorAssignment(context.Background(), sqlcgen.CreateSupervisorAssignmentParams{
			PracticumID: p.ID, SupervisorID: supervisor.ID,
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	readiness.NewHandler(readiness.NewService(q)).RegisterRoutes(f.router, secret)
	return f
}

func createUser(t *testing.T, q *sqlcgen.Queries, role sqlcgen.UserRole, institution pgtype.UUID) sqlcgen.User {
	t.Helper()
	user, err := q.CreateUser(context.Background(), sqlcgen.CreateUserParams{
		Email: fmt.Sprintf("%s-%d@example.test", role, time.Now().UnixNano()), FullName: string(role),
		PasswordHash: "fixture", Role: role, InstitutionID: institution,
	})
	if err != nil {
		t.Fatal(err)
	}
	return user
}

func (f fixture) request(t *testing.T, method, path string, user sqlcgen.User, payload any, status int, result any) {
	t.Helper()
	body, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if user.ID.Valid {
		token, err := auth.GenerateAccessToken(secret, db.UUIDToString(user.ID), string(user.Role), time.Hour)
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+token)
	}
	res := httptest.NewRecorder()
	f.router.ServeHTTP(res, req)
	if res.Code != status {
		t.Fatalf("%s %s returned %d, want %d: %s", method, path, res.Code, status, res.Body.String())
	}
	if result != nil {
		if err := json.Unmarshal(res.Body.Bytes(), result); err != nil {
			t.Fatal(err)
		}
	}
}

func TestReadinessUsesScheduledAndApprovedSessions(t *testing.T) {
	f := setup(t)
	schedule := "/practicums/" + db.UUIDToString(f.practicum.ID) + "/scheduled-sessions"
	policy := "/institutions/" + db.UUIDToString(f.university.ID) + "/readiness-policy"
	config := map[string]any{"minimumAttendancePercent": 50, "minimumDailyReports": 0, "minimumCompetencies": 2}
	const endpoint = "/readiness/me"
	var progress struct {
		Attendance struct {
			Value, Minimum *float64
			Pending        int
			Status         string
		}
		DailyReports, Competencies struct {
			Value, Minimum, Pending int
			Status                  string
		}
		Scheduled, Attended int
	}
	f.request(t, "GET", endpoint, sqlcgen.User{}, nil, 401, nil)
	f.request(t, "GET", endpoint, f.faculty, nil, 403, nil)
	f.request(t, "PUT", policy, f.student, config, 403, nil)
	f.request(t, "PUT", policy, f.admin, map[string]int{"minimumAttendancePercent": 101}, 400, nil)
	f.request(t, "PUT", policy, f.admin, config, 200, nil)
	f.request(t, "GET", endpoint, f.student, nil, 200, &progress)
	if progress.Attendance.Status != "missing_information" || progress.Attendance.Value != nil || progress.DailyReports.Status != "met" || progress.Competencies.Status != "not_met" {
		t.Fatalf("unexpected empty progress: %+v", progress)
	}
	foreignAdmin := createUser(t, f.queries, sqlcgen.UserRoleAdministrator, f.other.ID)
	f.request(t, "PUT", schedule+"/2026-04-01/morning", foreignAdmin, nil, 404, nil)
	f.request(t, "GET", schedule, foreignAdmin, nil, 404, nil)
	f.request(t, "PUT", schedule+"/invalid/morning", f.admin, nil, 400, nil)
	f.request(t, "PUT", schedule+"/2026-04-01/morning", f.admin, nil, 204, nil)
	f.request(t, "PUT", schedule+"/2026-04-01/morning", f.admin, nil, 204, nil)
	f.request(t, "PUT", schedule+"/2026-04-01/evening", f.admin, nil, 204, nil)
	var sessions []map[string]string
	f.request(t, "GET", schedule, f.admin, nil, 200, &sessions)
	if len(sessions) != 2 || sessions[0]["date"] != "2026-04-01" || sessions[0]["session"] != "morning" {
		t.Fatalf("unexpected schedule: %v", sessions)
	}
	ctx := context.Background()
	date, err := db.ParseDate("2026-04-01")
	if err != nil {
		t.Fatal(err)
	}
	scheduled, err := f.queries.CreateAttendanceRecord(ctx, sqlcgen.CreateAttendanceRecordParams{StudentID: f.student.ID, PracticumID: f.practicum.ID, AttendanceDate: date, Session: sqlcgen.AttendanceSessionMorning})
	if err != nil {
		t.Fatal(err)
	}
	unscheduledDate, err := db.ParseDate("2026-04-02")
	if err != nil {
		t.Fatal(err)
	}
	unscheduled, err := f.queries.CreateAttendanceRecord(ctx, sqlcgen.CreateAttendanceRecordParams{StudentID: f.student.ID, PracticumID: f.practicum.ID, AttendanceDate: unscheduledDate, Session: sqlcgen.AttendanceSessionMorning})
	if err != nil {
		t.Fatal(err)
	}
	approve := func(id pgtype.UUID) {
		t.Helper()
		_, err := f.queries.SetAttendanceAgencyDecision(ctx, sqlcgen.SetAttendanceAgencyDecisionParams{ID: id, AgencyStatus: sqlcgen.ReviewDecisionApproved, AgencyReviewedBy: f.agency.ID, Revision: 1})
		if err != nil {
			t.Fatal(err)
		}
		_, err = f.queries.SetAttendanceFacultyDecision(ctx, sqlcgen.SetAttendanceFacultyDecisionParams{ID: id, FacultyStatus: sqlcgen.ReviewDecisionApproved, FacultyReviewedBy: f.faculty.ID, Revision: 1})
		if err != nil {
			t.Fatal(err)
		}
	}
	approve(unscheduled.ID)
	f.request(t, "GET", endpoint, f.student, nil, 200, &progress)
	if progress.Attendance.Status != "pending_approvals" || progress.Attendance.Pending != 1 || progress.Attended != 0 || progress.Scheduled != 2 {
		t.Fatalf("unscheduled approval counted: %+v", progress)
	}
	approve(scheduled.ID)
	f.request(t, "GET", endpoint, f.student, nil, 200, &progress)
	if progress.Attendance.Status != "met" || progress.Attendance.Value == nil || *progress.Attendance.Value != 50 || progress.Attended != 1 || progress.Scheduled != 2 {
		t.Fatalf("wrong approved attendance: %+v", progress)
	}
	f.request(t, "DELETE", schedule+"/2026-04-01/evening", f.admin, nil, 204, nil)
	f.request(t, "DELETE", schedule+"/2026-04-01/evening", f.admin, nil, 404, nil)
	f.request(t, "GET", endpoint, f.student, nil, 200, &progress)
	if progress.Attendance.Value == nil || *progress.Attendance.Value != 100 || progress.Scheduled != 1 {
		t.Fatalf("deletion did not update readiness: %+v", progress)
	}
}
