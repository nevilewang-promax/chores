package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestMountWebOnSubpath(t *testing.T) {
	dist := t.TempDir()
	if err := os.WriteFile(filepath.Join(dist, "index.html"), []byte("chores"), 0600); err != nil {
		t.Fatal(err)
	}
	api := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, r.URL.Path)
	})
	handler, err := mountWeb(api, dist, "/chores")
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		method, path, body, location string
		status                       int
	}{
		{http.MethodGet, "/chores?code=test", "", "/chores/?code=test", 308},
		{http.MethodGet, "/chores/", "chores", "", 200},
		{http.MethodPost, "/chores/api/tasks", "/api/tasks", "", 200},
		{http.MethodGet, "/choresmismatch", "404 page not found\n", "", 404},
		{http.MethodGet, "/api/state", "404 page not found\n", "", 404},
	} {
		result := httptest.NewRecorder()
		handler.ServeHTTP(result, httptest.NewRequest(test.method, test.path, nil))
		if result.Code != test.status || result.Header().Get("Location") != test.location ||
			(test.body != "" && result.Body.String() != test.body) {
			t.Errorf("%s %s returned %d, Location %q, body %q", test.method, test.path, result.Code, result.Header().Get("Location"), result.Body.String())
		}
	}
}
