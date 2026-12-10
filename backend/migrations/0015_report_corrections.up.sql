ALTER TABLE daily_reports ADD COLUMN revision integer NOT NULL DEFAULT 1,
                          ADD COLUMN rejection_comment text;
ALTER TABLE consolidated_reports ADD COLUMN revision integer NOT NULL DEFAULT 1,
                                  ADD COLUMN rejection_comment text;

CREATE TABLE daily_report_rejections (
    report_id uuid NOT NULL REFERENCES daily_reports(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    file_path text NOT NULL,
    original_filename text NOT NULL,
    reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    comment text,
    PRIMARY KEY (report_id, revision)
);

CREATE TABLE consolidated_report_rejections (
    report_id uuid NOT NULL REFERENCES consolidated_reports(id) ON DELETE CASCADE,
    revision integer NOT NULL,
    summary text NOT NULL,
    submitted_at timestamptz NOT NULL,
    reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    comment text,
    PRIMARY KEY (report_id, revision)
);
