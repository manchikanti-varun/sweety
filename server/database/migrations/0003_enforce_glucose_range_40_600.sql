-- Corrects the glucose range to the assignment requirement: whole numbers from
-- 40 to 600 mg/dL. 0002 allowed 20 to 600.
--
-- Whole numbers are guaranteed by the SMALLINT column type. The API must still
-- reject decimal input before it reaches SQL (Part 3), otherwise PostgreSQL
-- would silently round values such as 99.6 to 100.
--
-- Existing data is never modified or deleted. If rows outside the new range
-- exist, this migration aborts (and rolls back) with instructions.

DO $$
DECLARE
  offending integer;
BEGIN
  SELECT count(*) INTO offending
  FROM readings
  WHERE glucose_mg_dl < 40 OR glucose_mg_dl > 600;

  IF offending > 0 THEN
    RAISE EXCEPTION
      'Cannot apply glucose range 40-600 mg/dL: % existing reading(s) are outside it. '
      'No data was changed. Review them with: '
      'SELECT id, user_id, reading_date, slot, glucose_mg_dl FROM readings '
      'WHERE glucose_mg_dl < 40 OR glucose_mg_dl > 600; '
      'then correct or remove those rows deliberately and re-run the migration.',
      offending;
  END IF;
END
$$;

ALTER TABLE readings DROP CONSTRAINT readings_glucose_range;
ALTER TABLE readings
  ADD CONSTRAINT readings_glucose_range CHECK (glucose_mg_dl BETWEEN 40 AND 600);
