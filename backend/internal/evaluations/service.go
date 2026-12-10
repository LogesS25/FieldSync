// Package evaluations records independent agency and faculty assessments.
package evaluations

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

var ErrMarkUnavailable = errors.New("the mark could not be recorded. Check stage availability, the scoring scale, and supporting evidence, then refresh")

type Service struct{ queries *sqlcgen.Queries }

func NewService(queries *sqlcgen.Queries) *Service { return &Service{queries: queries} }

func (s *Service) SavePolicy(ctx context.Context, p sqlcgen.SaveEvaluationPolicyParams) (sqlcgen.UniversityEvaluationPolicy, error) {
	return s.queries.SaveEvaluationPolicy(ctx, p)
}

func (s *Service) Policy(ctx context.Context, p sqlcgen.GetEvaluationPolicyParams) (sqlcgen.UniversityEvaluationPolicy, error) {
	return s.queries.GetEvaluationPolicy(ctx, p)
}

func (s *Service) Stage(ctx context.Context, p sqlcgen.GetEvaluationStageParams) (sqlcgen.GetEvaluationStageRow, error) {
	return s.queries.GetEvaluationStage(ctx, p)
}

func (s *Service) MyStage(ctx context.Context, student pgtype.UUID, stage sqlcgen.EvaluationStage) (sqlcgen.GetEvaluationStageRow, error) {
	practicum, err := s.queries.GetActivePracticumIDForStudent(ctx, student)
	if err != nil {
		return sqlcgen.GetEvaluationStageRow{}, err
	}
	return s.Stage(ctx, sqlcgen.GetEvaluationStageParams{ActorID: student, PracticumID: practicum, Stage: stage})
}

func (s *Service) RecordMark(ctx context.Context, mark sqlcgen.RecordEvaluationMarkParams) error {
	if err := s.queries.EnsureEvaluationStage(ctx, sqlcgen.EnsureEvaluationStageParams{
		Stage: mark.Stage, SupervisorID: mark.SupervisorID, PracticumID: mark.PracticumID,
		CompetencyID: mark.CompetencyID, Score: mark.Score, EvidenceTypes: mark.EvidenceTypes,
	}); err != nil {
		return err
	}

	_, err := s.queries.RecordEvaluationMark(ctx, mark)
	if !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	// Distinguish an inaccessible practicum from a visible stage or mark conflict.
	if _, err := s.Stage(ctx, sqlcgen.GetEvaluationStageParams{
		ActorID: mark.SupervisorID, PracticumID: mark.PracticumID, Stage: mark.Stage,
	}); err != nil {
		return err
	}
	return ErrMarkUnavailable
}
