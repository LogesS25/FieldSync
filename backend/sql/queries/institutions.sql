-- name: CreateInstitution :one
INSERT INTO institutions (name) VALUES ($1) RETURNING *;

-- name: ListInstitutions :many
SELECT * FROM institutions ORDER BY name;

-- name: GetInstitutionByID :one
SELECT * FROM institutions WHERE id = $1;

-- name: SetConsolidatedReportDeadline :one
UPDATE institutions
SET consolidated_report_deadline = sqlc.narg('deadline'), updated_at = now()
WHERE id = sqlc.arg('id')
RETURNING consolidated_report_deadline;
