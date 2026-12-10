-- name: CreateCompetency :one
INSERT INTO competencies (institution_id, name, description)
SELECT i.id, sqlc.arg('name'), sqlc.arg('description')
FROM institutions i
JOIN users admin ON admin.id = sqlc.arg('admin_id') AND admin.role = 'administrator'
WHERE i.id = sqlc.arg('institution_id') AND (admin.institution_id IS NULL OR admin.institution_id = i.id)
RETURNING *;

-- name: ListCompetenciesForAdmin :many
SELECT c.* FROM competencies c
JOIN users admin ON admin.id = sqlc.arg('admin_id') AND admin.role = 'administrator'
WHERE c.institution_id = sqlc.arg('institution_id')
  AND (admin.institution_id IS NULL OR admin.institution_id = c.institution_id)
ORDER BY lower(c.name), c.id;

-- name: UpdateCompetency :one
UPDATE competencies c
SET name = COALESCE(sqlc.narg('name')::text, c.name),
    description = COALESCE(sqlc.narg('description')::text, c.description),
    active = COALESCE(sqlc.narg('active')::boolean, c.active)
FROM users admin
WHERE c.id = sqlc.arg('id') AND c.institution_id = sqlc.arg('institution_id')
  AND admin.id = sqlc.arg('admin_id') AND admin.role = 'administrator'
  AND (admin.institution_id IS NULL OR admin.institution_id = c.institution_id)
RETURNING c.*;

-- name: ListActiveCompetenciesForStudent :many
SELECT c.* FROM competencies c
JOIN users u ON u.id = $1 AND u.institution_id = c.institution_id
WHERE c.active
ORDER BY lower(c.name), c.id;

-- name: CreateCompetencyDemonstration :one
INSERT INTO competency_demonstrations (practicum_id, competency_id, competency_name, demonstrated_on, evidence)
SELECT p.id, c.id, c.name, sqlc.arg('demonstrated_on'), sqlc.arg('evidence')
FROM practicums p
JOIN competencies c ON c.id = sqlc.arg('competency_id') AND c.institution_id = p.institution_id AND c.active
WHERE p.student_id = sqlc.arg('student_id') AND p.status = 'active'
RETURNING *;

-- name: ListCompetencyDemonstrationsForStudent :many
SELECT d.* FROM competency_demonstrations d
JOIN practicums p ON p.id = d.practicum_id
WHERE p.student_id = $1
ORDER BY d.demonstrated_on DESC, d.created_at DESC, d.id;

-- name: ListPendingCompetencyDemonstrations :many
SELECT d.* FROM competency_demonstrations d
JOIN supervisor_assignments sa ON sa.practicum_id = d.practicum_id AND sa.ended_at IS NULL
JOIN users u ON u.id = sa.supervisor_id
WHERE sa.supervisor_id = $1
  AND (
    (u.role = 'agency_supervisor' AND d.agency_status = 'pending')
    OR (u.role = 'faculty_supervisor' AND d.agency_status = 'approved' AND d.faculty_status = 'pending')
  )
ORDER BY d.demonstrated_on DESC, d.created_at DESC, d.id;

-- name: GetCompetencyDemonstration :one
SELECT * FROM competency_demonstrations WHERE id = $1;

-- name: GetOwnedCompetencyDemonstrationID :one
SELECT d.id FROM competency_demonstrations d JOIN practicums p ON p.id = d.practicum_id
WHERE d.id = sqlc.arg('id') AND p.student_id = sqlc.arg('student_id');

-- name: ReviewCompetencyDemonstration :one
UPDATE competency_demonstrations d
SET agency_status = CASE WHEN u.role = 'agency_supervisor' THEN sqlc.arg('decision')::review_decision ELSE d.agency_status END,
    agency_reviewed_by = CASE WHEN u.role = 'agency_supervisor' THEN u.id ELSE d.agency_reviewed_by END,
    agency_reviewed_at = CASE WHEN u.role = 'agency_supervisor' THEN clock_timestamp() ELSE d.agency_reviewed_at END,
    faculty_status = CASE WHEN u.role = 'faculty_supervisor' THEN sqlc.arg('decision')::review_decision ELSE d.faculty_status END,
    faculty_reviewed_by = CASE WHEN u.role = 'faculty_supervisor' THEN u.id ELSE d.faculty_reviewed_by END,
    faculty_reviewed_at = CASE WHEN u.role = 'faculty_supervisor' THEN clock_timestamp() ELSE d.faculty_reviewed_at END,
    rejection_comment = sqlc.narg('rejection_comment')
FROM supervisor_assignments sa
JOIN users u ON u.id = sa.supervisor_id
WHERE d.id = sqlc.arg('id') AND d.revision = sqlc.arg('revision')
  AND sa.practicum_id = d.practicum_id AND sa.supervisor_id = sqlc.arg('supervisor_id') AND sa.ended_at IS NULL
  AND (
    (u.role = 'agency_supervisor' AND d.agency_status = 'pending')
    OR (u.role = 'faculty_supervisor' AND d.agency_status = 'approved' AND d.faculty_status = 'pending')
  )
RETURNING d.*;

-- name: ResubmitCompetencyDemonstration :one
WITH rejected AS (
    SELECT d.* FROM competency_demonstrations d
    JOIN practicums p ON p.id = d.practicum_id
    WHERE d.id = sqlc.arg('id') AND d.revision = sqlc.arg('revision')
      AND p.student_id = sqlc.arg('student_id')
      AND (d.agency_status = 'rejected' OR d.faculty_status = 'rejected')
    FOR UPDATE OF d
), archived AS (
    INSERT INTO competency_rejections (demonstration_id, revision, demonstrated_on, evidence, reviewer_id, reviewed_at, comment)
    SELECT id, revision, demonstrated_on, evidence,
           CASE WHEN faculty_status = 'rejected' THEN faculty_reviewed_by ELSE agency_reviewed_by END,
           CASE WHEN faculty_status = 'rejected' THEN faculty_reviewed_at ELSE agency_reviewed_at END,
           rejection_comment
    FROM rejected
    RETURNING demonstration_id
)
UPDATE competency_demonstrations d
SET demonstrated_on = sqlc.arg('demonstrated_on'), evidence = sqlc.arg('evidence'),
    agency_status = 'pending', faculty_status = 'pending', rejection_comment = NULL,
    agency_reviewed_by = NULL, faculty_reviewed_by = NULL,
    agency_reviewed_at = NULL, faculty_reviewed_at = NULL, revision = d.revision + 1
FROM archived
WHERE d.id = archived.demonstration_id
RETURNING d.*;

-- name: ListCompetencyRejectionsForOwner :many
SELECT r.* FROM competency_rejections r
JOIN competency_demonstrations d ON d.id = r.demonstration_id
JOIN practicums p ON p.id = d.practicum_id
WHERE r.demonstration_id = sqlc.arg('id') AND p.student_id = sqlc.arg('student_id')
ORDER BY r.revision DESC;
