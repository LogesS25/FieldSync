CREATE TABLE university_readiness_policies (
    institution_id uuid PRIMARY KEY REFERENCES institutions(id) ON DELETE CASCADE,
    minimum_attendance_percent numeric CHECK (minimum_attendance_percent BETWEEN 0 AND 100),
    minimum_daily_reports integer CHECK (minimum_daily_reports >= 0),
    minimum_competencies integer CHECK (minimum_competencies >= 0)
);

CREATE TABLE practicum_scheduled_sessions (
    practicum_id uuid NOT NULL REFERENCES practicums(id) ON DELETE CASCADE,
    attendance_date date NOT NULL,
    session attendance_session NOT NULL,
    PRIMARY KEY (practicum_id, attendance_date, session)
);
