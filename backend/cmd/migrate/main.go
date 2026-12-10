// Command migrate applies FieldSync's versioned PostgreSQL migrations.
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/joho/godotenv"

	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/migrations"
)

func main() {
	_ = godotenv.Load()
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	pool, err := db.NewPool(ctx, databaseURL)
	if err != nil {
		log.Fatal(err)
	}
	defer pool.Close()

	applied, err := migrations.Apply(ctx, pool)
	if err != nil {
		log.Fatal(err)
	}
	if len(applied) == 0 {
		log.Print("database migrations are current")
	}
	for _, name := range applied {
		log.Printf("applied %s", name)
	}
}
