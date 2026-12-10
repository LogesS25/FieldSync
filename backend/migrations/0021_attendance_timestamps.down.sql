ALTER TABLE attendance_rejections DROP COLUMN signed_out_at, DROP COLUMN signed_in_at;
ALTER TABLE attendance_records DROP CONSTRAINT attendance_record_timestamp_pair,
    DROP COLUMN signed_out_at, DROP COLUMN signed_in_at;
