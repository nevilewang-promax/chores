package main

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"
)

type apiError struct {
	status  int
	message string
}

func (e apiError) Error() string    { return e.message }
func bad(message string) error      { return apiError{400, message} }
func conflict(message string) error { return apiError{409, message} }
func missing(message string) error  { return apiError{404, message} }

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	origin := r.Header.Get("Origin")
	w.Header().Add("Vary", "Origin")
	if origin != "" && s.origins[origin] {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key")
	}
	if r.Method == http.MethodOptions {
		if origin != "" && !s.origins[origin] {
			writeError(w, apiError{403, "不允许此来源"})
			return
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	if (r.URL.Path == "/health" || r.URL.Path == "/api/health") && r.Method == http.MethodGet {
		ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
		defer cancel()
		if err := s.db.Ping(ctx); err != nil {
			writeError(w, apiError{503, "数据库暂不可用"})
			return
		}
		writeJSON(w, 200, map[string]bool{"ok": true})
		return
	}
	if !strings.HasPrefix(r.URL.Path, "/api/") {
		writeError(w, missing("找不到接口"))
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	current, err := s.authenticate(r)
	if err != nil {
		writeError(w, err)
		return
	}
	var result any
	if r.Method == http.MethodGet && r.URL.Path == "/api/state" {
		if _, err = s.db.Exec(r.Context(), "INSERT INTO profiles(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING", current.ID, current.Name); err == nil {
			result, err = s.state(r.Context(), current)
		}
	} else if r.Method == http.MethodPost || r.Method == http.MethodPatch || r.Method == http.MethodDelete {
		var payload []byte
		payload, err = io.ReadAll(http.MaxBytesReader(w, r.Body, 128<<10))
		if err != nil {
			err = bad("请求内容过大或无效")
		} else {
			result, err = s.mutate(r, current, payload)
		}
	} else {
		err = missing("找不到接口")
	}
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, 200, result)
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(value); err != nil {
		log.Printf("write response: %v", err)
	}
}
func writeError(w http.ResponseWriter, err error) {
	var failure apiError
	if !errors.As(err, &failure) {
		log.Printf("request failed: %v", err)
		failure = apiError{500, "服务暂不可用，请稍后重试"}
	}
	writeJSON(w, failure.status, map[string]string{"error": failure.message})
}

func validID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for _, i := range []int{8, 13, 18, 23} {
		if value[i] != '-' {
			return false
		}
	}
	raw, err := hex.DecodeString(strings.ReplaceAll(value, "-", ""))
	return err == nil && len(raw) == 16
}
func clean(value string, max int) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" || utf8.RuneCountInString(value) > max || strings.ContainsRune(value, 0) {
		return "", bad("请输入有效的名称")
	}
	return value, nil
}
func decode(payload []byte, dest any) error {
	if err := json.Unmarshal(payload, dest); err != nil {
		return bad("无效的请求数据")
	}
	return nil
}
