BEGIN;

CREATE TABLE participant_web_identities (
  issuer text NOT NULL CHECK (char_length(issuer) BETWEEN 1 AND 512),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 255),
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  PRIMARY KEY (issuer, subject),
  UNIQUE (issuer, subject, account_id)
);

CREATE TABLE participant_web_sessions (
  token_digest bytea PRIMARY KEY CHECK (octet_length(token_digest) = 32),
  issuer text NOT NULL,
  subject text NOT NULL,
  account_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  FOREIGN KEY (issuer, subject, account_id) REFERENCES participant_web_identities (issuer, subject, account_id) ON DELETE CASCADE
);
CREATE INDEX participant_web_sessions_identity_expiry
ON participant_web_sessions (issuer, subject, expires_at);

COMMIT;
