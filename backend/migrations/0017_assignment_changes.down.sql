ALTER TABLE supervisor_assignments ADD CONSTRAINT supervisor_assignments_practicum_id_supervisor_id_key
    UNIQUE (practicum_id, supervisor_id);
DROP INDEX supervisor_assignments_active_membership;
ALTER TABLE supervisor_assignments DROP COLUMN ended_at;
ALTER TABLE placements DROP COLUMN ended_at;
DROP TABLE assignment_change_requests;
