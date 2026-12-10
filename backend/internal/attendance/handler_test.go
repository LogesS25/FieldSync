package attendance_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/fieldsync/backend/internal/attendance"
	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
	"github.com/fieldsync/backend/internal/testutil"
)

const testSecret = "test-secret-do-not-use-in-prod"

func newTestRouter(t *testing.T) (*gin.Engine, testFixture) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	f := newFixture(t)
	r := gin.New()
	attendance.NewHandler(f.svc).RegisterRoutes(r, testSecret)
	return r, f
}

func tokenFor(t *testing.T, user sqlcgen.User) string {
	t.Helper()
	token, err := auth.GenerateAccessToken(testSecret, db.UUIDToString(user.ID), string(user.Role), time.Hour)
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}
	return token
}

func doJSON(t *testing.T, r *gin.Engine, method, path, bearerToken string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatalf("encoding request body: %v", err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if bearerToken != "" {
		req.Header.Set("Authorization", "Bearer "+bearerToken)
	}
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	return rec
}

func TestCreateHandler_RejectsInvalidSession(t *testing.T) {
	r, f := newTestRouter(t)

	rec := doJSON(t, r, http.MethodPost, "/attendance", tokenFor(t, f.student), map[string]any{
		"attendanceDate": "2026-01-05",
		"session":        "afternoon",
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want %d; body = %s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
}

func TestCreateHandler_RejectsHoursBelowStoredPrecision(t *testing.T) {
	r, f := newTestRouter(t)
	rec := doJSON(t, r, http.MethodPost, "/attendance", tokenFor(t, f.student), map[string]any{
		"attendanceDate": "2026-01-05",
		"session":        "morning",
		"hours":          0.001,
	})
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400; body = %s", rec.Code, rec.Body.String())
	}
}

func TestAgencyReviewHandler_RequiresAgencyRole(t *testing.T) {
	r, f := newTestRouter(t)

	createRec := doJSON(t, r, http.MethodPost, "/attendance", tokenFor(t, f.student), map[string]any{
		"attendanceDate": "2026-01-05",
		"session":        "morning",
	})
	var created map[string]any
	if err := json.Unmarshal(createRec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decoding create response: %v", err)
	}

	rec := doJSON(t, r, http.MethodPost, "/attendance/"+created["id"].(string)+"/agency-review", tokenFor(t, f.faculty), map[string]string{
		"decision": "approved",
	})
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d (only agency_supervisor role may agency-review); body = %s", rec.Code, http.StatusForbidden, rec.Body.String())
	}
}

func TestFullApprovalFlow_AgencyThenFaculty(t *testing.T) {
	r, f := newTestRouter(t)
	studentToken := tokenFor(t, f.student)

	createRec := doJSON(t, r, http.MethodPost, "/attendance", studentToken, map[string]any{
		"attendanceDate": "2026-01-05",
		"session":        "morning",
		"hours":          6,
	})
	if createRec.Code != http.StatusCreated {
		t.Fatalf("create status = %d, want %d; body = %s", createRec.Code, http.StatusCreated, createRec.Body.String())
	}
	var created map[string]any
	if err := json.Unmarshal(createRec.Body.Bytes(), &created); err != nil {
		t.Fatalf("decoding create response: %v", err)
	}
	recordID := created["id"].(string)

	facultyTooEarly := doJSON(t, r, http.MethodPost, "/attendance/"+recordID+"/faculty-review", tokenFor(t, f.faculty), map[string]string{"decision": "approved"})
	if facultyTooEarly.Code != http.StatusConflict {
		t.Fatalf("premature faculty review status = %d, want %d; body = %s", facultyTooEarly.Code, http.StatusConflict, facultyTooEarly.Body.String())
	}

	agencyRec := doJSON(t, r, http.MethodPost, "/attendance/"+recordID+"/agency-review", tokenFor(t, f.agencySup), map[string]string{"decision": "approved"})
	if agencyRec.Code != http.StatusOK {
		t.Fatalf("agency review status = %d, want %d; body = %s", agencyRec.Code, http.StatusOK, agencyRec.Body.String())
	}

	facultyRec := doJSON(t, r, http.MethodPost, "/attendance/"+recordID+"/faculty-review", tokenFor(t, f.faculty), map[string]string{"decision": "approved"})
	if facultyRec.Code != http.StatusOK {
		t.Fatalf("faculty review status = %d, want %d; body = %s", facultyRec.Code, http.StatusOK, facultyRec.Body.String())
	}

	listRec := doJSON(t, r, http.MethodGet, "/attendance", studentToken, nil)
	var records []map[string]any
	if err := json.Unmarshal(listRec.Body.Bytes(), &records); err != nil {
		t.Fatalf("decoding list response: %v", err)
	}
	if len(records) != 1 {
		t.Fatalf("len(records) = %d, want 1", len(records))
	}
	if records[0]["agencyStatus"] != "approved" || records[0]["facultyStatus"] != "approved" {
		t.Errorf("record = %+v, want both statuses approved", records[0])
	}
}

func TestFacultyRejectionAndAttendanceResubmission(t *testing.T) {
	r, f := newTestRouter(t)
	student := tokenFor(t, f.student)
	agency := tokenFor(t, f.agencySup)
	faculty := tokenFor(t, f.faculty)
	otherStudent := tokenFor(t, testutil.CreateTestUser(t, f.queries, sqlcgen.UserRoleStudent))

	post := func(path, token string, body map[string]any, status int) map[string]any {
		t.Helper()
		rec := doJSON(t, r, http.MethodPost, path, token, body)
		if rec.Code != status {
			t.Fatalf("POST %s = %d, want %d: %s", path, rec.Code, status, rec.Body.String())
		}
		var result map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &result); err != nil {
			t.Fatal(err)
		}
		return result
	}

	attendance := map[string]any{
		"attendanceDate": "2026-01-05", "session": "morning", "hours": 3,
		"signedInAt": "2026-01-05T09:00:00Z",
	}
	post("/attendance", student, attendance, http.StatusBadRequest)
	attendance["signedOutAt"] = "2026-01-05T08:59:00Z"
	post("/attendance", student, attendance, http.StatusBadRequest)
	attendance["signedOutAt"] = "2026-01-05T12:00:00Z"
	original := post("/attendance", student, attendance, http.StatusCreated)
	if original["signedInAt"] != "2026-01-05T09:00:00Z" || original["signedOutAt"] != "2026-01-05T12:00:00Z" {
		t.Fatalf("wrong original times: %v", original)
	}
	path := "/attendance/" + original["id"].(string)
	approve := map[string]any{"decision": "approved", "revision": 1}
	correction := map[string]any{"attendanceDate": "2026-01-06", "session": "evening", "hours": 4, "revision": 1,
		"signedInAt": "2026-01-06T13:00:00Z", "signedOutAt": "2026-01-06T17:00:00Z"}
	post(path+"/resubmit", student, correction, http.StatusConflict)
	post(path+"/agency-review", agency, approve, http.StatusOK)
	post(path+"/faculty-review", faculty, map[string]any{
		"decision": "rejected", "revision": 1, "comment": "  ",
	}, http.StatusBadRequest)
	rejected := post(path+"/faculty-review", faculty, map[string]any{
		"decision": "rejected", "revision": 1, "comment": "  Correct the date, session and hours. ",
	}, http.StatusOK)
	if rejected["rejectionComment"] != "Correct the date, session and hours." || rejected["facultyStatus"] != "rejected" {
		t.Fatalf("unexpected rejection: %v", rejected)
	}

	post(path+"/resubmit", faculty, correction, http.StatusForbidden)
	post(path+"/resubmit", otherStudent, correction, http.StatusForbidden)
	updated := post(path+"/resubmit", student, correction, http.StatusOK)
	if updated["id"] != original["id"] || updated["attendanceDate"] != "2026-01-06" ||
		updated["session"] != "evening" || updated["hours"] != float64(4) || updated["revision"] != float64(2) ||
		updated["agencyStatus"] != "pending" || updated["facultyStatus"] != "pending" ||
		updated["rejectionComment"] != nil || updated["signedInAt"] != "2026-01-06T13:00:00Z" || updated["signedOutAt"] != "2026-01-06T17:00:00Z" {
		t.Fatalf("unexpected resubmission: %v", updated)
	}
	post(path+"/resubmit", student, correction, http.StatusConflict)
	post(path+"/agency-review", agency, approve, http.StatusConflict)
	post(path+"/agency-review", agency, map[string]any{"decision": "approved"}, http.StatusConflict)
	approve["revision"] = 2
	post(path+"/faculty-review", faculty, approve, http.StatusConflict)
	post(path+"/agency-review", agency, approve, http.StatusOK)
	post(path+"/faculty-review", faculty, approve, http.StatusOK)
}
