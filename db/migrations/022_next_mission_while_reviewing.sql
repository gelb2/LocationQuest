BEGIN;

-- Only an accepted mission without a photo blocks the next one. Reviews and retakes continue beside it.
DROP INDEX quest_issues_one_open_per_participation;
CREATE UNIQUE INDEX quest_issues_one_open_per_participation ON quest_issues (participation_id) WHERE state = 'issued';

DO $$
DECLARE
  change record;
  definition text;
BEGIN
  FOR change IN SELECT * FROM (VALUES
    ('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure,
      $q$AND issued.state IN ('issued', 'in_review', 'needs_resubmission')$q$, $q$AND issued.state = 'issued'$q$),
    ('quest_offer_for_run(uuid,uuid)'::regprocedure,
      $q$AND (issue.state = 'in_review'
        OR (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= now_at.at))$q$,
      $q$AND issue.state = 'issued' AND issue.deadline_at >= now_at.at$q$),
    ('quest_inventory(text,uuid,uuid)'::regprocedure,
      $q$WHERE issue.state = 'in_review' OR
        (issue.state IN ('issued', 'needs_resubmission') AND issue.deadline_at >= statement_timestamp())$q$,
      $q$WHERE issue.state = 'issued' AND issue.deadline_at >= statement_timestamp()$q$)
  ) AS listed (target, old, new) LOOP
    definition := pg_get_functiondef(change.target);
    IF strpos(definition, change.old) = 0 THEN RAISE EXCEPTION 'Unexpected definition of %', change.target; END IF;
    EXECUTE replace(definition, change.old, change.new);
  END LOOP;
END;
$$;

COMMIT;
