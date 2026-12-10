package httpserver

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/fieldsync/backend/internal/config"
)

func TestProductionCORSAndRouteRegistration(t *testing.T) {
	cfg := &config.Config{Env: "production", StorageDir: t.TempDir()}
	if _, err := NewRouter(nil, cfg); err == nil {
		t.Fatal("production accepted without configured origins")
	}
	cfg.AllowedOrigins = []string{"https://pilot.example.org"}
	router, err := NewRouter(nil, cfg)
	if err != nil {
		t.Fatal(err)
	}
	registration := httptest.NewRecorder()
	router.ServeHTTP(registration, httptest.NewRequest(http.MethodPost, "/auth/register", nil))
	if registration.Code != http.StatusNotFound {
		t.Fatalf("production exposes self-registration: got %d", registration.Code)
	}
	for _, tc := range []struct {
		origin string
		status int
	}{
		{"https://pilot.example.org", http.StatusNoContent},
		{"https://other.example.org", http.StatusForbidden},
	} {
		req := httptest.NewRequest(http.MethodOptions, "/auth/login", nil)
		req.Header.Set("Origin", tc.origin)
		req.Header.Set("Access-Control-Request-Method", http.MethodPost)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != tc.status {
			t.Fatalf("origin %q: got %d, want %d", tc.origin, w.Code, tc.status)
		}
		if tc.status == http.StatusNoContent && w.Header().Get("Access-Control-Allow-Origin") != tc.origin {
			t.Fatalf("missing allow-origin for %q", tc.origin)
		}
	}
}
