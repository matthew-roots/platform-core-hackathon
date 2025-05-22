-- This is an empty migration.-- This is an empty migration.-- 1) Create the trigger function
CREATE OR REPLACE FUNCTION tbl_assign_id_per_project()
  RETURNS trigger
  LANGUAGE plpgsql
AS $$
DECLARE
  next_id integer;
  lock_key bigint;
BEGIN
  -- Only assign if caller didn't specify an id
  IF NEW.display_id IS NULL THEN

    -- Derive a 64-bit lock ID from the project UUID text
    -- (md5 gives hex; take first 16 chars → 64 bits)
    lock_key := ('x' || substr(md5(NEW.project_id::text),1,16))::bit(64)::bigint;

    -- Acquire advisory lock for this project_id until transaction commit
    PERFORM pg_advisory_xact_lock(lock_key);

    -- Compute next id
    SELECT COALESCE(MAX(display_id), 0) + 1
      INTO next_id
      FROM item
     WHERE project_id = NEW.project_id;

    NEW.display_id := next_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER assign_id_per_project
  BEFORE INSERT
  ON item
  FOR EACH ROW
  EXECUTE FUNCTION tbl_assign_id_per_project();