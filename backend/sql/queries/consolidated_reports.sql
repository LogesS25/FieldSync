-- name: CreateConsolidatedReport :one
INSERT INTO consolidated_reports (student_id, practicum_id, summary)
SELECT p.student_id, p.id, sqlc.arg('summary')
FROM practicums p JOIN institutions i ON i.id = p.institution_id
WHERE p.id = sqlc.arg('practicum_id') AND p.student_id = sqlc.arg('student_id')
  AND p.status = 'active'
  AND (i.consolidated_report_deadline IS NULL OR clock_timestamp() <= i.consolidated_report_deadline)
RETURNING *;

-- name: GetConsolidatedReportForStudent :one
SELECT cr.* FROM consolidated_reports cr
JOIN practicums p ON p.id = cr.practicum_id
WHERE cr.student_id = $1
  AND (p.status = 'active' OR NOT EXISTS (
      SELECT 1 FROM practicums active WHERE active.student_id = cr.student_id AND active.status = 'active'
  ))
ORDER BY p.start_date DESC, cr.submitted_at DESC
LIMIT 1;

-- name: GetConsolidatedReportByID :one
SELECT * FROM consolidated_reports WHERE id = $1;

-- name: SetConsolidatedReportAgencyDecision :one
UPDATE consolidated_reports
SET agency_status = $2, agency_reviewed_by = $3, agency_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND agency_status = 'pending'
  AND revision = sqlc.arg('revision')
RETURNING *;

-- name: SetConsolidatedReportFacultyDecision :one
UPDATE consolidated_reports
SET faculty_status = $2, faculty_reviewed_by = $3, faculty_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND faculty_status = 'pending'
  AND revision = sqlc.arg('revision') AND agency_status = 'approved'
RETURNING *;

-- name: ListPendingConsolidatedReportsForSupervisor :many
SELECT cr.*
FROM consolidated_reports cr
JOIN practicums p ON p.id = cr.practicum_id
JOIN supervisor_assignments sa ON sa.practicum_id = p.id AND sa.ended_at IS NULL
JOIN users u ON u.id = sa.supervisor_id
WHERE sa.supervisor_id = $1
  AND (
    (u.role = 'agency_supervisor' AND cr.agency_status = 'pending')
    OR (u.role = 'faculty_supervisor' AND cr.agency_status = 'approved' AND cr.faculty_status = 'pending')
  )
ORDER BY cr.submitted_at DESC;

-- name: ResubmitConsolidatedReport :one
WITH rejected AS (
    SELECT current_report.*
    FROM consolidated_reports current_report
    WHERE current_report.id = sqlc.arg('id')
      AND current_report.student_id = sqlc.arg('student_id')
      AND current_report.revision = sqlc.arg('revision')
      AND (current_report.agency_status = 'rejected' OR current_report.faculty_status = 'rejected')
    FOR UPDATE
), archived AS (
    INSERT INTO consolidated_report_rejections (
        report_id, revision, summary, submitted_at, reviewer_id, reviewed_at, comment
    )
    SELECT rejected.id, rejected.revision, rejected.summary, rejected.submitted_at,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_by
                ELSE rejected.agency_reviewed_by END,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_at
                ELSE rejected.agency_reviewed_at END,
           rejected.rejection_comment
    FROM rejected
    RETURNING report_id
)
UPDATE consolidated_reports AS report
SET summary = sqlc.arg('summary'), submitted_at = now(),
    agency_status = 'pending', agency_reviewed_by = NULL, agency_reviewed_at = NULL,
    faculty_status = 'pending', faculty_reviewed_by = NULL, faculty_reviewed_at = NULL,
    rejection_comment = NULL, revision = report.revision + 1, updated_at = now()
FROM archived
WHERE report.id = archived.report_id
RETURNING report.*;

-- name: GetConsolidatedReportDeadlineForStudent :one
SELECT i.consolidated_report_deadline
FROM practicums p JOIN institutions i ON i.id = p.institution_id
WHERE p.student_id = $1 AND p.status = 'active';
