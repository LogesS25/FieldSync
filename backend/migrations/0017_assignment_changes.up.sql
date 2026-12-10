ALTER TABLE placements ADD COLUMN ended_at timestamptz;
ALTER TABLE supervisor_assignments ADD COLUMN ended_at timestamptz;
ALTER TABLE supervisor_assignments DROP CONSTRAINT supervisor_assignments_practicum_id_supervisor_id_key;

CREATE UNIQUE INDEX supervisor_assignments_active_membership
ON supervisor_assignments (practicum_id, supervisor_id) WHERE ended_at IS NULL;

CREATE TABLE assignment_change_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    practicum_id uuid NOT NULL REFERENCES practicums(id) ON DELETE CASCADE,
    agency_id uuid NOT NULL REFERENCES agencies(id),
    faculty_supervisor_id uuid NOT NULL REFERENCES users(id),
    agency_supervisor_id uuid NOT NULL REFERENCES users(id),
    reason text NOT NULL,
    status review_decision NOT NULL DEFAULT 'pending',
    previous_agency_id uuid REFERENCES agencies(id),
    previous_faculty_supervisor_id uuid REFERENCES users(id),
    previous_agency_supervisor_id uuid REFERENCES users(id),
    reviewed_by uuid REFERENCES users(id),
    reviewed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX assignment_change_requests_one_pending
ON assignment_change_requests (practicum_id) WHERE status = 'pending';

CREATE INDEX assignment_change_requests_practicum_history
ON assignment_change_requests (practicum_id, created_at DESC);
