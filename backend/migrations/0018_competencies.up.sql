CREATE TABLE competencies (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES institutions(id),
    name text NOT NULL CHECK (btrim(name) <> ''),
    description text NOT NULL DEFAULT '',
    active boolean NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX competencies_university_name ON competencies (institution_id, lower(name));

CREATE TABLE competency_demonstrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    practicum_id uuid NOT NULL REFERENCES practicums(id) ON DELETE CASCADE,
    competency_id uuid NOT NULL REFERENCES competencies(id),
    competency_name text NOT NULL,
    demonstrated_on date NOT NULL,
    evidence text NOT NULL DEFAULT '',
    revision integer NOT NULL DEFAULT 1,
    agency_status review_decision NOT NULL DEFAULT 'pending',
    agency_reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    agency_reviewed_at timestamptz,
    faculty_status review_decision NOT NULL DEFAULT 'pending',
    faculty_reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
    faculty_reviewed_at timestamptz,
    rejection_comment text,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((rejection_comment IS NOT NULL) = (agency_status = 'rejected' OR faculty_status = 'rejected'))
);

CREATE INDEX competency_demonstrations_practicum_date ON competency_demonstrations
    (practicum_id, demonstrated_on DESC, created_at DESC);
CREATE INDEX competency_demonstrations_competency_id ON competency_demonstrations (competency_id);

CREATE TABLE competency_rejections (
    demonstration_id uuid NOT NULL REFERENCES competency_demonstrations(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    demonstrated_on date NOT NULL,
    evidence text NOT NULL,
    reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at timestamptz NOT NULL,
    comment text NOT NULL CHECK (btrim(comment) <> ''),
    PRIMARY KEY (demonstration_id, revision)
);
