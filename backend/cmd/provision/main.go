// Command provision creates pilot accounts using the configured PostgreSQL database.
package main

import (
	"context"
	"flag"
	"io"
	"log"
	"net/mail"
	"os"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/joho/godotenv"

	"github.com/fieldsync/backend/internal/auth"
	"github.com/fieldsync/backend/internal/db"
	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

func main() {
	email := flag.String("email", "", "account email")
	name := flag.String("name", "", "account display name")
	role := flag.String("role", "", "student, agency_supervisor, faculty_supervisor, or administrator")
	university := flag.String("institution", "", "institution UUID")
	agency := flag.String("agency", "", "agency UUID")
	flag.Parse()

	address, err := mail.ParseAddress(*email)
	if err != nil || address.Address != *email || strings.TrimSpace(*name) == "" {
		log.Fatal("provide a plain email address and a nonempty account name")
	}
	accountRole := sqlcgen.UserRole(*role)
	if !auth.RegisterableRoles[accountRole] && accountRole != sqlcgen.UserRoleAdministrator {
		log.Fatal("invalid account role")
	}
	if (accountRole == sqlcgen.UserRoleAgencySupervisor && (*university != "" || *agency == "")) ||
		(accountRole != sqlcgen.UserRoleAgencySupervisor && *agency != "") ||
		((accountRole == sqlcgen.UserRoleStudent || accountRole == sqlcgen.UserRoleFacultySupervisor) && *university == "") {
		log.Fatal("students and faculty require an institution, agency supervisors require an agency, and administrators can optionally have an institution")
	}
	institutionID, err := optionalUUID(*university)
	if err != nil {
		log.Fatal("invalid institution UUID")
	}
	agencyID, err := optionalUUID(*agency)
	if err != nil {
		log.Fatal("invalid agency UUID")
	}

	raw, err := io.ReadAll(io.LimitReader(os.Stdin, 75))
	password := strings.TrimSuffix(strings.TrimSuffix(string(raw), "\n"), "\r")
	if err != nil || strings.ContainsAny(password, "\r\n") || len(password) < 12 || len(password) > 72 {
		log.Fatal("provide a single password of 12 to 72 bytes on standard input")
	}
	_ = godotenv.Load()
	databaseURL := os.Getenv("DATABASE_URL")
	if databaseURL == "" {
		log.Fatal("DATABASE_URL is required")
	}

	ctx := context.Background()
	pool, err := db.NewPool(ctx, databaseURL)
	if err != nil {
		log.Fatal("could not connect to PostgreSQL")
	}
	defer pool.Close()
	service := auth.NewService(sqlcgen.New(pool), "", 0, 0)
	user, err := service.Provision(ctx, auth.RegisterInput{
		Email: *email, Password: password, FullName: strings.TrimSpace(*name), Role: accountRole,
		InstitutionID: institutionID, AgencyID: agencyID,
	})
	if err != nil {
		log.Fatalf("could not provision account: %v", err)
	}
	log.Printf("created %s account with ID %s", user.Role, db.UUIDToString(user.ID))
}

func optionalUUID(value string) (pgtype.UUID, error) {
	if value == "" {
		return pgtype.UUID{}, nil
	}
	return db.ParseUUID(value)
}
