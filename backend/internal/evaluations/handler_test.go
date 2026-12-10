package evaluations_test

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
	"github.com/fieldsync/backend/internal/evaluations"
	"github.com/fieldsync/backend/internal/testutil"
)

const secret = "evaluations-test-secret"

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
	evaluations.NewHandler(evaluations.NewService(q)).RegisterRoutes(f.router, secret)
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

func TestEvaluationGatesAndIndependentWeightedScores(t *testing.T) {
	f := setup(t)
	ctx := context.Background()
	policy := "/institutions/" + db.UUIDToString(f.university.ID) + "/evaluation-policy"
	assigned := "/practicums/" + db.UUIDToString(f.practicum.ID) + "/evaluations/"
	config := map[string]any{"interimAfterDays": 36500, "minimumScore": 0, "maximumScore": 10, "agencyWeight": 40, "facultyWeight": 60, "evidenceTypes": []string{"Daily report"}}
	var stage map[string]any
	f.request(t, "GET", "/evaluations/me/interim", f.student, nil, 200, &stage)
	if stage["availability"] != "missing_policy" {
		t.Fatalf("unexpected missing policy response: %v", stage)
	}
	f.request(t, "PUT", policy, f.student, config, 403, nil)
	f.request(t, "PUT", "/institutions/"+db.UUIDToString(f.other.ID)+"/evaluation-policy", f.admin, config, 404, nil)
	f.request(t, "PUT", policy, f.admin, config, 200, nil)
	f.request(t, "GET", "/evaluations/me/interim", f.student, nil, 200, &stage)
	if stage["availability"] != "missing_competencies" {
		t.Fatalf("unexpected catalog response: %v", stage)
	}
	competency, err := f.queries.CreateCompetency(ctx, sqlcgen.CreateCompetencyParams{AdminID: f.admin.ID, InstitutionID: f.university.ID, Name: "Interviewing"})
	if err != nil {
		t.Fatal(err)
	}
	mark := map[string]any{"competencyId": db.UUIDToString(competency.ID), "score": 8, "feedback": "Assessed independently.", "evidenceTypes": []string{"Daily report"}}
	f.request(t, "GET", "/evaluations/me/interim", f.student, nil, 200, &stage)
	if stage["availability"] != "scheduled" {
		t.Fatalf("unexpected interim response: %v", stage)
	}
	f.request(t, "POST", assigned+"interim/marks", f.faculty, mark, 409, nil)
	f.request(t, "GET", assigned+"final", f.outsider, nil, 404, nil)
	f.request(t, "GET", "/evaluations/me/final", f.student, nil, 200, &stage)
	if stage["availability"] != "awaiting_report" {
		t.Fatalf("unexpected final response: %v", stage)
	}
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 409, nil)
	_, err = f.queries.CreateConsolidatedReport(ctx, sqlcgen.CreateConsolidatedReportParams{StudentID: f.student.ID, PracticumID: f.practicum.ID, Summary: "Submitted for review"})
	if err != nil {
		t.Fatal(err)
	}
	f.request(t, "POST", assigned+"final/marks", f.outsider, mark, 404, nil)
	f.request(t, "POST", assigned+"final/marks", f.student, mark, 403, nil)
	mark["evidenceTypes"] = []string{}
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 400, nil)
	mark["evidenceTypes"] = []string{"Unknown evidence"}
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 409, nil)
	mark["evidenceTypes"] = []string{"Daily report"}
	mark["score"] = 11
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 409, nil)
	mark["score"] = 8
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 204, nil)
	f.request(t, "POST", assigned+"final/marks", f.faculty, mark, 409, nil)
	f.request(t, "GET", "/evaluations/me/final", f.student, nil, 200, &stage)
	criterion := stage["criteria"].([]any)[0].(map[string]any)
	if criterion["agency"] != nil || criterion["faculty"] == nil || criterion["combinedScore"] != nil {
		t.Fatalf("unexpected partial results: %v", criterion)
	}
	config["agencyWeight"], config["facultyWeight"], config["interimAfterDays"] = 90, 10, 0
	f.request(t, "PUT", policy, f.admin, config, 200, nil)
	mark["score"] = 0
	f.request(t, "POST", assigned+"final/marks", f.agency, mark, 204, nil)
	f.request(t, "GET", "/evaluations/me/final", f.student, nil, 200, &stage)
	criterion = stage["criteria"].([]any)[0].(map[string]any)
	if stage["agencyWeight"] != float64(40) || criterion["combinedScore"] != 4.8 {
		t.Fatalf("wrong snapshot/combined score: %v", stage)
	}
	f.request(t, "POST", assigned+"interim/marks", f.agency, mark, 204, nil)
	f.request(t, "GET", "/evaluations/me/invalid", f.student, nil, 400, nil)
}
