BEGIN;

CREATE TABLE accounts (
  account_id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);

CREATE TABLE account_roles (
  account_id uuid NOT NULL REFERENCES accounts,
  role text NOT NULL CHECK (role IN ('place_admin', 'quest_reviewer', 'reward_admin')),
  PRIMARY KEY (account_id, role)
);

CREATE TABLE places (
  place_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'archived', 'merged')),
  current_public_version_id uuid,
  merged_into_place_id uuid REFERENCES places,
  CHECK (merged_into_place_id IS DISTINCT FROM place_id),
  CHECK ((status = 'merged') = (merged_into_place_id IS NOT NULL)),
  CHECK (status <> 'active' OR current_public_version_id IS NOT NULL)
);

CREATE TABLE place_sources (
  source_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  reuse_scope text NOT NULL,
  acquired_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  external_id text,
  url text
);

CREATE TABLE place_versions (
  place_version_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES places,
  version_no integer NOT NULL CHECK (version_no > 0),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  kind text NOT NULL,
  area_code text NOT NULL,
  address text NOT NULL,
  published_at timestamptz NOT NULL,
  UNIQUE (place_id, version_no),
  UNIQUE (place_id, place_version_id)
);

ALTER TABLE places ADD FOREIGN KEY (place_id, current_public_version_id)
  REFERENCES place_versions (place_id, place_version_id);

CREATE TABLE place_version_sources (
  place_version_id uuid NOT NULL REFERENCES place_versions,
  source_id uuid NOT NULL REFERENCES place_sources,
  field text NOT NULL,
  PRIMARY KEY (place_version_id, source_id, field)
);

CREATE TABLE place_entrances (
  entrance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES places,
  UNIQUE (place_id, entrance_id)
);

CREATE TABLE place_entrance_versions (
  place_id uuid NOT NULL,
  place_version_id uuid NOT NULL,
  entrance_id uuid NOT NULL,
  label text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  verified_at timestamptz NOT NULL,
  PRIMARY KEY (place_version_id, entrance_id),
  FOREIGN KEY (place_id, place_version_id) REFERENCES place_versions (place_id, place_version_id),
  FOREIGN KEY (place_id, entrance_id) REFERENCES place_entrances (place_id, entrance_id)
);

CREATE TABLE place_items (
  item_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL REFERENCES places,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  UNIQUE (place_id, item_id)
);

CREATE TABLE place_observations (
  observation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id uuid NOT NULL,
  place_version_id uuid NOT NULL,
  item_id uuid NOT NULL,
  source_id uuid NOT NULL REFERENCES place_sources,
  value_krw integer NOT NULL CHECK (value_krw >= 0),
  unit text NOT NULL,
  observed_at timestamptz NOT NULL,
  valid_until timestamptz NOT NULL CHECK (valid_until > observed_at),
  FOREIGN KEY (place_id, place_version_id) REFERENCES place_versions (place_id, place_version_id),
  FOREIGN KEY (place_id, item_id) REFERENCES place_items (place_id, item_id),
  UNIQUE (place_version_id, item_id, observation_id)
);

CREATE TABLE place_submissions (
  submission_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by uuid NOT NULL REFERENCES accounts,
  request_key text NOT NULL,
  request_digest bytea NOT NULL CHECK (octet_length(request_digest) = 32),
  place_id uuid REFERENCES places,
  base_version_id uuid,
  proposal jsonb NOT NULL CHECK (jsonb_typeof(proposal) = 'object'),
  state text NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted', 'revision_requested', 'rejected', 'published')),
  reviewed_by uuid REFERENCES accounts,
  reviewed_at timestamptz,
  reason text,
  published_version_id uuid REFERENCES place_versions,
  FOREIGN KEY (place_id, base_version_id) REFERENCES place_versions (place_id, place_version_id),
  CHECK (base_version_id IS NULL OR place_id IS NOT NULL),
  CHECK ((state = 'submitted') = (reviewed_by IS NULL)),
  CHECK ((reviewed_by IS NULL) = (reviewed_at IS NULL)),
  CHECK ((state = 'published') = (published_version_id IS NOT NULL)),
  UNIQUE (submitted_by, request_key)
);

CREATE INDEX place_submissions_queue ON place_submissions (submission_id) WHERE state = 'submitted';

CREATE TABLE programs (
  program_id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);

CREATE TABLE program_participations (
  participation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES programs,
  account_id uuid NOT NULL REFERENCES accounts,
  UNIQUE (program_id, account_id),
  UNIQUE (program_id, participation_id)
);

CREATE TABLE course_runs (
  run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES programs,
  course_version integer NOT NULL CHECK (course_version > 0),
  UNIQUE (program_id, run_id)
);

CREATE TABLE quest_identities (
  quest_identity_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_family_id text NOT NULL,
  place_id uuid NOT NULL REFERENCES places,
  target_id uuid NOT NULL,
  criteria_family_id text NOT NULL,
  UNIQUE (action_family_id, place_id, target_id, criteria_family_id),
  UNIQUE (quest_identity_id, place_id)
);

-- Aliases point directly at the oldest chosen representative. The merge operation
-- and issuing transaction must both take the identity-group lock before resolving them.
CREATE TABLE quest_identity_aliases (
  alias_id uuid PRIMARY KEY REFERENCES quest_identities,
  canonical_id uuid NOT NULL REFERENCES quest_identities,
  CHECK (alias_id <> canonical_id)
);

CREATE INDEX quest_identity_aliases_canonical ON quest_identity_aliases (canonical_id);

CREATE TABLE quest_copy_variants (
  copy_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_version text NOT NULL,
  language text NOT NULL CHECK (language = 'ko'),
  tone text NOT NULL,
  input_digest bytea NOT NULL CHECK (octet_length(input_digest) = 32),
  variant_no integer NOT NULL CHECK (variant_no >= 0),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 1200),
  UNIQUE (template_version, language, tone, input_digest, variant_no)
);

CREATE TABLE quest_definitions (
  definition_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quest_identity_id uuid NOT NULL,
  place_id uuid NOT NULL,
  place_version_id uuid NOT NULL,
  entrance_id uuid NOT NULL,
  item_id uuid,
  observation_id uuid,
  copy_id uuid NOT NULL REFERENCES quest_copy_variants,
  evidence_policy_version integer NOT NULL CHECK (evidence_policy_version > 0),
  duration_seconds integer NOT NULL CHECK (duration_seconds BETWEEN 1 AND 86400),
  FOREIGN KEY (quest_identity_id, place_id) REFERENCES quest_identities (quest_identity_id, place_id),
  FOREIGN KEY (place_id, place_version_id) REFERENCES place_versions (place_id, place_version_id),
  FOREIGN KEY (place_version_id, entrance_id) REFERENCES place_entrance_versions,
  FOREIGN KEY (place_version_id, item_id, observation_id) REFERENCES place_observations (place_version_id, item_id, observation_id),
  CHECK ((item_id IS NULL) = (observation_id IS NULL)),
  UNIQUE (definition_id, quest_identity_id)
);

CREATE TABLE course_slots (
  run_id uuid NOT NULL REFERENCES course_runs,
  position integer NOT NULL CHECK (position > 0),
  definition_id uuid NOT NULL REFERENCES quest_definitions,
  PRIMARY KEY (run_id, position),
  UNIQUE (run_id, definition_id)
);

CREATE TABLE quest_issues (
  issue_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL,
  participation_id uuid NOT NULL,
  run_id uuid NOT NULL,
  quest_identity_id uuid NOT NULL,
  definition_id uuid NOT NULL,
  published_copy text NOT NULL,
  started_at timestamptz NOT NULL,
  deadline_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'issued'
    CHECK (state IN ('issued', 'in_review', 'approved', 'failed', 'needs_resubmission', 'expired', 'cancelled')),
  state_version integer NOT NULL DEFAULT 1 CHECK (state_version > 0),
  CHECK (deadline_at > started_at),
  FOREIGN KEY (program_id, participation_id) REFERENCES program_participations (program_id, participation_id),
  FOREIGN KEY (program_id, run_id) REFERENCES course_runs (program_id, run_id),
  FOREIGN KEY (definition_id, quest_identity_id) REFERENCES quest_definitions (definition_id, quest_identity_id),
  FOREIGN KEY (run_id, definition_id) REFERENCES course_slots (run_id, definition_id),
  UNIQUE (participation_id, quest_identity_id),
  UNIQUE (participation_id, issue_id)
);

CREATE UNIQUE INDEX quest_issues_one_open_per_participation ON quest_issues (participation_id)
  WHERE state IN ('issued', 'in_review', 'needs_resubmission');

CREATE INDEX quest_issues_expiry_queue ON quest_issues (deadline_at, issue_id)
  WHERE state IN ('issued', 'needs_resubmission');

CREATE TABLE quest_start_requests (
  participation_id uuid NOT NULL,
  request_key text NOT NULL CHECK (length(request_key) BETWEEN 1 AND 128),
  request_digest bytea NOT NULL CHECK (octet_length(request_digest) = 32),
  issue_id uuid NOT NULL,
  PRIMARY KEY (participation_id, request_key),
  FOREIGN KEY (participation_id, issue_id) REFERENCES quest_issues (participation_id, issue_id)
);

COMMIT;
