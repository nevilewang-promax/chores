package main

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

func TestLocalAPI(t *testing.T) {
	if os.Getenv("CHORES_LOCAL_TEST") != "1" {
		t.Skip("set CHORES_LOCAL_TEST=1 to run against local PostgreSQL")
	}
	ctx, cancel := context.WithTimeout(t.Context(), 90*time.Second)
	defer cancel()
	const base = "postgresql://postgres@127.0.0.1:18763/"
	const options = "?sslmode=disable"
	admin, err := pgx.Connect(ctx, base+"postgres"+options)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close(context.Background())
	name := fmt.Sprintf("chores_test_%d", time.Now().UnixNano())
	if _, err := admin.Exec(ctx, "CREATE DATABASE "+name); err != nil {
		t.Fatal(err)
	}
	defer func() {
		cleanup, stop := context.WithTimeout(context.Background(), 10*time.Second)
		defer stop()
		if _, err := admin.Exec(cleanup, "DROP DATABASE "+name); err != nil {
			t.Errorf("clean up %s: %v", name, err)
		}
	}()

	db, err := openDatabase(ctx, base+name+options)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	files, err := filepath.Glob("migrations/*.sql")
	if err != nil || len(files) == 0 {
		t.Fatalf("find migrations: %v (%d files)", err, len(files))
	}
	for _, file := range files {
		if filepath.Base(file) == "007_studio_furniture.sql" {
			// A separate household with all five formerly supported slots occupied.
			_, err := db.Exec(ctx, `INSERT INTO profiles VALUES('00000000-0000-4000-8000-000000000003','Owner');
 INSERT INTO households VALUES('00000000-0000-4000-8000-000000000004','Old studio');
 INSERT INTO household_members VALUES('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000003');
 INSERT INTO purchases SELECT household_id,user_id,id FROM household_members CROSS JOIN catalog_items;
 INSERT INTO placements SELECT household_id,user_id,slot,item_id FROM purchases
 JOIN catalog_items ON id=item_id WHERE item_id<>'rug'`, pgx.QueryExecModeSimpleProtocol)
			if err != nil {
				t.Fatal(err)
			}
		}
		sql, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(ctx, string(sql), pgx.QueryExecModeSimpleProtocol); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
	}
	var migrated int
	err = db.QueryRow(ctx, `SELECT count(*) FROM placements
 WHERE user_id='00000000-0000-4000-8000-000000000003' AND x IS NOT NULL AND z IS NOT NULL`).Scan(&migrated)
	if err != nil || migrated != 5 {
		t.Fatalf("migrated %d of 5 old placements: %v", migrated, err)
	}
	var foreignRoom string
	err = db.QueryRow(ctx, `WITH other AS (INSERT INTO households(name) VALUES('Other') RETURNING id)
 INSERT INTO rooms(household_id,name) SELECT id,'Kitchen' FROM other RETURNING id::text`).Scan(&foreignRoom)
	if err != nil {
		t.Fatal(err)
	}

	users := map[string]string{
		"Bearer local-a": "00000000-0000-4000-8000-000000000001",
		"Bearer local-b": "00000000-0000-4000-8000-000000000002",
	}
	auth := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id, ok := users[r.Header.Get("Authorization")]
		if !ok || r.URL.Path != "/auth/v1/user" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		writeJSON(w, 200, map[string]string{"id": id})
	}))
	defer auth.Close()
	api := httptest.NewServer(&server{
		db: db, authURL: auth.URL, client: auth.Client(), coupon: "local", couponValue: 500,
	})
	defer api.Close()
	cmd := exec.CommandContext(ctx, "node", "../tests/api-smoke.mjs")
	cmd.Env = append(os.Environ(), "CHORES_API_URL="+api.URL, "CHORES_TOKEN_A=local-a",
		"CHORES_TOKEN_B=local-b", "CHORES_FOREIGN_ROOM_ID="+foreignRoom,
		"CHORES_TEST_COUPON_CODE=local", "CHORES_TEST_COUPON_VALUE=500")
	output, err := cmd.CombinedOutput()
	t.Log(string(output))
	if err != nil {
		t.Fatal(err)
	}
}
