package main

import (
	"context"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
)

func createRoom(ctx context.Context, tx pgx.Tx, household string, payload []byte) error {
	var input struct{ Name string }
	if err := decode(payload, &input); err != nil {
		return err
	}
	name, err := clean(input.Name, 80)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, "INSERT INTO rooms(household_id,name) VALUES($1,$2)", household, name)
	return err
}

type templateInput struct {
	recurrenceInput
	RoomID      string
	Title       string
	Estimate    int
	Description *string
	Icon        *string
	Background  *string
}

var iconName = regexp.MustCompile(`^[a-z][a-z0-9-]{0,31}$`)

func validateChoreDetails(description, icon, background *string) error {
	if background != nil {
		switch *background {
		case "default", "mint", "sky", "lavender", "peach", "sand":
		default:
			return bad("请选择有效背景色")
		}
	}
	if description != nil {
		*description = strings.TrimSpace(*description)
		if utf8.RuneCountInString(*description) > 200 || strings.ContainsRune(*description, 0) {
			return bad("描述最多可填写 200 个字符")
		}
	}
	if icon != nil {
		*icon = strings.TrimSpace(*icon)
		if !iconName.MatchString(*icon) {
			return bad("请选择有效图标")
		}
	}
	return nil
}

func findRoom(ctx context.Context, tx pgx.Tx, household, id string) (string, error) {
	if !validID(id) {
		return "", missing("房间不存在")
	}
	var room string
	err := tx.QueryRow(ctx, "SELECT id::text FROM rooms WHERE id=$1 AND household_id=$2 FOR KEY SHARE", id, household).Scan(&room)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", missing("房间不存在")
	}
	return room, err
}

func insertTemplate(ctx context.Context, tx pgx.Tx, household, room, title string, estimate int, description, icon, background *string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `INSERT INTO templates(household_id,room_id,title,estimate,description,icon,background)
 VALUES($1,$2,$3,$4,coalesce($5,''),coalesce($6,'spark'),coalesce($7,'default')) RETURNING id::text`,
		household, room, title, estimate, description, icon, background).Scan(&id)
	return id, err
}

func changeTemplate(ctx context.Context, tx pgx.Tx, actor, household, method, id string, payload []byte) error {
	if method == http.MethodPost && id != "/api/templates" || method != http.MethodPost && !validID(id) {
		return missing("模板不存在")
	}
	var input templateInput
	if err := decode(payload, &input); err != nil {
		return err
	}
	title, err := clean(input.Title, 120)
	if err != nil {
		return err
	}
	if input.Estimate < 1 || input.Estimate > 1440 {
		return bad("预计时长应为 1 到 1440 分钟")
	}
	if err = validateChoreDetails(input.Description, input.Icon, input.Background); err != nil {
		return err
	}
	room, err := findRoom(ctx, tx, household, input.RoomID)
	if err != nil {
		return err
	}
	if method == http.MethodPost {
		id, err = insertTemplate(ctx, tx, household, room, title, input.Estimate, input.Description, input.Icon, input.Background)
		if err != nil {
			return err
		}
		return saveRecurrence(ctx, tx, actor, household, id, input.recurrenceInput)
	}
	result, err := tx.Exec(ctx, `UPDATE templates SET room_id=$1,title=$2,estimate=$3,
 description=coalesce($4,description),icon=coalesce($5,icon),background=coalesce($6,background)
 WHERE id=$7 AND household_id=$8`, room, title, input.Estimate, input.Description, input.Icon, input.Background, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("模板不存在")
	}
	if err != nil {
		return err
	}
	return saveRecurrence(ctx, tx, actor, household, id, input.recurrenceInput)
}
