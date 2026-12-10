CREATE TABLE obsolete_manual_files (
    file_path text PRIMARY KEY,
    institution_id uuid NOT NULL
);

CREATE INDEX obsolete_manual_files_institution_id ON obsolete_manual_files (institution_id);

CREATE FUNCTION queue_obsolete_manual_file() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF OLD.file_path = NEW.file_path THEN
            RETURN NULL;
        END IF;
    END IF;

    INSERT INTO obsolete_manual_files (institution_id, file_path)
    VALUES (OLD.institution_id, OLD.file_path)
    ON CONFLICT (file_path) DO NOTHING;
    RETURN NULL;
END;
$$;

CREATE TRIGGER manuals_queue_obsolete_file
AFTER UPDATE OF file_path OR DELETE ON manuals
FOR EACH ROW EXECUTE FUNCTION queue_obsolete_manual_file();
