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
			choreInput
			DueDate        string
			TemplateID     *string
			RoomID         *string
			SaveAsTemplate bool
			Urgent         bool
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
		if err := task.validate(); err != nil {
			return err
		}
		if task.DueDate == "" {
			task.DueDate = today
		}
		dueDate, err := time.Parse(time.DateOnly, task.DueDate)
		if err != nil || dueDate.Year() < 1900 {
			return bad("请选择有效日期")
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
			savedID, err := insertTemplate(ctx, tx, household, *room, task.choreInput)
			if err != nil {
				return err
			}
			template = &savedID
		}
		if _, err = tx.Exec(ctx, `INSERT INTO tasks(household_id,template_id,room_id,title,estimate,due_date,creator_id,description,icon,background,urgent)
 VALUES($1,$2,$3,$4,$5,$6,$7,coalesce($8,''),coalesce($9,'spark'),coalesce($10,'default'),$11)`,
			household, template, room, task.Title, task.Estimate, dueDate, userID, task.Description, task.Icon, task.Background, task.Urgent); err != nil {
			return err
		}
	}
	return nil
}

func editPublishedTask(ctx context.Context, tx pgx.Tx, userID, household, id string, payload []byte) error {
	if !validID(id) {
		return missing("任务不存在")
	}
	var input struct {
		choreInput
		RoomID string
		Urgent bool
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	if err := input.validate(); err != nil {
		return err
	}
	var room *string
	if input.RoomID != "" {
		roomID, err := findRoom(ctx, tx, household, input.RoomID)
		if err != nil {
			return err
		}
		room = &roomID
	}
	result, err := tx.Exec(ctx, `UPDATE tasks SET title=$1,estimate=$2,description=coalesce($3,description),
 icon=coalesce($4,icon),background=coalesce($5,background),room_id=$6,urgent=$7
 WHERE id=$8 AND household_id=$9 AND creator_id=$10 AND NOT automatically_published AND status IN ('open','claimed')`,
		input.Title, input.Estimate, input.Description, input.Icon, input.Background, room, input.Urgent, id, household, userID)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return conflict("只能编辑自己手动发布且尚未完成的任务")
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
	case "delete":
		if creator != userID || automaticallyPublished || (status != "open" && status != "claimed") {
			return conflict("只能删除自己手动发布且尚未完成的任务")
		}
		var input struct{ AssigneeID *string }
		if err = decode(payload, &input); err != nil {
			return err
		}
		if (assignee == nil) != (input.AssigneeID == nil) || (assignee != nil && *assignee != *input.AssigneeID) {
			return conflict("认领人已变更，请重新确认删除")
		}
		_, err = tx.Exec(ctx, "DELETE FROM tasks WHERE id=$1 AND household_id=$2", id, household)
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
