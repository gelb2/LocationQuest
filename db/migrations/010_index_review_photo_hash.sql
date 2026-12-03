CREATE INDEX evidence_files_ready_sha256 ON evidence_files (sha256) WHERE inspection_state = 'ready';
