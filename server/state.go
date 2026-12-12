package main

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
)

type householdView struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}
type profileView struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Balance int    `json:"balance"`
}
type memberView struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Minutes int    `json:"minutes"`
}
type templateView struct {
	Recurrence         string  `json:"recurrence"`
	RecurrenceWeekday  *int    `json:"recurrenceWeekday"`
	RecurrenceWeekdays []int   `json:"recurrenceWeekdays"`
	RecurrenceTimezone *string `json:"recurrenceTimezone"`
	ID                 string  `json:"id"`
	RoomID             string  `json:"roomId"`
	Title              string  `json:"title"`
	Estimate           int     `json:"estimate"`
	Description        string  `json:"description"`
	Icon               string  `json:"icon"`
	Background         string  `json:"background"`
}
type taskView struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	Estimate    int     `json:"estimate"`
	DueDate     string  `json:"dueDate"`
	Status      string  `json:"status"`
	CreatorID   string  `json:"creatorId"`
	AssigneeID  *string `json:"assigneeId"`
	Minutes     *int    `json:"minutes"`
	RoomID      *string `json:"roomId"`
	Description string  `json:"description"`
	Icon        string  `json:"icon"`
	Background  string  `json:"background"`
}
type itemView struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Slot  string `json:"slot"`
	Price int    `json:"price"`
	Owned bool   `json:"owned"`
}
type rewardView struct {
	TaskID string `json:"taskId"`
	Kind   string `json:"kind"`
	Coins  int    `json:"coins"`
}
type stateView struct {
	Household  *householdView    `json:"household"`
	Profile    profileView       `json:"profile"`
	Members    []memberView      `json:"members"`
	Rooms      []householdView   `json:"rooms"`
	Templates  []templateView    `json:"templates"`
	Tasks      []taskView        `json:"tasks"`
	Rewards    []rewardView      `json:"rewards"`
	Items      []itemView        `json:"items"`
	Placements map[string]string `json:"placements"`
}

func collect[T any](ctx context.Context, tx pgx.Tx, scan func(pgx.CollectableRow) (T, error), query string, args ...any) ([]T, error) {
	rows, err := tx.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	values, err := pgx.CollectRows(rows, scan)
	if err != nil {
		return nil, err
	}
	if values == nil {
		values = []T{}
	}
	return values, nil
}

func (s *server) state(ctx context.Context, current user) (stateView, error) {
	result := stateView{
		Profile: profileView{ID: current.ID}, Members: []memberView{}, Rooms: []householdView{},
		Templates: []templateView{}, Tasks: []taskView{}, Rewards: []rewardView{}, Items: []itemView{}, Placements: map[string]string{},
	}
	// Read all panes from one consistent snapshot even when family members work concurrently.
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return result, err
	}
	defer tx.Rollback(ctx)
	if err = tx.QueryRow(ctx, "SELECT name FROM profiles WHERE id=$1", current.ID).Scan(&result.Profile.Name); err != nil {
		return result, err
	}
	household, err := householdID(ctx, tx, current.ID)
	if err != nil {
		return result, err
	}
	if household == "" {
		return result, tx.Commit(ctx)
	}
	result.Household = &householdView{ID: household}
	if err = tx.QueryRow(ctx, "SELECT name FROM households WHERE id=$1", household).Scan(&result.Household.Name); err != nil {
		return result, err
	}
	if err = tx.QueryRow(ctx, "SELECT coalesce(sum(delta),0) FROM ledger WHERE household_id=$1 AND user_id=$2", household, current.ID).Scan(&result.Profile.Balance); err != nil {
		return result, err
	}
	result.Members, err = collect(ctx, tx, func(row pgx.CollectableRow) (memberView, error) {
		var value memberView
		err := row.Scan(&value.ID, &value.Name, &value.Minutes)
		return value, err
	}, `SELECT p.id::text,p.name,coalesce(sum(t.minutes),0)
 FROM household_members m JOIN profiles p ON p.id=m.user_id
 LEFT JOIN tasks t ON t.household_id=m.household_id AND t.assignee_id=m.user_id
  AND t.completed_at >= date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
 WHERE m.household_id=$1 GROUP BY p.id,p.name ORDER BY p.name,p.id`, household)
	if err != nil {
		return result, err
	}
	result.Rooms, err = collect(ctx, tx, func(row pgx.CollectableRow) (householdView, error) {
		var value householdView
		err := row.Scan(&value.ID, &value.Name)
		return value, err
	}, "SELECT id::text,name FROM rooms WHERE household_id=$1 ORDER BY name,id", household)
	if err != nil {
		return result, err
	}
	result.Templates, err = collect(ctx, tx, func(row pgx.CollectableRow) (templateView, error) {
		var value templateView
		err := row.Scan(&value.ID, &value.RoomID, &value.Title, &value.Estimate, &value.Description, &value.Icon, &value.Background,
			&value.Recurrence, &value.RecurrenceWeekday, &value.RecurrenceWeekdays, &value.RecurrenceTimezone)
		return value, err
	}, `SELECT id::text,room_id::text,title,estimate,description,icon,background,recurrence,recurrence_weekdays[1],recurrence_weekdays,recurrence_timezone
 FROM templates WHERE household_id=$1 ORDER BY title,id`, household)
	if err != nil {
		return result, err
	}
	result.Tasks, err = collect(ctx, tx, func(row pgx.CollectableRow) (taskView, error) {
		var value taskView
		err := row.Scan(&value.ID, &value.Title, &value.Estimate, &value.DueDate, &value.Status, &value.CreatorID, &value.AssigneeID, &value.Minutes,
			&value.RoomID, &value.Description, &value.Icon, &value.Background)
		return value, err
	}, `SELECT id::text,title,estimate,to_char(due_date,'YYYY-MM-DD'),status,creator_id::text,assignee_id::text,minutes,room_id::text,description,icon,background
 FROM tasks WHERE household_id=$1 ORDER BY due_date,id`, household)
	if err != nil {
		return result, err
	}
	result.Rewards, err = collect(ctx, tx, func(row pgx.CollectableRow) (rewardView, error) {
		var value rewardView
		err := row.Scan(&value.TaskID, &value.Kind, &value.Coins)
		return value, err
	}, `SELECT reference,kind,delta FROM ledger
 WHERE household_id=$1 AND user_id=$2 AND kind IN ('task','creator') AND reward_seen_at IS NULL
 ORDER BY recorded_at,reference,kind DESC`, household, current.ID)
	if err != nil {
		return result, err
	}
	result.Items, err = collect(ctx, tx, func(row pgx.CollectableRow) (itemView, error) {
		var value itemView
		err := row.Scan(&value.ID, &value.Title, &value.Slot, &value.Price, &value.Owned)
		return value, err
	}, `SELECT c.id,c.title,c.slot,c.price,p.item_id IS NOT NULL FROM catalog_items c
 LEFT JOIN purchases p ON p.item_id=c.id AND p.household_id=$1 AND p.user_id=$2 ORDER BY c.price,c.id`, household, current.ID)
	if err != nil {
		return result, err
	}
	type placement struct{ slot, item string }
	placements, err := collect(ctx, tx, func(row pgx.CollectableRow) (placement, error) {
		var value placement
		err := row.Scan(&value.slot, &value.item)
		return value, err
	}, "SELECT slot,item_id FROM placements WHERE household_id=$1", household)
	if err != nil {
		return result, err
	}
	for _, value := range placements {
		result.Placements[value.slot] = value.item
	}
	if err = tx.Commit(ctx); err != nil {
		return result, fmt.Errorf("commit state snapshot: %w", err)
	}
	return result, nil
}
