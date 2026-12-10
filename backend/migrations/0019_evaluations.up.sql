CREATE TYPE evaluation_stage AS ENUM ('interim', 'final');

CREATE TABLE university_evaluation_policies (
    institution_id uuid PRIMARY KEY REFERENCES institutions(id) ON DELETE CASCADE,
    interim_after_days integer NOT NULL CHECK (interim_after_days >= 0),
    minimum_score numeric NOT NULL,
    maximum_score numeric NOT NULL,
    agency_weight numeric NOT NULL CHECK (agency_weight BETWEEN 0 AND 100),
    faculty_weight numeric NOT NULL CHECK (faculty_weight BETWEEN 0 AND 100),
    evidence_types text[] NOT NULL CHECK (cardinality(evidence_types) > 0),
    CHECK (minimum_score < maximum_score),
    CHECK (agency_weight + faculty_weight = 100)
);

CREATE TABLE practicum_evaluation_stages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    practicum_id uuid NOT NULL REFERENCES practicums(id) ON DELETE CASCADE,
    stage evaluation_stage NOT NULL,
    interim_after_days integer NOT NULL,
    minimum_score numeric NOT NULL,
    maximum_score numeric NOT NULL,
    agency_weight numeric NOT NULL,
    faculty_weight numeric NOT NULL,
    evidence_types text[] NOT NULL,
    -- Snapshot the IDs and display names together to preserve the rubric
    -- after catalog edits or policy changes during an evaluation.
    competency_ids uuid[] NOT NULL CHECK (cardinality(competency_ids) > 0),
    competency_names text[] NOT NULL,
    CHECK (cardinality(competency_ids) = cardinality(competency_names)),
    UNIQUE (practicum_id, stage)
);

CREATE TABLE evaluation_marks (
    evaluation_id uuid NOT NULL REFERENCES practicum_evaluation_stages(id) ON DELETE CASCADE,
    competency_id uuid NOT NULL REFERENCES competencies(id),
    supervisor_role user_role NOT NULL CHECK (supervisor_role IN ('agency_supervisor', 'faculty_supervisor')),
    supervisor_id uuid REFERENCES users(id) ON DELETE SET NULL,
    score numeric NOT NULL,
    feedback text NOT NULL CHECK (btrim(feedback) <> ''),
    evidence_types text[] NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (evaluation_id, competency_id, supervisor_role)
);
