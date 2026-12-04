BEGIN;

-- One participant opened another's race link. Both then see each other's progress on that program's courses.
CREATE TABLE race_friends (
  host_id uuid NOT NULL REFERENCES program_participations,
  guest_id uuid NOT NULL REFERENCES program_participations,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (host_id, guest_id),
  CHECK (host_id <> guest_id)
);
CREATE INDEX race_friends_guest_idx ON race_friends (guest_id);

-- A closed account leaves no trace of who played with whom.
CREATE FUNCTION forget_race_friends() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  DELETE FROM public.race_friends USING public.program_participations participant
  WHERE participant.account_id = NEW.account_id AND participant.participation_id IN (host_id, guest_id);
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION forget_race_friends() FROM PUBLIC;
CREATE TRIGGER forget_race_friends AFTER UPDATE OF closed_at ON accounts
  FOR EACH ROW WHEN (NEW.closed_at IS NOT NULL) EXECUTE FUNCTION forget_race_friends();

INSERT INTO schema_migrations (version) VALUES (30);

COMMIT;
