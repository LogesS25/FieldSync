-- name: SaveEvaluationPolicy :one
INSERT INTO university_evaluation_policies
    (institution_id, interim_after_days, minimum_score, maximum_score, agency_weight, faculty_weight, evidence_types)
SELECT i.id, sqlc.arg('interim_after_days'), sqlc.arg('minimum_score'), sqlc.arg('maximum_score'),
       sqlc.arg('agency_weight'), sqlc.arg('faculty_weight'), sqlc.arg('evidence_types')
FROM institutions i
JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE i.id = sqlc.arg('institution_id') AND (u.institution_id IS NULL OR u.institution_id = i.id)
ON CONFLICT (institution_id) DO UPDATE
SET interim_after_days = EXCLUDED.interim_after_days,
    minimum_score = EXCLUDED.minimum_score, maximum_score = EXCLUDED.maximum_score,
    agency_weight = EXCLUDED.agency_weight, faculty_weight = EXCLUDED.faculty_weight,
    evidence_types = EXCLUDED.evidence_types
RETURNING *;

-- name: GetEvaluationPolicy :one
SELECT policy.* FROM university_evaluation_policies policy
JOIN users u ON u.id = sqlc.arg('admin_id') AND u.role = 'administrator'
WHERE policy.institution_id = sqlc.arg('institution_id')
  AND (u.institution_id IS NULL OR u.institution_id = policy.institution_id);

-- name: GetEvaluationStage :one
WITH scope AS (
    SELECT p.*, actor.role
    FROM practicums p
    JOIN users actor ON actor.id = sqlc.arg('actor_id')
    WHERE p.id = sqlc.arg('practicum_id')
      AND (p.student_id = actor.id OR EXISTS (
          SELECT 1 FROM supervisor_assignments sa
          WHERE sa.practicum_id = p.id AND sa.supervisor_id = actor.id AND sa.ended_at IS NULL
      ))
), configuration AS (
    SELECT p.id AS practicum_id, p.role, p.start_date, p.status,
           saved.id AS evaluation_id,
           COALESCE(saved.interim_after_days, policy.interim_after_days) AS interim_after_days,
           COALESCE(saved.minimum_score, policy.minimum_score) AS minimum_score,
           COALESCE(saved.maximum_score, policy.maximum_score) AS maximum_score,
           COALESCE(saved.agency_weight, policy.agency_weight) AS agency_weight,
           COALESCE(saved.faculty_weight, policy.faculty_weight) AS faculty_weight,
           COALESCE(saved.evidence_types, policy.evidence_types) AS evidence_types,
           COALESCE(saved.competency_ids, catalog.ids) AS competency_ids,
           COALESCE(saved.competency_names, catalog.names) AS competency_names
    FROM scope p
    LEFT JOIN practicum_evaluation_stages saved ON saved.practicum_id = p.id AND saved.stage = sqlc.arg('stage')::evaluation_stage
    LEFT JOIN university_evaluation_policies policy ON policy.institution_id = p.institution_id
    LEFT JOIN LATERAL (
        SELECT array_agg(c.id ORDER BY lower(c.name), c.id) AS ids,
               array_agg(c.name ORDER BY lower(c.name), c.id) AS names
        FROM competencies c WHERE c.institution_id = p.institution_id AND c.active
    ) catalog ON saved.id IS NULL
)
SELECT c.practicum_id, c.role,
       CASE
           WHEN c.minimum_score IS NULL THEN 'missing_policy'
           WHEN COALESCE(cardinality(c.competency_ids), 0) = 0 THEN 'missing_competencies'
           WHEN c.status <> 'active' THEN 'closed'
           WHEN sqlc.arg('stage')::evaluation_stage = 'interim' AND current_date < c.start_date + c.interim_after_days THEN 'scheduled'
           WHEN sqlc.arg('stage')::evaluation_stage = 'final' AND NOT EXISTS (
               SELECT 1 FROM consolidated_reports cr WHERE cr.practicum_id = c.practicum_id
           ) THEN 'awaiting_report'
           ELSE 'open'
       END::text AS availability,
       CASE WHEN sqlc.arg('stage')::evaluation_stage = 'interim' THEN (c.start_date + c.interim_after_days)::date ELSE NULL END::date AS opens_on,
       c.minimum_score, c.maximum_score, c.agency_weight, c.faculty_weight,
       COALESCE(c.evidence_types, ARRAY[]::text[]) AS evidence_types,
       COALESCE(criteria.items, '[]'::json) AS criteria
FROM configuration c
LEFT JOIN LATERAL (
    SELECT json_agg(json_build_object(
        'id', item.id, 'name', c.competency_names[item.position::integer],
        'agency', CASE WHEN am.score IS NOT NULL THEN json_build_object(
            'score', am.score, 'feedback', am.feedback, 'evidenceTypes', am.evidence_types,
            'weightedContribution', am.score * c.agency_weight / 100
        ) END,
        'faculty', CASE WHEN fm.score IS NOT NULL THEN json_build_object(
            'score', fm.score, 'feedback', fm.feedback, 'evidenceTypes', fm.evidence_types,
            'weightedContribution', fm.score * c.faculty_weight / 100
        ) END,
        'combinedScore', (am.score * c.agency_weight + fm.score * c.faculty_weight) / 100
    ) ORDER BY item.position) AS items
    FROM unnest(c.competency_ids::uuid[]) WITH ORDINALITY AS item(id, position)
    LEFT JOIN evaluation_marks am ON am.evaluation_id = c.evaluation_id AND am.competency_id = item.id AND am.supervisor_role = 'agency_supervisor'
    LEFT JOIN evaluation_marks fm ON fm.evaluation_id = c.evaluation_id AND fm.competency_id = item.id AND fm.supervisor_role = 'faculty_supervisor'
) criteria ON true;

-- name: EnsureEvaluationStage :exec
-- An eligible assessment pins the university policy and catalog to the stage.
INSERT INTO practicum_evaluation_stages
    (practicum_id, stage, interim_after_days, minimum_score, maximum_score, agency_weight, faculty_weight,
     evidence_types, competency_ids, competency_names)
SELECT p.id, sqlc.arg('stage')::evaluation_stage, policy.interim_after_days, policy.minimum_score, policy.maximum_score,
       policy.agency_weight, policy.faculty_weight, policy.evidence_types, catalog.ids, catalog.names
FROM practicums p
JOIN university_evaluation_policies policy ON policy.institution_id = p.institution_id
JOIN supervisor_assignments sa ON sa.practicum_id = p.id AND sa.ended_at IS NULL AND sa.supervisor_id = sqlc.arg('supervisor_id')
JOIN users supervisor ON supervisor.id = sa.supervisor_id AND supervisor.role IN ('agency_supervisor', 'faculty_supervisor')
LEFT JOIN LATERAL (
    SELECT array_agg(c.id ORDER BY lower(c.name), c.id) AS ids,
           array_agg(c.name ORDER BY lower(c.name), c.id) AS names
    FROM competencies c WHERE c.institution_id = p.institution_id AND c.active
) catalog ON true
WHERE p.id = sqlc.arg('practicum_id') AND p.status = 'active'
  AND EXISTS (SELECT 1 FROM competencies selected WHERE selected.id = sqlc.arg('competency_id')
              AND selected.institution_id = p.institution_id AND selected.active)
  AND sqlc.arg('score')::numeric BETWEEN policy.minimum_score AND policy.maximum_score
  AND sqlc.arg('evidence_types')::text[] <@ policy.evidence_types
  AND (
      (sqlc.arg('stage')::evaluation_stage = 'interim' AND current_date >= p.start_date + policy.interim_after_days)
      OR (sqlc.arg('stage')::evaluation_stage = 'final' AND cardinality(sqlc.arg('evidence_types')::text[]) > 0
          AND EXISTS (SELECT 1 FROM consolidated_reports cr WHERE cr.practicum_id = p.id))
  )
ON CONFLICT (practicum_id, stage) DO NOTHING;

-- name: RecordEvaluationMark :one
INSERT INTO evaluation_marks (evaluation_id, competency_id, supervisor_role, supervisor_id, score, feedback, evidence_types)
SELECT evaluation.id, sqlc.arg('competency_id'), u.role, u.id, sqlc.arg('score'), sqlc.arg('feedback'), sqlc.arg('evidence_types')
FROM practicum_evaluation_stages evaluation
JOIN practicums p ON p.id = evaluation.practicum_id AND p.status = 'active'
JOIN supervisor_assignments sa ON sa.practicum_id = p.id AND sa.ended_at IS NULL AND sa.supervisor_id = sqlc.arg('supervisor_id')
JOIN users u ON u.id = sa.supervisor_id AND u.role IN ('agency_supervisor', 'faculty_supervisor')
WHERE p.id = sqlc.arg('practicum_id') AND evaluation.stage = sqlc.arg('stage')
  AND sqlc.arg('competency_id') = ANY(evaluation.competency_ids)
  AND sqlc.arg('score') BETWEEN evaluation.minimum_score AND evaluation.maximum_score
  AND sqlc.arg('evidence_types')::text[] <@ evaluation.evidence_types
  AND (
      (evaluation.stage = 'interim' AND current_date >= p.start_date + evaluation.interim_after_days)
      OR (evaluation.stage = 'final' AND cardinality(sqlc.arg('evidence_types')::text[]) > 0
          AND EXISTS (SELECT 1 FROM consolidated_reports cr WHERE cr.practicum_id = p.id))
  )
ON CONFLICT (evaluation_id, competency_id, supervisor_role) DO NOTHING
RETURNING *;
