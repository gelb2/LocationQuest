BEGIN;

ALTER TABLE course_runs ADD COLUMN reviewed_source_digest bytea
  CHECK (octet_length(reviewed_source_digest) = 32);

CREATE INDEX course_runs_program_version ON course_runs (program_id, course_version);

COMMIT;
