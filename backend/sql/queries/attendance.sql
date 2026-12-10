-- name: CreateAttendanceRecord :one
INSERT INTO attendance_records (student_id, practicum_id, attendance_date, session, hours_logged, signed_in_at, signed_out_at)
VALUES ($1, $2, $3, $4, $5, sqlc.narg('signed_in_at'), sqlc.narg('signed_out_at'))
RETURNING *;

-- name: ListAttendanceForStudent :many
SELECT * FROM attendance_records
WHERE student_id = $1
ORDER BY attendance_date DESC, session;

-- name: GetAttendanceRecordByID :one
SELECT * FROM attendance_records WHERE id = $1;

-- name: SetAttendanceAgencyDecision :one
UPDATE attendance_records
SET agency_status = $2, agency_reviewed_by = $3, agency_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND agency_status = 'pending' AND revision = sqlc.arg('revision')
RETURNING *;

-- name: SetAttendanceFacultyDecision :one
UPDATE attendance_records
SET faculty_status = $2, faculty_reviewed_by = $3, faculty_reviewed_at = now(), updated_at = now(),
    rejection_comment = sqlc.narg('rejection_comment')
WHERE id = $1 AND agency_status = 'approved' AND faculty_status = 'pending'
  AND revision = sqlc.arg('revision')
RETURNING *;

-- name: ResubmitAttendance :one
WITH rejected AS (
    SELECT current_record.*
    FROM attendance_records AS current_record
    WHERE current_record.id = sqlc.arg('id')
      AND current_record.student_id = sqlc.arg('student_id')
      AND current_record.revision = sqlc.arg('revision')
      AND (current_record.agency_status = 'rejected' OR current_record.faculty_status = 'rejected')
    FOR UPDATE
), archived AS (
    INSERT INTO attendance_rejections (
        attendance_id, revision, attendance_date, session, hours_logged, signed_in_at, signed_out_at, reviewer_id, reviewed_at, comment
    )
    SELECT rejected.id, rejected.revision, rejected.attendance_date, rejected.session, rejected.hours_logged,
           rejected.signed_in_at, rejected.signed_out_at,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_by
                ELSE rejected.agency_reviewed_by END,
           CASE WHEN rejected.faculty_status = 'rejected' THEN rejected.faculty_reviewed_at
                ELSE rejected.agency_reviewed_at END,
           rejected.rejection_comment
    FROM rejected
    RETURNING attendance_id
)
UPDATE attendance_records ar
SET attendance_date = sqlc.arg('attendance_date'), session = sqlc.arg('session'),
    hours_logged = sqlc.narg('hours_logged'),
    signed_in_at = COALESCE(sqlc.narg('signed_in_at')::timestamptz, ar.signed_in_at),
    signed_out_at = COALESCE(sqlc.narg('signed_out_at')::timestamptz, ar.signed_out_at),
    agency_status = 'pending', faculty_status = 'pending',
    agency_reviewed_by = NULL, faculty_reviewed_by = NULL,
    agency_reviewed_at = NULL, faculty_reviewed_at = NULL,
    rejection_comment = NULL, revision = ar.revision + 1, updated_at = now()
FROM archived
WHERE ar.id = archived.attendance_id
RETURNING ar.*;

-- name: ListPendingAttendanceForSupervisor :many
-- Attendance awaiting this supervisor's review, across all their assigned
-- students — one query joining supervisor_assignments -> practicums ->
-- attendance_records rather than a fetch-then-filter per student.
SELECT ar.*
FROM attendance_records ar
JOIN practicums p ON p.id = ar.practicum_id
JOIN supervisor_assignments sa ON sa.practicum_id = p.id AND sa.ended_at IS NULL
JOIN users u ON u.id = sa.supervisor_id
WHERE sa.supervisor_id = $1
  AND (
    (u.role = 'agency_supervisor' AND ar.agency_status = 'pending')
    OR (u.role = 'faculty_supervisor' AND ar.agency_status = 'approved' AND ar.faculty_status = 'pending')
  )
ORDER BY ar.attendance_date DESC, ar.session;
