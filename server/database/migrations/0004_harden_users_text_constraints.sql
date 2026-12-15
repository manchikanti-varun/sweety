-- 0001 used btrim(), which only trims plain spaces. A tab or newline around an
-- email (or a name made only of tabs) therefore passed the checks, which would
-- let "\tuser@example.com" become a second account for user@example.com.
-- Reject any whitespace in emails and names that are blank apart from whitespace.
--
-- Existing data is not modified. If offending rows exist the ALTER TABLE below
-- fails and rolls back; fix those rows deliberately and re-run.

ALTER TABLE users
  ADD CONSTRAINT users_email_no_whitespace CHECK (email !~ '[[:space:]]'),
  ADD CONSTRAINT users_name_has_visible_character CHECK (name ~ '[^[:space:]]');
