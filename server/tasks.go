package main

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
)

func createTasks(ctx context.Context, tx pgx.Tx, userID, household string, payload []byte) error {
	var input struct {
		Tasks []struct {
			Title          string
			Estimate       int
			DueDate        string
			TemplateID     *string
			RoomID         *string
			Description    *string
			Icon           *string
			Background     *string
			SaveAsTemplate bool
		}
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	if len(input.Tasks) < 1 || len(input.Tasks) > 100 {
		return bad("每次可发布 1 到 100 个任务")
	}
	today := time.Now().UTC().Format(time.DateOnly)
	for _, task := range input.Tasks {
		title, err := clean(task.Title, 120)
		if err != nil {
			return err
		}
		if task.Estimate < 1 || task.Estimate > 1440 {
			return bad("预计时长应为 1 到 1440 分钟")
		}
		if task.DueDate == "" {
			task.DueDate = today
		}
		dueDate, err := time.Parse(time.DateOnly, task.DueDate)
		if err != nil || dueDate.Year() < 1900 {
			return bad("请选择有效日期")
		}
		if err = validateChoreDetails(task.Description, task.Icon, task.Background); err != nil {
			return err
		}
		var template *string
		if task.TemplateID != nil && *task.TemplateID != "" {
			if !validID(*task.TemplateID) {
				return missing("模板不存在")
			}
			var sourceID, sourceRoom, description, icon, background string
			err = tx.QueryRow(ctx, "SELECT id::text,room_id::text,description,icon,background FROM templates WHERE id=$1 AND household_id=$2", *task.TemplateID, household).
				Scan(&sourceID, &sourceRoom, &description, &icon, &background)
			if errors.Is(err, pgx.ErrNoRows) {
				return missing("模板不存在")
			}
			if err != nil {
				return err
			}
			template = &sourceID
			if task.RoomID == nil || *task.RoomID == "" {
				task.RoomID = &sourceRoom
			}
			if task.Description == nil {
				task.Description = &description
			}
			if task.Icon == nil {
				task.Icon = &icon
			}
			if task.Background == nil {
				task.Background = &background
			}
		}
		var room *string
		if task.RoomID != nil && *task.RoomID != "" {
			roomID, err := findRoom(ctx, tx, household, *task.RoomID)
			if err != nil {
				return err
			}
			room = &roomID
		}
		if task.SaveAsTemplate {
			if room == nil {
				return bad("另存为模板前请选择房间")
			}
			savedID, err := insertTemplate(ctx, tx, household, *room, title, task.Estimate, task.Description, task.Icon, task.Background)
			if err != nil {
				return err
			}
			template = &savedID
		}
		if _, err = tx.Exec(ctx, `INSERT INTO tasks(household_id,template_id,room_id,title,estimate,due_date,creator_id,description,icon,background)
 VALUES($1,$2,$3,$4,$5,$6,$7,coalesce($8,''),coalesce($9,'spark'),coalesce($10,'default'))`,
			household, template, room, title, task.Estimate, dueDate, userID, task.Description, task.Icon, task.Background); err != nil {
			return err
		}
	}
	return nil
}

func changeTask(ctx context.Context, tx pgx.Tx, userID, household, id, action string, payload []byte) error {
	if !validID(id) {
		return missing("任务不存在")
	}
	var status, creator string
	var assignee *string
	var recorded *int
	var estimate int
	var automaticallyPublished bool
	err := tx.QueryRow(ctx, "SELECT status,creator_id::text,assignee_id::text,minutes,estimate,automatically_published FROM tasks WHERE id=$1 AND household_id=$2 FOR UPDATE", id, household).Scan(&status, &creator, &assignee, &recorded, &estimate, &automaticallyPublished)
	if errors.Is(err, pgx.ErrNoRows) {
		return missing("任务不存在")
	}
	if err != nil {
		return err
	}
	mine := assignee != nil && *assignee == userID
	switch action {
	case "claim":
		if mine && status == "claimed" {
			return nil
		}
		if status != "open" {
			return conflict("此任务已被领取或完成")
		}
		_, err = tx.Exec(ctx, "UPDATE tasks SET status='claimed',assignee_id=$1 WHERE id=$2", userID, id)
	case "release":
		if status == "open" {
			return nil
		}
		if !mine || status != "claimed" {
			return conflict("只能释放自己领取且未完成的任务")
		}
		_, err = tx.Exec(ctx, "UPDATE tasks SET status='open',assignee_id=NULL WHERE id=$1", id)
	case "complete":
		var input struct{ Minutes int }
		if err = decode(payload, &input); err != nil {
			return err
		}
		if input.Minutes < 1 || input.Minutes > 1440 {
			return bad("实际用时应为 1 到 1440 分钟")
		}
		if mine && status == "completed" && recorded != nil && *recorded == input.Minutes {
			return nil
		}
		if !mine || status != "claimed" {
			return conflict("只能完成自己领取且未完成的任务")
		}
		if input.Minutes > estimate*2 {
			return bad("实际用时不得超过预计时长的两倍")
		}
		if _, err = tx.Exec(ctx, "UPDATE tasks SET status='completed',minutes=$1,completed_at=now() WHERE id=$2", input.Minutes, id); err != nil {
			return err
		}
		_, err = tx.Exec(ctx, `INSERT INTO ledger(household_id,user_id,kind,reference,delta)
 SELECT $1::uuid,$2::uuid,'task',$3::text,$4::int
 UNION ALL SELECT $1,$5::uuid,'creator',$3,1 WHERE NOT $6::bool`, household, userID, id, input.Minutes, creator, automaticallyPublished)
	default:
		return missing("找不到接口")
	}
	return err
}
