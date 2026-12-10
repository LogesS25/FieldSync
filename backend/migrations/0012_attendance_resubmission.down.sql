DROP TABLE attendance_rejections;

ALTER TABLE attendance_records
    DROP COLUMN rejection_comment,
    DROP COLUMN revision;
