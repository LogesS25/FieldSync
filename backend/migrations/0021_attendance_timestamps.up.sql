ALTER TABLE attendance_records
    ADD COLUMN signed_in_at timestamptz,
    ADD COLUMN signed_out_at timestamptz,
    ADD CONSTRAINT attendance_record_timestamp_pair CHECK (
        (signed_in_at IS NULL AND signed_out_at IS NULL) OR
        (signed_in_at IS NOT NULL AND signed_out_at IS NOT NULL AND signed_out_at > signed_in_at)
    );
ALTER TABLE attendance_rejections
    ADD COLUMN signed_in_at timestamptz,
    ADD COLUMN signed_out_at timestamptz;
