-- name: GetReadinessPolicy :one
SELECT policy.*
FROM university_readiness_policies policy
JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE policy.institution_id = sqlc.arg('institution_id')
  AND (u.institution_id IS NULL OR u.institution_id = policy.institution_id);

-- name: SaveReadinessPolicy :one
INSERT INTO university_readiness_policies
    (institution_id, minimum_attendance_percent, minimum_daily_reports, minimum_competencies)
SELECT i.id, sqlc.narg('minimum_attendance_percent')::numeric, sqlc.narg('minimum_daily_reports')::integer,
       sqlc.narg('minimum_competencies')::integer
FROM institutions i
JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE i.id = sqlc.arg('institution_id') AND (u.institution_id IS NULL OR u.institution_id = i.id)
ON CONFLICT (institution_id) DO UPDATE
SET minimum_attendance_percent = EXCLUDED.minimum_attendance_percent,
    minimum_daily_reports = EXCLUDED.minimum_daily_reports,
    minimum_competencies = EXCLUDED.minimum_competencies
RETURNING *;

-- name: SetScheduledSession :one
INSERT INTO practicum_scheduled_sessions (practicum_id, attendance_date, session)
SELECT p.id, sqlc.arg('attendance_date'), sqlc.arg('session')
FROM practicums p
JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE p.id = sqlc.arg('practicum_id') AND (u.institution_id IS NULL OR u.institution_id = p.institution_id)
ON CONFLICT (practicum_id, attendance_date, session) DO UPDATE SET session = EXCLUDED.session
RETURNING practicum_id;

-- name: RemoveScheduledSession :one
DELETE FROM practicum_scheduled_sessions s USING practicums p, users u
WHERE p.id = s.practicum_id AND u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
  AND (u.institution_id IS NULL OR u.institution_id = p.institution_id)
  AND s.practicum_id = sqlc.arg('practicum_id')
  AND s.attendance_date = sqlc.arg('attendance_date') AND s.session = sqlc.arg('session')
RETURNING s.practicum_id;

-- name: GetScheduledSessions :one
SELECT COALESCE((
    SELECT json_agg(json_build_object('date', s.attendance_date, 'session', s.session)
                    ORDER BY s.attendance_date, s.session)
    FROM practicum_scheduled_sessions s WHERE s.practicum_id = p.id
), '[]'::json)::json AS sessions
FROM practicums p JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE p.id = sqlc.arg('practicum_id') AND (u.institution_id IS NULL OR u.institution_id = p.institution_id);

-- name: GetMyReadiness :one
SELECT p.id AS practicum_id, policy.minimum_attendance_percent, policy.minimum_daily_reports,
       policy.minimum_competencies, attendance.scheduled, attendance.attended,
       attendance.pending AS attendance_pending,
       (100 * attendance.attended::numeric / NULLIF(attendance.scheduled, 0))::numeric AS attendance_percent,
       COALESCE(attendance.attended::numeric * 100 >= policy.minimum_attendance_percent * attendance.scheduled, false)::boolean AS attendance_met,
       reports.approved AS approved_reports, reports.pending AS reports_pending,
       competencies.approved AS approved_competencies, competencies.pending AS competencies_pending
FROM practicums p
LEFT JOIN university_readiness_policies policy ON policy.institution_id = p.institution_id
CROSS JOIN LATERAL (
    SELECT count(*) AS scheduled,
           count(*) FILTER (WHERE r.agency_status = 'approved' AND r.faculty_status = 'approved') AS attended,
           count(*) FILTER (WHERE r.agency_status IN ('approved','pending') AND r.faculty_status = 'pending') AS pending
    FROM practicum_scheduled_sessions s
    LEFT JOIN attendance_records r ON r.practicum_id = s.practicum_id
       AND r.attendance_date = s.attendance_date AND r.session = s.session
    WHERE s.practicum_id = p.id
) attendance
CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE r.agency_status = 'approved' AND r.faculty_status = 'approved') AS approved,
           count(*) FILTER (WHERE r.agency_status IN ('approved','pending') AND r.faculty_status = 'pending') AS pending
    FROM daily_reports r WHERE r.practicum_id = p.id
) reports
CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE c.approved) AS approved,
           count(*) FILTER (WHERE c.pending AND NOT c.approved) AS pending
    FROM (
        SELECT bool_or(d.agency_status = 'approved' AND d.faculty_status = 'approved') AS approved,
               bool_or(d.agency_status IN ('approved','pending') AND d.faculty_status = 'pending') AS pending
        FROM competency_demonstrations d WHERE d.practicum_id = p.id
        GROUP BY d.competency_id
    ) c
) competencies
WHERE p.student_id = sqlc.arg('student_id') AND p.status = 'active';
