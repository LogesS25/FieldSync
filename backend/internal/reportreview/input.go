// Package reportreview defines the review input shared by both report workflows.
package reportreview

import (
	"errors"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

var (
	ErrChanged            = errors.New("the report has changed; refresh and try again")
	ErrCorrectionRequired = errors.New("describe the correction needed before rejecting the report")
)

type Input struct {
	Decision string `json:"decision" binding:"required,oneof=approved rejected"`
	Revision int32  `json:"revision" binding:"omitempty,min=1"`
	Comment  string `json:"comment" binding:"max=2000"`
}

// Initial submissions can still be reviewed by clients that omit the revision.
func InitialIfOmitted(revision int32) int32 {
	if revision == 0 {
		return 1
	}
	return revision
}

func (in Input) Values() (sqlcgen.ReviewDecision, pgtype.Text, error) {
	if in.Decision == "approved" {
		return sqlcgen.ReviewDecisionApproved, pgtype.Text{}, nil
	}
	comment := strings.TrimSpace(in.Comment)
	if comment == "" {
		return "", pgtype.Text{}, ErrCorrectionRequired
	}
	return sqlcgen.ReviewDecisionRejected, pgtype.Text{String: comment, Valid: true}, nil
}
