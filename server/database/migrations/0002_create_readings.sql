-- Readings: blood glucose measurements. A user may record at most four per
-- calendar day, one for each slot (1 to 4).

CREATE TABLE readings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- Calendar day the reading belongs to, in the application timezone.
  reading_date  DATE NOT NULL,
  slot          SMALLINT NOT NULL,
  -- Blood glucose in mg/dL.
  glucose_mg_dl SMALLINT NOT NULL,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT readings_slot_range CHECK (slot BETWEEN 1 AND 4),
  CONSTRAINT readings_glucose_range CHECK (glucose_mg_dl BETWEEN 20 AND 600),
  CONSTRAINT readings_notes_length CHECK (notes IS NULL OR char_length(notes) <= 500),
  -- Enforces "up to four readings per day" and prevents duplicates under concurrent requests.
  CONSTRAINT readings_user_date_slot_unique UNIQUE (user_id, reading_date, slot)
);

-- The unique constraint above already indexes (user_id, reading_date, slot), which
-- serves per-day and per-month lookups for one user (leading columns).

CREATE TRIGGER readings_set_updated_at
  BEFORE UPDATE ON readings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
