// Package migrations applies the repository's PostgreSQL schema revisions.
package migrations

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed *.up.sql
var scripts embed.FS

// Apply records each migration only after every pending schema change succeeds.
// The lock serializes concurrent deploy jobs before they inspect the ledger.
func Apply(ctx context.Context, pool *pgxpool.Pool) ([]string, error) {
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(context.Background())

	if _, err = tx.Exec(ctx, "SELECT pg_advisory_xact_lock(444195, 1)"); err != nil {
		return nil, fmt.Errorf("lock migration runner: %w", err)
	}

	var tracked, initialized bool
	err = tx.QueryRow(ctx, "SELECT to_regclass('schema_migrations') IS NOT NULL, to_regclass('users') IS NOT NULL").Scan(&tracked, &initialized)
	if err != nil {
		return nil, fmt.Errorf("inspect schema: %w", err)
	}
	if !tracked && initialized {
		return nil, errors.New("existing FieldSync schema has no migration ledger; reconcile its deployed schema before adopting the runner")
	}
	if _, err = tx.Exec(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (
  name text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
 )`); err != nil {
		return nil, fmt.Errorf("create migration ledger: %w", err)
	}

	rows, err := tx.Query(ctx, "SELECT name, checksum FROM schema_migrations ORDER BY name")
	if err != nil {
		return nil, err
	}
	history, err := pgx.CollectRows(rows, pgx.RowToStructByPos[revision])
	if err != nil {
		return nil, err
	}

	names, err := fs.Glob(scripts, "*.up.sql")
	if err != nil {
		return nil, err
	}
	if len(history) > len(names) {
		return nil, errors.New("database schema is newer than this migration bundle")
	}
	applied := make([]string, 0, len(names)-len(history))
	for index, name := range names {
		script, err := scripts.ReadFile(name)
		if err != nil {
			return nil, err
		}
		digest := sha256.Sum256(script)
		checksum := hex.EncodeToString(digest[:])
		if index < len(history) {
			if history[index] != (revision{name, checksum}) {
				return nil, fmt.Errorf("migration history differs from bundle at %s", name)
			}
			continue
		}
		if _, err = tx.Exec(ctx, string(script)); err != nil {
			return nil, fmt.Errorf("apply %s: %w", name, err)
		}
		if _, err = tx.Exec(ctx, "INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", name, checksum); err != nil {
			return nil, fmt.Errorf("record %s: %w", name, err)
		}
		applied = append(applied, name)
	}

	if err = tx.Commit(ctx); err != nil {
		return nil, err
	}
	return applied, nil
}

type revision struct{ Name, Checksum string }
