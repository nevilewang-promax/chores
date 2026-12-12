package main

import (
	"context"
	"errors"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"
)

type server struct {
	db                       *pgxpool.Pool
	authURL, authKey, coupon string
	couponValue              int
	origins                  map[string]bool
	client                   *http.Client
}

func main() {
	ctx := context.Background()
	for _, key := range []string{"DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"} {
		if os.Getenv(key) == "" {
			log.Fatalf("%s is required", key)
		}
	}
	db, err := openDatabase(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	s := &server{
		db: db, authURL: strings.TrimRight(os.Getenv("SUPABASE_URL"), "/"), authKey: os.Getenv("SUPABASE_PUBLISHABLE_KEY"),
		coupon: strings.TrimSpace(os.Getenv("COUPON_CODE")), couponValue: 500,
		origins: map[string]bool{}, client: &http.Client{Timeout: 8 * time.Second},
	}
	if value := os.Getenv("COUPON_VALUE"); value != "" {
		s.couponValue, err = strconv.Atoi(value)
		if err != nil || s.couponValue < 1 || s.couponValue > 1000000 {
			log.Fatal("invalid COUPON_VALUE")
		}
	}
	for _, origin := range strings.Split(os.Getenv("CORS_ORIGINS"), ",") {
		if origin = strings.TrimSpace(origin); origin != "" {
			s.origins[origin] = true
		}
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	handler, err := mountWeb(s, os.Getenv("WEB_DIST_DIR"), os.Getenv("WEB_BASE_PATH"))
	if err != nil {
		log.Fatal(err)
	}
	bind := os.Getenv("BIND_HOST")
	listener := &http.Server{Addr: net.JoinHostPort(bind, port), Handler: handler, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 25 * time.Second, IdleTimeout: 60 * time.Second}
	ctx, stop := signal.NotifyContext(ctx, os.Interrupt, syscall.SIGTERM)
	defer stop()
	go s.runRecurring(ctx)
	shutdown := make(chan error, 1)
	go func() {
		<-ctx.Done()
		deadline, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		shutdown <- listener.Shutdown(deadline)
	}()
	log.Printf("Listening on :%s", port)
	if err := listener.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
	if err := <-shutdown; err != nil {
		log.Printf("Shutdown: %v", err)
	}
}

func openDatabase(ctx context.Context, url string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(url)
	if err != nil {
		return nil, err
	}
	// Unnamed extended queries also work with Supabase transaction pooling.
	config.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeExec
	return pgxpool.NewWithConfig(ctx, config)
}
