package main

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"github.com/jackc/pgx/v5"
	"strings"
)

func (s *server) redeem(ctx context.Context, tx pgx.Tx, userID, household string, payload []byte) error {
	var input struct{ Code string }
	if err := decode(payload, &input); err != nil {
		return err
	}
	expected := sha256.Sum256([]byte(s.coupon))
	given := sha256.Sum256([]byte(strings.TrimSpace(input.Code)))
	if s.coupon == "" || subtle.ConstantTimeCompare(expected[:], given[:]) != 1 {
		return bad("兑换码无效")
	}
	_, err := tx.Exec(ctx, `INSERT INTO ledger(household_id,user_id,kind,reference,delta) VALUES($1,$2,'coupon','welcome',$3)
   ON CONFLICT DO NOTHING`, household, userID, s.couponValue)
	return err
}

func changeItem(ctx context.Context, tx pgx.Tx, userID, household, path string, payload []byte) error {
	var input struct{ ItemID string }
	if err := decode(payload, &input); err != nil {
		return err
	}
	var slot string
	var price int
	var owned bool
	err := tx.QueryRow(ctx, `SELECT slot,price,EXISTS(SELECT 1 FROM purchases WHERE item_id=catalog_items.id AND household_id=$1 AND user_id=$2)
  FROM catalog_items WHERE id=$3`, household, userID, input.ItemID).Scan(&slot, &price, &owned)
	if errors.Is(err, pgx.ErrNoRows) {
		return missing("装饰不存在")
	}
	if err != nil {
		return err
	}
	if path == "/api/place" {
		if !owned {
			return bad("请先购买此装饰")
		}
		_, err = tx.Exec(ctx, `INSERT INTO placements(household_id,user_id,slot,item_id) VALUES($1,$2,$3,$4)
   ON CONFLICT (household_id,slot) DO UPDATE SET user_id=excluded.user_id,item_id=excluded.item_id`, household, userID, slot, input.ItemID)
		return err
	}
	if owned {
		return nil
	}
	var balance int
	if err = tx.QueryRow(ctx, "SELECT coalesce(sum(delta),0) FROM ledger WHERE household_id=$1 AND user_id=$2", household, userID).Scan(&balance); err != nil {
		return err
	}
	if balance < price {
		return conflict("余额不足")
	}
	if _, err = tx.Exec(ctx, "INSERT INTO purchases(household_id,user_id,item_id) VALUES($1,$2,$3)", household, userID, input.ItemID); err != nil {
		return err
	}
	_, err = tx.Exec(ctx, "INSERT INTO ledger(household_id,user_id,kind,reference,delta) VALUES($1,$2,'purchase',$3,$4)", household, userID, input.ItemID, -price)
	return err
}
