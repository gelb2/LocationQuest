-- 코스 초안의 저장마다 제목·미션·상태·담당자·시각을 판본별로 남긴다. 표 하나와 기록 함수, 트리거를 더하고 기존 행은 바꾸지 않는다.
-- 지금 있는 초안은 현재 판본 하나를 첫 기록으로 넣는다. 정본: OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본

CREATE TABLE quest_course_draft_revisions (
  draft_id uuid NOT NULL REFERENCES quest_course_drafts,
  revision integer NOT NULL,
  state text NOT NULL,
  title text NOT NULL,
  missions jsonb NOT NULL,
  updated_by uuid NOT NULL REFERENCES accounts,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (draft_id, revision)
);

-- Runs with the draft's own insert or update, so a save and its record are one transaction.
CREATE FUNCTION keep_draft_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
  INSERT INTO public.quest_course_draft_revisions (draft_id, revision, state, title, missions, updated_by, updated_at)
  VALUES (NEW.draft_id, NEW.revision, NEW.state, NEW.title, NEW.missions, NEW.updated_by, NEW.updated_at)
  ON CONFLICT (draft_id, revision) DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION keep_draft_revision() FROM PUBLIC;

CREATE TRIGGER keep_draft_revision AFTER INSERT OR UPDATE OF revision, state ON quest_course_drafts
  FOR EACH ROW EXECUTE FUNCTION keep_draft_revision();

INSERT INTO quest_course_draft_revisions (draft_id, revision, state, title, missions, updated_by, updated_at)
SELECT draft_id, revision, state, title, missions, updated_by, updated_at FROM quest_course_drafts;

INSERT INTO schema_migrations (version) VALUES (41);
