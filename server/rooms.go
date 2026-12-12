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

func saveRoom(ctx context.Context, tx pgx.Tx, household, id string, payload []byte) error {
	var input struct {
		Name       string
		Categories []string
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	name, err := clean(input.Name, 80)
	if err != nil {
		return err
	}
	seen := map[string]bool{}
	for _, category := range input.Categories {
		switch category {
		case "厨房", "客厅", "卫生间", "卧室", "餐厅", "书房", "儿童房", "阳台", "洗衣房", "衣帽间", "玄关", "储藏室", "宠物区", "通用空间":
		default:
			return bad("请选择有效的房间类型")
		}
		if seen[category] || (category == "通用空间" && len(input.Categories) > 1) {
			return bad("房间类型重复或冲突")
		}
		seen[category] = true
	}
	if id == "" {
		_, err = tx.Exec(ctx, "INSERT INTO rooms(household_id,name,categories) VALUES($1,$2,coalesce($3::text[],'{}'))", household, name, input.Categories)
		return err
	}
	if len(input.Categories) == 0 {
		return bad("请选择房间类型")
	}
	result, err := tx.Exec(ctx, "UPDATE rooms SET name=$1,categories=$2 WHERE id=$3 AND household_id=$4", name, input.Categories, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("房间不存在")
	}
	return err
}

type templateInput struct {
	recurrenceInput
	choreInput
	RoomID string
}

type choreInput struct {
	Title       string
	Estimate    int
	Description *string
	Icon        *string
	Background  *string
}

var iconName = regexp.MustCompile(`^[a-z][a-z0-9-]{0,31}$`)

func (input *choreInput) validate() error {
	title, err := clean(input.Title, 120)
	if err != nil {
		return err
	}
	input.Title = title
	if input.Estimate < 1 || input.Estimate > 1440 {
		return bad("预计时长应为 1 到 1440 分钟")
	}
	description, icon, background := input.Description, input.Icon, input.Background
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

func insertTemplate(ctx context.Context, tx pgx.Tx, household, room string, input choreInput) (string, error) {
	var id string
	err := tx.QueryRow(ctx, `INSERT INTO templates(household_id,room_id,title,estimate,description,icon,background)
 VALUES($1,$2,$3,$4,coalesce($5,''),coalesce($6,'spark'),coalesce($7,'default')) RETURNING id::text`,
		household, room, input.Title, input.Estimate, input.Description, input.Icon, input.Background).Scan(&id)
	return id, err
}

// Imports never carry a schedule. Serialize imports per room so two members
// picking the same presets concurrently only add the missing templates.
func importTemplates(ctx context.Context, tx pgx.Tx, household string, payload []byte) error {
	var input struct {
		RoomID    string
		Templates []choreInput
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	if len(input.Templates) < 1 || len(input.Templates) > 100 {
		return bad("请选择 1 到 100 项家务")
	}
	for i := range input.Templates {
		if err := input.Templates[i].validate(); err != nil {
			return err
		}
	}
	room, err := findRoom(ctx, tx, household, input.RoomID)
	if err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, "SELECT id FROM rooms WHERE id=$1 FOR NO KEY UPDATE", room); err != nil {
		return err
	}
	titles, err := tx.Query(ctx, "SELECT title FROM templates WHERE room_id=$1 AND household_id=$2", room, household)
	if err != nil {
		return err
	}
	existing, err := pgx.CollectRows(titles, pgx.RowTo[string])
	if err != nil {
		return err
	}
	seen := make(map[string]bool)
	for _, title := range existing {
		seen[strings.TrimSpace(title)] = true
	}
	for _, item := range input.Templates {
		if seen[item.Title] {
			continue
		}
		if _, err := insertTemplate(ctx, tx, household, room, item); err != nil {
			return err
		}
		seen[item.Title] = true
	}
	return nil
}

func deleteTemplates(ctx context.Context, tx pgx.Tx, household string, payload []byte) error {
	var input struct {
		RoomID string
		IDs    []string
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	if !validID(input.RoomID) || len(input.IDs) == 0 {
		return bad("请选择要删除的模板")
	}
	for _, id := range input.IDs {
		if !validID(id) {
			return bad("模板编号无效")
		}
	}
	result, err := tx.Exec(ctx, `DELETE FROM templates WHERE household_id=$1 AND room_id=$2 AND id=ANY($3::uuid[])`,
		household, input.RoomID, input.IDs)
	if err != nil {
		return err
	}
	if result.RowsAffected() != int64(len(input.IDs)) {
		return conflict("模板已变动，请重新选择")
	}
	return nil
}

func changeTemplate(ctx context.Context, tx pgx.Tx, actor, household, method, id string, payload []byte) error {
	if method == http.MethodPatch && !validID(id) {
		return missing("模板不存在")
	}
	var input templateInput
	if err := decode(payload, &input); err != nil {
		return err
	}
	if err := input.validate(); err != nil {
		return err
	}
	room, err := findRoom(ctx, tx, household, input.RoomID)
	if err != nil {
		return err
	}
	if method == http.MethodPost {
		id, err = insertTemplate(ctx, tx, household, room, input.choreInput)
		if err != nil {
			return err
		}
		return saveRecurrence(ctx, tx, actor, household, id, input.recurrenceInput)
	}
	result, err := tx.Exec(ctx, `UPDATE templates SET room_id=$1,title=$2,estimate=$3,
 description=coalesce($4,description),icon=coalesce($5,icon),background=coalesce($6,background)
 WHERE id=$7 AND household_id=$8`, room, input.Title, input.Estimate, input.Description, input.Icon, input.Background, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("模板不存在")
	}
	if err != nil {
		return err
	}
	return saveRecurrence(ctx, tx, actor, household, id, input.recurrenceInput)
}
