-- name: CreateDailyReport :one
INSERT INTO daily_reports (student_id, practicum_id, report_date, file_path, original_filename)
VALUES ($1, $2, $3, $4, $5)
RETURNING *;

-- name: ListDailyReportsForStudent :many
SELECT * FROM daily_reports
WHERE student_id = $1
ORDER BY report_date DESC;

-- name: GetDailyReportByID :one
SELECT * FROM daily_reports WHERE id = $1;

-- name: SetDailyReportAgencyDecision :one
UPDATE daily_reports
SET agency_status = $2, agency_reviewed_by = $3, agency_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND agency_status = 'pending'
  AND revision = sqlc.arg('revision')
RETURNING *;

-- name: SetDailyReportFacultyDecision :one
UPDATE daily_reports
SET faculty_status = $2, faculty_reviewed_by = $3, faculty_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND faculty_status = 'pending'
  AND revision = sqlc.arg('revision') AND agency_status = 'approved'
RETURNING *;

-- name: ListPendingDailyReportsForSupervisor :many
-- Daily reports awaiting this supervisor's review, across all their
-- assigned students — one query joining supervisor_assignments ->
-- practicums -> daily_reports rather than a fetch-then-filter per student.
SELECT dr.*
FROM daily_reports dr
JOIN practicums p ON p.id = dr.practicum_id
JOIN supervisor_assignments sa ON sa.practicum_id = p.id AND sa.ended_at IS NULL
JOIN users u ON u.id = sa.supervisor_id
WHERE sa.supervisor_id = $1
  AND (
    (u.role = 'agency_supervisor' AND dr.agency_status = 'pending')
    OR (u.role = 'faculty_supervisor' AND dr.agency_status = 'approved' AND dr.faculty_status = 'pending')
  )
ORDER BY dr.report_date DESC;

-- name: ResubmitDailyReport :one
WITH rejected AS (
    SELECT current_report.*
    FROM daily_reports current_report
    WHERE current_report.id = sqlc.arg('id')
      AND current_report.student_id = sqlc.arg('student_id')
      AND current_report.revision = sqlc.arg('revision')
      AND (current_report.agency_status = 'rejected' OR current_report.faculty_status = 'rejected')
    FOR UPDATE
), archived AS (
    INSERT INTO daily_report_rejections (
        report_id, revision, file_path, original_filename, reviewer_id, reviewed_at, comment
    )
    SELECT rejected.id, rejected.revision, rejected.file_path, rejected.original_filename,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_by
                ELSE rejected.agency_reviewed_by END,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_at
                ELSE rejected.agency_reviewed_at END,
           rejected.rejection_comment
    FROM rejected
    RETURNING report_id
)
UPDATE daily_reports AS report
SET file_path = sqlc.arg('file_path'), original_filename = sqlc.arg('original_filename'),
    agency_status = 'pending', agency_reviewed_by = NULL, agency_reviewed_at = NULL,
    faculty_status = 'pending', faculty_reviewed_by = NULL, faculty_reviewed_at = NULL,
    rejection_comment = NULL, revision = report.revision + 1, updated_at = now()
FROM archived
WHERE report.id = archived.report_id
RETURNING report.*;
