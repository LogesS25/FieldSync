-- Require reconciliation of any existing duplicate active records before
-- upgrading. Their placements, submissions, and approvals remain intact.
CREATE UNIQUE INDEX practicums_one_active_per_student
    ON practicums (student_id) WHERE status = 'active';
