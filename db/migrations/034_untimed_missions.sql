BEGIN;

-- A course without a time limit stores the largest integer, so its missions do not reach their end. Every other limit is a day at most.
ALTER TABLE quest_definitions DROP CONSTRAINT IF EXISTS quest_definitions_duration_seconds_check;
ALTER TABLE quest_definitions ADD CONSTRAINT quest_definitions_duration_seconds_check
  CHECK (duration_seconds BETWEEN 1 AND 86400 OR duration_seconds = 2147483647);

INSERT INTO schema_migrations (version) VALUES (34) ON CONFLICT DO NOTHING;

COMMIT;
