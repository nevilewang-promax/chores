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

func changeRoom(ctx context.Context, tx pgx.Tx, household, method, id string, payload []byte) error {
	if method == http.MethodPost && id != "/api/rooms" || method != http.MethodPost && !validID(id) {
		return missing("房间不存在")
	}
	if method == http.MethodDelete {
		result, err := tx.Exec(ctx, "DELETE FROM rooms WHERE id=$1 AND household_id=$2", id, household)
		if err == nil && result.RowsAffected() == 0 {
			return missing("房间不存在")
		}
		return err
	}
	var input struct{ Name string }
	if err := decode(payload, &input); err != nil {
		return err
	}
	name, err := clean(input.Name, 80)
	if err != nil {
		return err
	}
	if method == http.MethodPost {
		_, err = tx.Exec(ctx, "INSERT INTO rooms(household_id,name) VALUES($1,$2)", household, name)
		return err
	}
	result, err := tx.Exec(ctx, "UPDATE rooms SET name=$1 WHERE id=$2 AND household_id=$3", name, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("房间不存在")
	}
	return err
}

type templateInput struct {
	RoomID      string
	Title       string
	Estimate    int
	Description *string
	Icon        *string
}

var iconName = regexp.MustCompile(`^[a-z][a-z0-9-]{0,31}$`)

func validateChoreDetails(description, icon *string) error {
	if description != nil {
		*description = strings.TrimSpace(*description)
		if utf8.RuneCountInString(*description) > 1000 || strings.ContainsRune(*description, 0) {
			return bad("描述最多可填写 1000 个字符")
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

func insertTemplate(ctx context.Context, tx pgx.Tx, household, room, title string, estimate int, description, icon *string) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `INSERT INTO templates(household_id,room_id,title,estimate,description,icon)
 VALUES($1,$2,$3,$4,coalesce($5,''),coalesce($6,'spark')) RETURNING id::text`,
		household, room, title, estimate, description, icon).Scan(&id)
	return id, err
}

func changeTemplate(ctx context.Context, tx pgx.Tx, household, method, id string, payload []byte) error {
	if method == http.MethodPost && id != "/api/templates" || method != http.MethodPost && !validID(id) {
		return missing("模板不存在")
	}
	if method == http.MethodDelete {
		result, err := tx.Exec(ctx, "DELETE FROM templates WHERE id=$1 AND household_id=$2", id, household)
		if err == nil && result.RowsAffected() == 0 {
			return missing("模板不存在")
		}
		return err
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
	if err = validateChoreDetails(input.Description, input.Icon); err != nil {
		return err
	}
	room, err := findRoom(ctx, tx, household, input.RoomID)
	if err != nil {
		return err
	}
	if method == http.MethodPost {
		_, err = insertTemplate(ctx, tx, household, room, title, input.Estimate, input.Description, input.Icon)
		return err
	}
	result, err := tx.Exec(ctx, `UPDATE templates SET room_id=$1,title=$2,estimate=$3,
 description=coalesce($4,description),icon=coalesce($5,icon)
 WHERE id=$6 AND household_id=$7`, room, title, input.Estimate, input.Description, input.Icon, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("模板不存在")
	}
	return err
}
