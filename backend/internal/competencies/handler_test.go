package competencies_test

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
	"github.com/fieldsync/backend/internal/competencies"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/notifications"
	"github.com/fieldsync/backend/internal/testutil"
)

const secret = "competencies-test-secret"

type fixture struct {
	router                                    *gin.Engine
	queries                                   *sqlcgen.Queries
	admin, student, agency, faculty, outsider sqlcgen.User
	university, other                         sqlcgen.Institution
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
	for _, supervisor := range []sqlcgen.User{f.agency, f.faculty} {
		_, err := q.CreateSupervisorAssignment(context.Background(), sqlcgen.CreateSupervisorAssignmentParams{
			PracticumID: p.ID, SupervisorID: supervisor.ID,
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	competencies.NewHandler(competencies.NewService(q, notifications.NewService(q))).RegisterRoutes(f.router, secret)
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

func (f fixture) catalogPath() string {
	return "/institutions/" + db.UUIDToString(f.university.ID) + "/competencies"
}

func TestRepeatedDemonstrationsReviewAndCorrection(t *testing.T) {
	f := setup(t)
	var definition, first, second, updated map[string]any
	catalog := f.catalogPath()
	f.request(t, "POST", catalog, f.admin, map[string]string{"name": "Community engagement"}, 201, &definition)
	input := map[string]any{"competencyId": definition["id"], "demonstratedOn": "2026-04-01", "evidence": "Original notes"}
	const demos = "/competency-demonstrations"
	f.request(t, "POST", demos, sqlcgen.User{}, input, 401, nil)
	f.request(t, "POST", demos, f.faculty, input, 403, nil)
	f.request(t, "POST", demos, f.student, input, 201, &first)
	f.request(t, "POST", demos, f.student, input, 201, &second)
	if first["id"] == second["id"] {
		t.Fatal("repeated competency was not stored as a separate demonstration")
	}
	path := demos + "/" + first["id"].(string)
	approved := map[string]any{"decision": "approved", "revision": 1}
	f.request(t, "POST", path+"/review", f.faculty, approved, 409, nil)
	f.request(t, "POST", path+"/review", f.outsider, approved, 403, nil)
	f.request(t, "POST", path+"/review", f.agency, map[string]any{"decision": "rejected", "revision": 1, "comment": "  "}, 400, nil)
	f.request(t, "POST", path+"/review", f.agency, approved, 200, nil)
	f.request(t, "POST", path+"/review", f.faculty, map[string]any{"decision": "rejected", "revision": 1, "comment": "Add the follow-up."}, 200, &updated)
	if updated["rejectionComment"] != "Add the follow-up." {
		t.Fatalf("correction missing: %v", updated)
	}

	// A catalog change must not invalidate existing work or rewrite its title.
	f.request(t, "PATCH", catalog+"/"+definition["id"].(string), f.admin, map[string]any{"active": false, "name": "Updated name"}, 200, nil)
	var active []map[string]any
	f.request(t, "GET", "/competencies/mine", f.student, nil, 200, &active)
	if len(active) != 0 {
		t.Fatalf("inactive competency still offered: %v", active)
	}
	f.request(t, "POST", demos, f.student, input, 400, nil)

	otherStudent := createUser(t, f.queries, sqlcgen.UserRoleStudent, f.other.ID)
	correction := map[string]any{"revision": 1, "demonstratedOn": "2026-04-02", "evidence": "Revised notes"}
	f.request(t, "POST", path+"/resubmit", otherStudent, correction, 404, nil)
	f.request(t, "POST", path+"/resubmit", f.student, correction, 200, &updated)
	if updated["competencyName"] != "Community engagement" || updated["revision"] != float64(2) ||
		updated["agencyStatus"] != "pending" || updated["facultyStatus"] != "pending" || updated["rejectionComment"] != nil {
		t.Fatalf("wrong state after resubmission: %v", updated)
	}
	f.request(t, "POST", path+"/resubmit", f.student, correction, 409, nil)
	f.request(t, "POST", path+"/review", f.agency, approved, 409, nil)
	approved["revision"] = 2
	f.request(t, "POST", path+"/review", f.faculty, approved, 409, nil)
	f.request(t, "POST", path+"/review", f.agency, approved, 200, nil)
	f.request(t, "POST", path+"/review", f.faculty, approved, 200, &updated)
	if updated["facultyStatus"] != "approved" {
		t.Fatalf("wrong final review state: %v", updated)
	}
	f.request(t, "GET", path+"/history", otherStudent, nil, 404, nil)
	var history []map[string]any
	f.request(t, "GET", path+"/history", f.student, nil, 200, &history)
	if len(history) != 1 || history[0]["evidence"] != "Original notes" || history[0]["comment"] != "Add the follow-up." {
		t.Fatalf("wrong archived rejection: %v", history)
	}
}

func TestCatalogScopeAndDuplicateName(t *testing.T) {
	f := setup(t)
	catalog := f.catalogPath()
	f.request(t, "POST", catalog, f.student, map[string]string{"name": "Interviewing"}, 403, nil)
	f.request(t, "POST", catalog, f.admin, map[string]string{"name": "  "}, 400, nil)
	other := "/institutions/" + db.UUIDToString(f.other.ID) + "/competencies"
	f.request(t, "POST", other, f.admin, map[string]string{"name": "Interviewing"}, 404, nil)
	otherAdmin := createUser(t, f.queries, sqlcgen.UserRoleAdministrator, f.other.ID)
	var definition map[string]any
	f.request(t, "POST", other, otherAdmin, map[string]string{"name": "Interviewing"}, 201, &definition)
	input := map[string]any{"competencyId": definition["id"], "demonstratedOn": "2026-04-01"}
	f.request(t, "POST", "/competency-demonstrations", f.student, input, 400, nil)
	f.request(t, "POST", catalog, f.admin, map[string]string{"name": " Interviewing "}, 201, nil)
	f.request(t, "POST", catalog, f.admin, map[string]string{"name": "interviewing"}, 409, nil)
}
