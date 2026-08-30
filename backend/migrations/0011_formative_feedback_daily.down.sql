ALTER TABLE weekly_feedback DROP CONSTRAINT weekly_feedback_practicum_id_supervisor_id_feedback_date_key;

ALTER TABLE weekly_feedback ADD CONSTRAINT weekly_feedback_practicum_id_supervisor_id_week_start_date_key
    UNIQUE (practicum_id, supervisor_id, week_start_date);

ALTER TABLE weekly_feedback RENAME COLUMN feedback_date TO week_start_date;
