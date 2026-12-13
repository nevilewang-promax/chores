package main

import (
	"context"
	"errors"
	"math"

	"github.com/jackc/pgx/v5"
)

type position struct {
	x, z     float64
	rotation int
}

type footprint struct {
	width, depth float64
	slot         string
}

type rectangle struct {
	left, right, back, front float64
}

func (item footprint) bounds(at position) rectangle {
	width, depth := item.width, item.depth
	if at.rotation == 90 || at.rotation == 270 {
		width, depth = depth, width
	}
	return rectangle{at.x - width/2, at.x + width/2, at.z - depth/2, at.z + depth/2}
}

// Edge contact is allowed, including roundoff from rotating a footprint.
const tolerance = 1e-6

func (a rectangle) overlaps(b rectangle) bool {
	return a.left < b.right-tolerance && a.right > b.left+tolerance &&
		a.back < b.front-tolerance && a.front > b.back+tolerance
}

type occupiedSpot struct {
	rectangle
	slot string
}

func (a rectangle) contains(b rectangle) bool {
	return b.left >= a.left-tolerance && b.right <= a.right+tolerance &&
		b.back >= a.back-tolerance && b.front <= a.front+tolerance
}

func portable(slot string) bool {
	return slot == "plant" || slot == "lamp" || slot == "shelf"
}

func (a occupiedSpot) supports(b occupiedSpot) bool {
	return (a.slot == "dining-table" || a.slot == "cabinet") && portable(b.slot) && a.contains(b.rectangle)
}

func (item footprint) fits(at position, occupied []occupiedSpot) bool {
	if item.slot == "wall" {
		rightWall := at.rotation == 270 && math.Abs(at.x-3.46) < tolerance
		frontWall := at.rotation == 180 && math.Abs(at.z-2.46) < tolerance && at.x >= -1.25-tolerance
		if !rightWall && !frontWall {
			return false
		}
	}
	box := item.bounds(at)
	if box.left < -3.5-tolerance || box.right > 3.5+tolerance || box.back < -2.5-tolerance || box.front > 2.5+tolerance {
		return false
	}
	bathroom := rectangle{-3.5, -1.45, -2.5, -0.4}
	kitchen := rectangle{-3.5, -2.8, -0.4, 2.5}
	// Keep these bounds in sync with studio/layout.ts. The sink separates the two surfaces.
	fridge := rectangle{-3.46, -2.90, -.33, .26}
	counter := rectangle{-3.45, -2.85, .91, 2.44}
	onTop := portable(item.slot) && (fridge.contains(box) || counter.contains(box))
	if box.overlaps(bathroom) || (box.overlaps(kitchen) && !onTop) {
		return false
	}
	for _, other := range occupied {
		candidate := occupiedSpot{box, item.slot}
		if box.overlaps(other.rectangle) && !candidate.supports(other) && !other.supports(candidate) {
			return false
		}
	}
	return true
}

// Clients predating the studio send only an item ID. Find a vacant spot without
// removing another member's furniture or overwriting its coordinates.
func (item footprint) vacant(occupied []occupiedSpot) (position, bool) {
	if item.slot == "wall" {
		for i := -21; i <= 21; i++ {
			spot := position{3.46, float64(i) / 10, 270}
			if item.fits(spot, occupied) {
				return spot, true
			}
		}
		for i := -24; i <= 31; i++ {
			spot := position{float64(i) / 10, 2.46, 180}
			if item.fits(spot, occupied) {
				return spot, true
			}
		}
	} else {
		for x := -27; x <= 34; x++ {
			for z := -24; z <= 24; z++ {
				spot := position{float64(x) / 10, float64(z) / 10, 0}
				if item.fits(spot, occupied) {
					return spot, true
				}
			}
		}
	}
	return position{}, false
}

func placeItem(ctx context.Context, tx pgx.Tx, userID, household string, payload []byte) error {
	var input struct {
		ItemID, OwnerID string
		X, Z            *float64
		Rotation        int
		Remove          bool
	}
	if err := decode(payload, &input); err != nil {
		return err
	}
	if input.OwnerID == "" {
		input.OwnerID = userID
	}
	if !validID(input.OwnerID) {
		return bad("无效的家具所有者")
	}
	if (input.X == nil) != (input.Z == nil) || input.Rotation < 0 || input.Rotation >= 360 || input.Rotation%90 != 0 ||
		(input.X == nil && input.Rotation != 0) || (input.Remove && input.X != nil) {
		return bad("家具位置或旋转角度无效")
	}

	// Serialize the check and write for the entire household, including empty spots.
	if _, err := tx.Exec(ctx, "SELECT id FROM households WHERE id=$1 FOR NO KEY UPDATE", household); err != nil {
		return err
	}
	var item footprint
	var owned bool
	err := tx.QueryRow(ctx, `SELECT c.slot,c.width,c.depth,p.item_id IS NOT NULL FROM catalog_items c
 LEFT JOIN purchases p ON p.household_id=$1 AND p.user_id=$2 AND p.item_id=c.id
 WHERE c.id=$3`, household, input.OwnerID, input.ItemID).Scan(&item.slot, &item.width, &item.depth, &owned)
	if errors.Is(err, pgx.ErrNoRows) {
		return missing("家具不存在")
	}
	if err != nil {
		return err
	}
	if !owned {
		return bad("家庭仓库中没有这件家具")
	}
	if input.Remove {
		_, err := tx.Exec(ctx, "DELETE FROM placements WHERE household_id=$1 AND user_id=$2 AND item_id=$3", household, input.OwnerID, input.ItemID)
		return err
	}
	rows, err := tx.Query(ctx, `SELECT c.slot,c.width,c.depth,p.x,p.z,p.rotation
 FROM placements p JOIN catalog_items c ON c.id=p.item_id
 WHERE p.household_id=$1 AND (p.user_id,p.item_id) <> ($2::uuid,$3::text)
 AND (p.slot='floor')=($4::text='floor') AND (p.slot='wall')=($4::text='wall')`,
		household, input.OwnerID, input.ItemID, item.slot)
	if err != nil {
		return err
	}
	occupied, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (occupiedSpot, error) {
		var other footprint
		var at position
		err := row.Scan(&other.slot, &other.width, &other.depth, &at.x, &at.z, &at.rotation)
		return occupiedSpot{other.bounds(at), other.slot}, err
	})
	if err != nil {
		return err
	}
	var at position
	if input.X == nil {
		var found bool
		at, found = item.vacant(occupied)
		if !found {
			return conflict("没有足够空间，请先调整其他家具")
		}
	} else {
		at = position{*input.X, *input.Z, input.Rotation}
		if !item.fits(at, occupied) {
			return conflict("这个位置放不下，请换个位置")
		}
	}
	_, err = tx.Exec(ctx, `INSERT INTO placements(household_id,user_id,item_id,slot,x,z,rotation)
 VALUES($1,$2,$3,$4,$5,$6,$7)
 ON CONFLICT (household_id,user_id,item_id) DO UPDATE SET
 x=excluded.x,z=excluded.z,rotation=excluded.rotation,placed_at=clock_timestamp()`,
		household, input.OwnerID, input.ItemID, item.slot, at.x, at.z, at.rotation)
	return err
}
