package main

import (
	"fmt"
	"io/fs"
	"net/http"
	"os"
	"path"
	"strings"
)

func mountWeb(api http.Handler, distDir, basePath string) (http.Handler, error) {
	if distDir == "" {
		return api, nil
	}
	basePath = strings.TrimSuffix(basePath, "/")
	if basePath != "" && (!strings.HasPrefix(basePath, "/") || path.Clean(basePath) != basePath || strings.ContainsAny(basePath, "%?#{}")) {
		return nil, fmt.Errorf("invalid WEB_BASE_PATH %q", basePath)
	}
	files := os.DirFS(distDir)
	if info, err := fs.Stat(files, "index.html"); err != nil || !info.Mode().IsRegular() {
		return nil, fmt.Errorf("WEB_DIST_DIR %q must contain the built index.html", distDir)
	}
	mux := http.NewServeMux()
	mux.Handle("/health", api)
	mux.Handle(basePath+"/api/", http.StripPrefix(basePath, api))
	if basePath != "" {
		mux.HandleFunc(basePath, func(w http.ResponseWriter, r *http.Request) {
			target := basePath + "/"
			if r.URL.RawQuery != "" {
				target += "?" + r.URL.RawQuery
			}
			http.Redirect(w, r, target, http.StatusPermanentRedirect)
		})
	}
	mux.Handle(basePath+"/", http.StripPrefix(basePath, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := strings.TrimPrefix(r.URL.Path, "/")
		switch {
		case name == "":
			name = "index.html"
		case name == "manifest.webmanifest", name == "sw.js", name == "offline.html":
		case name == "icon-192.png", name == "icon-512.png", name == "apple-touch-icon.png":
		case strings.HasPrefix(name, "assets/"):
			info, err := fs.Stat(files, name)
			if err != nil || !info.Mode().IsRegular() {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
		default:
			http.NotFound(w, r)
			return
		}
		if !strings.HasPrefix(name, "assets/") {
			w.Header().Set("Cache-Control", "no-cache")
		}
		http.ServeFileFS(w, r, files, name)
	})))
	return mux, nil
}
