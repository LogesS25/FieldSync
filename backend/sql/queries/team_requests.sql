-- name: CreateTeamRequest :one
INSERT INTO practicum_team_requests
    (student_id, institution_id, agency_id, faculty_supervisor_id, agency_supervisor_id, fieldwork_component_id, fieldwork_description, start_date)
SELECT sqlc.arg('student_id'), sqlc.arg('institution_id'), sqlc.arg('agency_id'),
       sqlc.arg('faculty_supervisor_id'), sqlc.arg('agency_supervisor_id'),
       sqlc.arg('fieldwork_component_id'), sqlc.arg('fieldwork_description'), sqlc.arg('start_date')
WHERE NOT EXISTS (
    SELECT 1 FROM practicums p WHERE p.student_id = sqlc.arg('student_id') AND p.status = 'active'
)
RETURNING *;

-- name: GetTeamRequestByID :one
SELECT * FROM practicum_team_requests WHERE id = $1;

-- name: ListTeamRequestsForStudent :many
SELECT * FROM practicum_team_requests WHERE student_id = $1 ORDER BY created_at DESC;

-- name: ListTeamRequestsForSupervisor :many
SELECT tr.* FROM practicum_team_requests tr
WHERE ((tr.faculty_supervisor_id = $1 AND tr.faculty_decision = 'pending')
       OR (tr.agency_supervisor_id = $1 AND tr.agency_decision = 'pending'))
  AND NOT EXISTS (
      SELECT 1 FROM practicums p WHERE p.student_id = tr.student_id AND p.status = 'active'
  )
ORDER BY tr.created_at DESC;

-- name: RespondToTeamRequest :one
-- Lock the request before evaluating either decision. All writes, including
-- the second acceptance, are rolled back if formation fails.
WITH locked AS (
    SELECT tr.*
    FROM practicum_team_requests tr
    WHERE tr.id = sqlc.arg('id')
      AND tr.formed_practicum_id IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM practicums p WHERE p.student_id = tr.student_id AND p.status = 'active'
      )
      AND (
          (sqlc.arg('is_faculty')::boolean AND tr.faculty_supervisor_id = sqlc.arg('supervisor_id') AND tr.faculty_decision = 'pending')
          OR
          (NOT sqlc.arg('is_faculty')::boolean AND tr.agency_supervisor_id = sqlc.arg('supervisor_id') AND tr.agency_decision = 'pending')
      )
    FOR UPDATE
), decision AS (
    SELECT locked.*,
           CASE WHEN sqlc.arg('is_faculty')::boolean THEN sqlc.arg('decision')::team_request_decision
                ELSE locked.faculty_decision END AS next_faculty,
           CASE WHEN NOT sqlc.arg('is_faculty')::boolean THEN sqlc.arg('decision')::team_request_decision
                ELSE locked.agency_decision END AS next_agency
    FROM locked
), formed AS (
    INSERT INTO practicums (student_id, institution_id, start_date)
    SELECT decision.student_id, decision.institution_id, decision.start_date
    FROM decision
    WHERE decision.next_faculty = 'accepted' AND decision.next_agency = 'accepted'
    RETURNING id
), placed AS (
    INSERT INTO placements (practicum_id, agency_id, start_date)
    SELECT formed.id, decision.agency_id, decision.start_date
    FROM formed CROSS JOIN decision
), assigned AS (
    INSERT INTO supervisor_assignments (practicum_id, supervisor_id)
    SELECT formed.id, supervisors.supervisor_id
    FROM formed CROSS JOIN decision
    CROSS JOIN LATERAL (VALUES (decision.faculty_supervisor_id), (decision.agency_supervisor_id)) AS supervisors(supervisor_id)
)
UPDATE practicum_team_requests tr
SET faculty_decision = decision.next_faculty,
    agency_decision = decision.next_agency,
    formed_practicum_id = (SELECT formed.id FROM formed),
    updated_at = now()
FROM decision
WHERE tr.id = decision.id
RETURNING tr.*;
