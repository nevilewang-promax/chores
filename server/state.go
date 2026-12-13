package main

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
)

type roomView struct {
	ID         string   `json:"id"`
	Name       string   `json:"name"`
	Categories []string `json:"categories"`
}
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
	PublishedAt            time.Time `json:"publishedAt"`
	ID                     string    `json:"id"`
	Title                  string    `json:"title"`
	Estimate               int       `json:"estimate"`
	DueDate                string    `json:"dueDate"`
	Status                 string    `json:"status"`
	CreatorID              string    `json:"creatorId"`
	AutomaticallyPublished bool      `json:"automaticallyPublished"`
	Urgent                 bool      `json:"urgent"`
	AssigneeID             *string   `json:"assigneeId"`
	Minutes                *int      `json:"minutes"`
	RoomID                 *string   `json:"roomId"`
	Description            string    `json:"description"`
	Icon                   string    `json:"icon"`
	Background             string    `json:"background"`
}
type itemView struct {
	ID    string  `json:"id"`
	Title string  `json:"title"`
	Slot  string  `json:"slot"`
	Price int     `json:"price"`
	Owned bool    `json:"owned"`
	Width float64 `json:"width"`
	Depth float64 `json:"depth"`
}
type inventoryView struct {
	ItemID  string `json:"itemId"`
	OwnerID string `json:"ownerId"`
}
type furnitureView struct {
	inventoryView
	X        float64 `json:"x"`
	Z        float64 `json:"z"`
	Rotation int     `json:"rotation"`
	slot     string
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
	Rooms      []roomView        `json:"rooms"`
	Templates  []templateView    `json:"templates"`
	Tasks      []taskView        `json:"tasks"`
	Rewards    []rewardView      `json:"rewards"`
	Items      []itemView        `json:"items"`
	Inventory  []inventoryView   `json:"inventory"`
	Furniture  []furnitureView   `json:"furniture"`
	Placements map[string]string `json:"placements"`
}

func queueRows[T any](batch *pgx.Batch, dest *[]T, scan pgx.RowToFunc[T], query string, args ...any) {
	batch.Queue(query, args...).Query(func(rows pgx.Rows) error {
		values, err := pgx.CollectRows(rows, scan)
		if err == nil && values != nil {
			*dest = values
		}
		return err
	})
}

func (s *server) state(ctx context.Context, current user) (stateView, error) {
	result := stateView{
		Inventory: []inventoryView{}, Furniture: []furnitureView{},
		Profile: profileView{ID: current.ID}, Members: []memberView{}, Rooms: []roomView{},
		Templates: []templateView{}, Tasks: []taskView{}, Rewards: []rewardView{}, Items: []itemView{}, Placements: map[string]string{},
	}
	// Read all panes from one consistent snapshot even when family members work concurrently.
	tx, err := s.db.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return result, err
	}
	defer tx.Rollback(ctx)
	var householdID, householdName *string
	err = tx.QueryRow(ctx, `SELECT p.name,h.id::text,h.name
 FROM profiles p LEFT JOIN household_members m ON m.user_id=p.id
 LEFT JOIN households h ON h.id=m.household_id WHERE p.id=$1`, current.ID).
		Scan(&result.Profile.Name, &householdID, &householdName)
	if err != nil {
		return result, err
	}
	if householdID == nil {
		return result, tx.Commit(ctx)
	}
	household := *householdID
	result.Household = &householdView{ID: household, Name: *householdName}

	// Pipeline the independent reads on the same connection and snapshot.
	batch := &pgx.Batch{}
	batch.Queue("SELECT coalesce(sum(delta),0) FROM ledger WHERE household_id=$1 AND user_id=$2", household, current.ID).
		QueryRow(func(row pgx.Row) error { return row.Scan(&result.Profile.Balance) })
	queueRows(batch, &result.Members, func(row pgx.CollectableRow) (memberView, error) {
		var value memberView
		err := row.Scan(&value.ID, &value.Name, &value.Minutes)
		return value, err
	}, `SELECT p.id::text,p.name,coalesce(sum(t.minutes),0)
 FROM household_members m JOIN profiles p ON p.id=m.user_id
 LEFT JOIN tasks t ON t.household_id=m.household_id AND t.assignee_id=m.user_id
  AND t.completed_at >= date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
 WHERE m.household_id=$1 GROUP BY p.id,p.name ORDER BY p.name,p.id`, household)
	queueRows(batch, &result.Rooms, func(row pgx.CollectableRow) (roomView, error) {
		var value roomView
		err := row.Scan(&value.ID, &value.Name, &value.Categories)
		return value, err
	}, "SELECT id::text,name,categories FROM rooms WHERE household_id=$1 ORDER BY name,id", household)
	queueRows(batch, &result.Templates, func(row pgx.CollectableRow) (templateView, error) {
		var value templateView
		err := row.Scan(&value.ID, &value.RoomID, &value.Title, &value.Estimate, &value.Description, &value.Icon, &value.Background,
			&value.Recurrence, &value.RecurrenceWeekday, &value.RecurrenceWeekdays, &value.RecurrenceTimezone)
		return value, err
	}, `SELECT id::text,room_id::text,title,estimate,description,icon,background,recurrence,recurrence_weekdays[1],recurrence_weekdays,recurrence_timezone
 FROM templates WHERE household_id=$1 ORDER BY title,id`, household)
	queueRows(batch, &result.Tasks, func(row pgx.CollectableRow) (taskView, error) {
		var value taskView
		err := row.Scan(&value.ID, &value.Title, &value.Estimate, &value.DueDate, &value.Status, &value.CreatorID, &value.AssigneeID, &value.Minutes,
			&value.RoomID, &value.Description, &value.Icon, &value.Background, &value.AutomaticallyPublished, &value.Urgent, &value.PublishedAt)
		return value, err
	}, `SELECT id::text,title,estimate,to_char(due_date,'YYYY-MM-DD'),status,creator_id::text,assignee_id::text,minutes,room_id::text,description,icon,background,automatically_published,urgent,published_at
 FROM tasks WHERE household_id=$1 ORDER BY due_date,id`, household)
	queueRows(batch, &result.Rewards, func(row pgx.CollectableRow) (rewardView, error) {
		var value rewardView
		err := row.Scan(&value.TaskID, &value.Kind, &value.Coins)
		return value, err
	}, `SELECT reference,kind,delta FROM ledger
 WHERE household_id=$1 AND user_id=$2 AND kind IN ('task','creator') AND reward_seen_at IS NULL
 ORDER BY recorded_at,reference,kind DESC`, household, current.ID)
	queueRows(batch, &result.Items, func(row pgx.CollectableRow) (itemView, error) {
		var value itemView
		err := row.Scan(&value.ID, &value.Title, &value.Slot, &value.Price, &value.Owned, &value.Width, &value.Depth)
		return value, err
	}, `SELECT c.id,c.title,c.slot,c.price,p.item_id IS NOT NULL,c.width,c.depth FROM catalog_items c
 LEFT JOIN purchases p ON p.item_id=c.id AND p.household_id=$1 AND p.user_id=$2 ORDER BY c.price,c.id`, household, current.ID)
	queueRows(batch, &result.Inventory, func(row pgx.CollectableRow) (inventoryView, error) {
		var value inventoryView
		err := row.Scan(&value.ItemID, &value.OwnerID)
		return value, err
	}, "SELECT item_id,user_id::text FROM purchases WHERE household_id=$1 ORDER BY item_id,user_id", household)
	queueRows(batch, &result.Furniture, func(row pgx.CollectableRow) (furnitureView, error) {
		var value furnitureView
		err := row.Scan(&value.slot, &value.ItemID, &value.OwnerID, &value.X, &value.Z, &value.Rotation)
		return value, err
	}, `SELECT slot,item_id,user_id::text,x,z,rotation FROM placements
 WHERE household_id=$1 ORDER BY placed_at,item_id,user_id`, household)
	if err := tx.SendBatch(ctx, batch).Close(); err != nil {
		return result, fmt.Errorf("read state snapshot: %w", err)
	}
	// Older clients can display only the most recently placed item in each slot.
	for _, value := range result.Furniture {
		result.Placements[value.slot] = value.ItemID
	}
	if err = tx.Commit(ctx); err != nil {
		return result, fmt.Errorf("commit state snapshot: %w", err)
	}
	return result, nil
}
