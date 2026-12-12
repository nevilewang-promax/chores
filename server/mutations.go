package main

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/jackc/pgx/v5"
	"net/http"
	"strings"
)

func householdID(ctx context.Context, tx pgx.Tx, id string) (string, error) {
	var household string
	err := tx.QueryRow(ctx, "SELECT household_id::text FROM household_members WHERE user_id=$1", id).Scan(&household)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", nil
	}
	return household, err
}

func (s *server) mutate(r *http.Request, current user, payload []byte) (any, error) {
	ctx := r.Context()
	key := strings.TrimSpace(r.Header.Get("Idempotency-Key"))
	if len(key) > 128 {
		return nil, bad("请求标识过长")
	}
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, "INSERT INTO profiles(id,name) VALUES($1,$2) ON CONFLICT(id) DO NOTHING", current.ID, current.Name); err != nil {
		return nil, err
	}
	// Serialize this member's changes, including their balance and idempotent retries.
	if _, err = tx.Exec(ctx, "SELECT id FROM profiles WHERE id=$1 FOR UPDATE", current.ID); err != nil {
		return nil, err
	}
	fingerprint := sha256.Sum256(append([]byte(r.Method+" "+r.URL.Path+"\n"), payload...))
	if key != "" {
		var oldFingerprint, oldResponse []byte
		err = tx.QueryRow(ctx, "SELECT fingerprint,response FROM request_keys WHERE user_id=$1 AND request_key=$2", current.ID, key).Scan(&oldFingerprint, &oldResponse)
		switch {
		case err == nil:
			if subtle.ConstantTimeCompare(oldFingerprint, fingerprint[:]) != 1 {
				return nil, conflict("该请求标识已被使用")
			}
			return json.RawMessage(oldResponse), nil
		case !errors.Is(err, pgx.ErrNoRows):
			return nil, err
		}
	}
	household, err := householdID(ctx, tx, current.ID)
	if err != nil {
		return nil, err
	}
	result, err := s.dispatch(ctx, tx, current.ID, household, r.Method, r.URL.Path, payload)
	if err != nil {
		return nil, err
	}
	if result == nil {
		result = map[string]bool{"ok": true}
	}
	if key != "" {
		value, err := json.Marshal(result)
		if err != nil {
			return nil, err
		}
		if _, err = tx.Exec(ctx, "INSERT INTO request_keys(user_id,request_key,fingerprint,response) VALUES($1,$2,$3,$4::jsonb)", current.ID, key, fingerprint[:], string(value)); err != nil {
			return nil, err
		}
	}
	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}
	return result, nil
}

func makeInvite(ctx context.Context, tx pgx.Tx, household string) (map[string]string, error) {
	var secret [10]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return nil, err
	}
	code := strings.ToUpper(hex.EncodeToString(secret[:]))
	digest := sha256.Sum256([]byte(code))
	_, err := tx.Exec(ctx, "INSERT INTO invitations(code_hash,household_id) VALUES($1,$2)", digest[:], household)
	return map[string]string{"inviteCode": code}, err
}

func (s *server) dispatch(ctx context.Context, tx pgx.Tx, userID, household, method, path string, payload []byte) (any, error) {
	var err error
	if method == http.MethodPost && path == "/api/household" {
		var input struct{ Name string }
		if err = decode(payload, &input); err != nil {
			return nil, err
		}
		name, err := clean(input.Name, 80)
		if err != nil {
			return nil, err
		}
		if household != "" {
			return nil, conflict("你已经在一个家庭中")
		}
		if err = tx.QueryRow(ctx, "INSERT INTO households(name) VALUES($1) RETURNING id::text", name).Scan(&household); err != nil {
			return nil, err
		}
		if _, err = tx.Exec(ctx, "INSERT INTO household_members(household_id,user_id) VALUES($1,$2)", household, userID); err != nil {
			return nil, err
		}
		if _, err = tx.Exec(ctx, `
   WITH seeded AS (
    INSERT INTO rooms(household_id,name,categories)
    SELECT $1,name,ARRAY[name] FROM unnest(ARRAY['厨房','客厅','卫生间']) AS r(name)
    RETURNING id,name
   )
   INSERT INTO templates(household_id,room_id,title,estimate)
   SELECT $1,id,listing.title,listing.estimate FROM seeded
   JOIN (VALUES ('厨房','洗碗',15),('厨房','擦厨房台面',10),('客厅','清扫地面',20),('卫生间','清洁洗手台',10)) listing(room_name,title,estimate)
   ON seeded.name=listing.room_name`, household); err != nil {
			return nil, err
		}
		return makeInvite(ctx, tx, household)
	}
	if method == http.MethodPost && path == "/api/join" {
		var input struct{ Code string }
		if err = decode(payload, &input); err != nil {
			return nil, err
		}
		if household != "" {
			return nil, conflict("你已经在一个家庭中")
		}
		code := strings.ToUpper(strings.TrimSpace(input.Code))
		digest := sha256.Sum256([]byte(code))
		err = tx.QueryRow(ctx, `UPDATE invitations SET used_at=now()
    WHERE code_hash=$1 AND used_at IS NULL AND expires_at>now() RETURNING household_id::text`, digest[:]).Scan(&household)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, bad("邀请码无效或已过期")
		}
		if err != nil {
			return nil, err
		}
		_, err = tx.Exec(ctx, "INSERT INTO household_members(household_id,user_id) VALUES($1,$2)", household, userID)
		return nil, err
	}
	if household == "" {
		return nil, apiError{403, "请先加入一个家庭"}
	}
	switch {
	case method == http.MethodPost && path == "/api/invite":
		return makeInvite(ctx, tx, household)
	case method == http.MethodPost && path == "/api/rooms":
		return nil, saveRoom(ctx, tx, household, "", payload)
	case method == http.MethodPatch && strings.HasPrefix(path, "/api/rooms/"):
		id := strings.TrimPrefix(path, "/api/rooms/")
		if !validID(id) {
			return nil, missing("房间不存在")
		}
		return nil, saveRoom(ctx, tx, household, id, payload)
	case method == http.MethodPost && path == "/api/templates/import":
		return nil, importTemplates(ctx, tx, household, payload)
	case method == http.MethodPost && path == "/api/templates/delete":
		return nil, deleteTemplates(ctx, tx, household, payload)
	case method == http.MethodPost && path == "/api/templates" || method == http.MethodPatch && strings.HasPrefix(path, "/api/templates/"):
		return nil, changeTemplate(ctx, tx, userID, household, method, strings.TrimPrefix(path, "/api/templates/"), payload)
	case method == http.MethodPost && path == "/api/tasks":
		return nil, createTasks(ctx, tx, userID, household, payload)
	case method == http.MethodPatch && strings.HasPrefix(path, "/api/tasks/"):
		return nil, editPublishedTask(ctx, tx, userID, household, strings.TrimPrefix(path, "/api/tasks/"), payload)
	case method == http.MethodPost && path == "/api/rewards/seen":
		var input struct{ TaskID, Kind string }
		if err = decode(payload, &input); err != nil {
			return nil, err
		}
		if !validID(input.TaskID) || (input.Kind != "task" && input.Kind != "creator") {
			return nil, bad("奖励记录无效")
		}
		_, err = tx.Exec(ctx, `UPDATE ledger SET reward_seen_at=now()
 WHERE household_id=$1 AND user_id=$2 AND reference=$3 AND kind=$4 AND reward_seen_at IS NULL`, household, userID, input.TaskID, input.Kind)
		return nil, err
	case method == http.MethodPost && strings.HasPrefix(path, "/api/tasks/"):
		taskID, action, _ := strings.Cut(strings.TrimPrefix(path, "/api/tasks/"), "/")
		return nil, changeTask(ctx, tx, userID, household, taskID, action, payload)
	case method == http.MethodPost && path == "/api/redeem":
		return nil, s.redeem(ctx, tx, userID, household, payload)
	case method == http.MethodPost && path == "/api/purchase":
		return nil, purchaseItem(ctx, tx, userID, household, payload)
	case method == http.MethodPost && path == "/api/place":
		return nil, placeItem(ctx, tx, userID, household, payload)
	default:
		return nil, missing("找不到接口")
	}
}
