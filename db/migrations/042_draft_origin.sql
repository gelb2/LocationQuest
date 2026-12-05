-- 코스 초안이 어디서 왔는지(CMS 직접 작성, 원천 자료 규칙, 운영 MCP의 AI 보조)와 MCP 클라이언트 이름을 남긴다.
-- 빈 값을 허용하는 열 두 개만 더하고 기존 행은 바꾸지 않는다. 이전 초안은 출처를 모르므로 빈 값이다. 정본: OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본

ALTER TABLE quest_course_drafts
  ADD COLUMN origin text CHECK (origin IN ('manual', 'rule', 'assist-mcp')),
  ADD COLUMN origin_client text CHECK (char_length(origin_client) BETWEEN 1 AND 120),
  ADD CONSTRAINT quest_course_drafts_origin_client CHECK (origin_client IS NULL OR origin = 'assist-mcp');

INSERT INTO schema_migrations (version) VALUES (42);
