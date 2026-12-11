package main

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
)

type user struct {
	ID   string
	Name string
}

func (s *server) authenticate(r *http.Request) (user, error) {
	token := r.Header.Get("Authorization")
	if !strings.HasPrefix(token, "Bearer ") || len(token) <= 7 {
		return user{}, apiError{401, "请先登录"}
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, s.authURL+"/auth/v1/user", nil)
	if err != nil {
		return user{}, err
	}
	req.Header.Set("Authorization", token)
	req.Header.Set("apikey", s.authKey)
	response, err := s.client.Do(req)
	if err != nil {
		return user{}, apiError{503, "登录服务暂不可用"}
	}
	defer response.Body.Close()
	if response.StatusCode == 401 || response.StatusCode == 403 || response.StatusCode == 400 {
		return user{}, apiError{401, "登录已失效，请重新登录"}
	}
	if response.StatusCode != 200 {
		return user{}, apiError{503, "登录服务暂不可用"}
	}
	var data struct {
		ID       string `json:"id"`
		Email    string `json:"email"`
		Metadata struct {
			Name     string `json:"name"`
			FullName string `json:"full_name"`
		} `json:"user_metadata"`
	}
	if err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&data); err != nil {
		return user{}, err
	}
	if !validID(data.ID) {
		return user{}, apiError{401, "登录已失效，请重新登录"}
	}
	name := strings.TrimSpace(data.Metadata.Name)
	if name == "" {
		name = strings.TrimSpace(data.Metadata.FullName)
	}
	if name == "" {
		name, _, _ = strings.Cut(data.Email, "@")
	}
	if name == "" {
		name = "家庭成员"
	}
	nameRunes := []rune(name)
	if len(nameRunes) > 80 {
		name = string(nameRunes[:80])
	}
	return user{data.ID, name}, nil
}
