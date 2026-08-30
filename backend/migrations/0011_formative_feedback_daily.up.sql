-- Confirmed stakeholder decision (business doc §12, §14.1): the supervisor
-- feedback captured here is the "Formative Feedback" stage of the
-- three-stage evaluation model, and is daily, not weekly. The previous
-- UNIQUE (practicum_id, supervisor_id, week_start_date) constraint actively
-- blocked more than one submission per week, which is the opposite of the
-- confirmed requirement.

ALTER TABLE weekly_feedback RENAME COLUMN week_start_date TO feedback_date;

ALTER TABLE weekly_feedback DROP CONSTRAINT weekly_feedback_practicum_id_supervisor_id_week_start_date_key;

ALTER TABLE weekly_feedback ADD CONSTRAINT weekly_feedback_practicum_id_supervisor_id_feedback_date_key
    UNIQUE (practicum_id, supervisor_id, feedback_date);
