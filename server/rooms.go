package main

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
	"net/http"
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
	RoomID   string
	Title    string
	Estimate int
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
	if !validID(input.RoomID) {
		return missing("房间不存在")
	}
	if input.Estimate < 1 || input.Estimate > 1440 {
		return bad("预计时长应为 1 到 1440 分钟")
	}
	var room string
	err = tx.QueryRow(ctx, "SELECT id::text FROM rooms WHERE id=$1 AND household_id=$2 FOR KEY SHARE", input.RoomID, household).Scan(&room)
	if errors.Is(err, pgx.ErrNoRows) {
		return missing("房间不存在")
	}
	if err != nil {
		return err
	}
	if method == http.MethodPost {
		_, err = tx.Exec(ctx, "INSERT INTO templates(household_id,room_id,title,estimate) VALUES($1,$2,$3,$4)", household, room, title, input.Estimate)
		return err
	}
	result, err := tx.Exec(ctx, "UPDATE templates SET room_id=$1,title=$2,estimate=$3 WHERE id=$4 AND household_id=$5", room, title, input.Estimate, id, household)
	if err == nil && result.RowsAffected() == 0 {
		return missing("模板不存在")
	}
	return err
}
