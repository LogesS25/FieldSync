// Package readiness measures practicum progress against university requirements.
package readiness

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/fieldsync/backend/internal/db/sqlcgen"
)

type Service struct{ queries *sqlcgen.Queries }

func NewService(queries *sqlcgen.Queries) *Service { return &Service{queries: queries} }

type measurement struct {
	Value   any    `json:"value"`
	Minimum any    `json:"minimum"`
	Pending int64  `json:"pending"`
	Status  string `json:"status"`
}

type progress struct {
	Attendance   measurement `json:"attendance"`
	DailyReports measurement `json:"dailyReports"`
	Competencies measurement `json:"competencies"`
	Scheduled    int64       `json:"scheduled"`
	Attended     int64       `json:"attended"`
}

func status(configured, measured, met bool, pending int64) string {
	switch {
	case !configured:
		return "unconfigured"
	case !measured:
		return "missing_information"
	case met:
		return "met"
	case pending > 0:
		return "pending_approvals"
	default:
		return "not_met"
	}
}

func count(value, pending int64, minimum pgtype.Int4) measurement {
	return measurement{value, minimum, pending, status(minimum.Valid, true, value >= int64(minimum.Int32), pending)}
}

func (s *Service) myProgress(ctx context.Context, student pgtype.UUID) (progress, error) {
	row, err := s.queries.GetMyReadiness(ctx, student)
	if err != nil {
		return progress{}, err
	}
	return progress{
		Attendance: measurement{row.AttendancePercent, row.MinimumAttendancePercent, row.AttendancePending,
			status(row.MinimumAttendancePercent.Valid, row.AttendancePercent.Valid, row.AttendanceMet, row.AttendancePending)},
		DailyReports: count(row.ApprovedReports, row.ReportsPending, row.MinimumDailyReports),
		Competencies: count(row.ApprovedCompetencies, row.CompetenciesPending, row.MinimumCompetencies),
		Scheduled:    row.Scheduled, Attended: row.Attended,
	}, nil
}
