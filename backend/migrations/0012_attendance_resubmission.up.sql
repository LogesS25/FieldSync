ALTER TABLE attendance_records
    ADD COLUMN revision integer NOT NULL DEFAULT 1,
    ADD COLUMN rejection_comment text;

CREATE TABLE attendance_rejections (
    attendance_id uuid NOT NULL REFERENCES attendance_records(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    attendance_date date NOT NULL,
    session attendance_session NOT NULL,
    hours_logged numeric(4,2),
    reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    comment text,
    PRIMARY KEY (attendance_id, revision)
);
