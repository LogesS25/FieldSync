-- name: CreateAssignmentChange :one
INSERT INTO assignment_change_requests (practicum_id, agency_id, faculty_supervisor_id, agency_supervisor_id, reason)
SELECT p.id, sqlc.arg('agency_id'), sqlc.arg('faculty_supervisor_id'), sqlc.arg('agency_supervisor_id'), sqlc.arg('reason')
FROM practicums p
WHERE p.student_id = sqlc.arg('student_id') AND p.status = 'active'
  AND NOT (
      EXISTS (SELECT 1 FROM placements pl WHERE pl.practicum_id = p.id AND pl.ended_at IS NULL
              AND pl.agency_id = sqlc.arg('agency_id'))
      AND EXISTS (SELECT 1 FROM supervisor_assignments sa WHERE sa.practicum_id = p.id AND sa.ended_at IS NULL
                  AND sa.supervisor_id = sqlc.arg('faculty_supervisor_id'))
      AND EXISTS (SELECT 1 FROM supervisor_assignments sa WHERE sa.practicum_id = p.id AND sa.ended_at IS NULL
                  AND sa.supervisor_id = sqlc.arg('agency_supervisor_id'))
  )
RETURNING *;

-- name: ListStudentAssignmentChanges :many
SELECT c.* FROM assignment_change_requests c
JOIN practicums p ON p.id = c.practicum_id
WHERE p.student_id = $1
ORDER BY c.created_at DESC;

-- name: ListPendingAssignmentChanges :many
SELECT c.* FROM assignment_change_requests c
JOIN practicums p ON p.id = c.practicum_id
JOIN users admin ON admin.id = $1 AND admin.role = 'administrator'
WHERE c.status = 'pending'
  AND (admin.institution_id IS NULL OR admin.institution_id = p.institution_id)
ORDER BY c.created_at, c.id;

-- name: RespondToAssignmentChange :one
WITH locked AS (
    SELECT c.*, p.start_date AS practicum_start_date
    FROM assignment_change_requests c
    JOIN practicums p ON p.id = c.practicum_id
    JOIN users admin ON admin.id = sqlc.arg('admin_id') AND admin.role = 'administrator'
    WHERE c.id = sqlc.arg('id') AND c.status = 'pending' AND p.status = 'active'
      AND (admin.institution_id IS NULL OR admin.institution_id = p.institution_id)
    FOR UPDATE OF c, p
), current_team AS (
    SELECT locked.*, placement.id AS placement_id, placement.agency_id AS old_agency_id,
           faculty.id AS faculty_assignment_id, faculty.supervisor_id AS old_faculty_id,
           agency.id AS agency_assignment_id, agency.supervisor_id AS old_agency_supervisor_id
    FROM locked
    LEFT JOIN LATERAL (
        SELECT id, agency_id FROM placements
        WHERE practicum_id = locked.practicum_id AND ended_at IS NULL
        ORDER BY start_date DESC, created_at DESC, id
        LIMIT 1
    ) placement ON true
    LEFT JOIN LATERAL (
        SELECT sa.id, sa.supervisor_id FROM supervisor_assignments sa JOIN users u ON u.id = sa.supervisor_id
        WHERE sa.practicum_id = locked.practicum_id AND sa.ended_at IS NULL AND u.role = 'faculty_supervisor'
        ORDER BY sa.created_at DESC, sa.id
        LIMIT 1
    ) faculty ON true
    LEFT JOIN LATERAL (
        SELECT sa.id, sa.supervisor_id FROM supervisor_assignments sa JOIN users u ON u.id = sa.supervisor_id
        WHERE sa.practicum_id = locked.practicum_id AND sa.ended_at IS NULL AND u.role = 'agency_supervisor'
        ORDER BY sa.created_at DESC, sa.id
        LIMIT 1
    ) agency ON true
), eligible AS (
    SELECT current_team.* FROM current_team
    WHERE sqlc.arg('decision')::review_decision = 'rejected'
       OR (sqlc.arg('decision')::review_decision = 'approved'
           AND placement_id IS NOT NULL AND faculty_assignment_id IS NOT NULL AND agency_assignment_id IS NOT NULL)
), previous_placement AS (
    UPDATE placements p SET ended_at = clock_timestamp(), updated_at = now()
    FROM eligible e
    WHERE p.id = e.placement_id AND e.old_agency_id <> e.agency_id AND sqlc.arg('decision')::review_decision = 'approved'
    RETURNING p.id
), new_placement AS (
    INSERT INTO placements (practicum_id, agency_id, start_date)
    SELECT e.practicum_id, e.agency_id, GREATEST(current_date, e.practicum_start_date)
    FROM eligible e JOIN previous_placement old ON old.id = e.placement_id
), previous_assignments AS (
    UPDATE supervisor_assignments sa SET ended_at = clock_timestamp()
    FROM eligible e
    WHERE sqlc.arg('decision')::review_decision = 'approved'
      AND ((sa.id = e.faculty_assignment_id AND e.old_faculty_id <> e.faculty_supervisor_id)
        OR (sa.id = e.agency_assignment_id AND e.old_agency_supervisor_id <> e.agency_supervisor_id))
    RETURNING sa.id
), new_assignments AS (
    INSERT INTO supervisor_assignments (practicum_id, supervisor_id)
    SELECT e.practicum_id,
           CASE WHEN old.id = e.faculty_assignment_id THEN e.faculty_supervisor_id ELSE e.agency_supervisor_id END
    FROM eligible e JOIN previous_assignments old ON old.id IN (e.faculty_assignment_id, e.agency_assignment_id)
)
UPDATE assignment_change_requests c
SET status = sqlc.arg('decision'), reviewed_by = sqlc.arg('admin_id'), reviewed_at = clock_timestamp(),
    previous_agency_id = e.old_agency_id,
    previous_faculty_supervisor_id = e.old_faculty_id,
    previous_agency_supervisor_id = e.old_agency_supervisor_id
FROM eligible e
WHERE c.id = e.id
RETURNING c.*;

-- name: GetAssignmentChangeForAdmin :one
SELECT c.* FROM assignment_change_requests c
JOIN practicums p ON p.id = c.practicum_id
JOIN users admin ON admin.id = sqlc.arg('admin_id') AND admin.role = 'administrator'
WHERE c.id = sqlc.arg('id') AND (admin.institution_id IS NULL OR admin.institution_id = p.institution_id);
