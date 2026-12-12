package main

import (
	"context"
	"log"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type recurrenceInput struct {
	Recurrence         *string
	RecurrenceWeekday  *int
	RecurrenceWeekdays []int
	RecurrenceTimezone string
}

func saveRecurrence(ctx context.Context, tx pgx.Tx, actor, household, id string, input recurrenceInput) error {
	if input.Recurrence == nil {
		return nil
	}
	frequency := *input.Recurrence
	weekdays := []int{}
	var timezone, creator *string
	switch frequency {
	case "none":
	case "daily", "weekly":
		if frequency == "weekly" {
			weekdays = input.RecurrenceWeekdays
			if weekdays == nil && input.RecurrenceWeekday != nil {
				weekdays = []int{*input.RecurrenceWeekday}
			}
			if len(weekdays) == 0 || len(weekdays) > 7 {
				return bad("请选择每周的发布日")
			}
			slices.Sort(weekdays)
			for index, weekday := range weekdays {
				if weekday < 1 || weekday > 7 || (index > 0 && weekdays[index-1] == weekday) {
					return bad("请选择有效且不重复的每周发布日")
				}
			}
		}
		var valid bool
		if err := tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=$1)", input.RecurrenceTimezone).Scan(&valid); err != nil {
			return err
		}
		if !valid {
			return bad("请选择有效的时区")
		}
		timezone, creator = &input.RecurrenceTimezone, &actor
	default:
		return bad("请选择有效的重复频率")
	}
	_, err := tx.Exec(ctx, `UPDATE templates SET
 recurrence_creator_id=CASE WHEN recurrence=$1 AND recurrence_weekdays=$2
   AND recurrence_timezone IS NOT DISTINCT FROM $3 THEN recurrence_creator_id ELSE $4 END,
 recurrence=$1,recurrence_weekdays=$2,recurrence_timezone=$3
 WHERE id=$5 AND household_id=$6`, frequency, weekdays, timezone, creator, id, household)
	if err != nil || frequency == "none" {
		return err
	}
	return publishRecurring(ctx, tx, time.Now(), &id)
}

type recurringExecutor interface {
	Exec(context.Context, string, ...any) (pgconn.CommandTag, error)
}

func publishRecurring(ctx context.Context, db recurringExecutor, now time.Time, template *string) error {
	// Lock the schedule while copying it so edits or deletion take effect consistently.
	_, err := db.Exec(ctx, `INSERT INTO tasks
 (household_id,template_id,room_id,title,estimate,due_date,creator_id,description,icon,background,automatically_published)
 SELECT t.household_id,t.id,t.room_id,t.title,t.estimate,local_day.day,t.recurrence_creator_id,t.description,t.icon,t.background,true
 FROM templates t
 CROSS JOIN LATERAL (SELECT timezone(t.recurrence_timezone,$1::timestamptz)::date AS day) local_day
 WHERE ($2::uuid IS NULL OR t.id=$2) AND
   (t.recurrence='daily' OR (t.recurrence='weekly' AND extract(isodow FROM local_day.day)::int=ANY(t.recurrence_weekdays)))
 ORDER BY t.id FOR SHARE OF t
 ON CONFLICT (template_id,due_date) WHERE automatically_published DO NOTHING`, now, template)
	return err
}

func (s *server) runRecurring(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		batch, cancel := context.WithTimeout(ctx, 10*time.Second)
		err := publishRecurring(batch, s.db, time.Now(), nil)
		cancel()
		if err != nil && ctx.Err() == nil {
			log.Printf("Publish scheduled chores: %v", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
