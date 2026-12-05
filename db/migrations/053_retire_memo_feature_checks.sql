-- 047의 메모만 받는 현장 확인 함수 두 개를 실행 역할이 더는 부르지 못하게 하고, 운영 MCP가 저장한 초안의 저장 기록을 초안으로 찾는 인덱스를 더한다.
-- 052 이후 배포한 코드는 두 함수를 부르지 않는다. 함수와 기존 행은 그대로 둔다. 정본: SOURCE-PIPELINE-CANON.md#현장-확인 · OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약

-- db/runtime-grants.sql no longer lists check_place_feature and add_place_feature. This takes EXECUTE from every role but the owner now,
-- so the web login is refused even before the grants run again. PUBLIC lost it in 047.
DO $$
DECLARE
  v_role text;
BEGIN
  FOR v_role IN
    SELECT DISTINCT grantee.rolname FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) acl JOIN pg_roles grantee ON grantee.oid = acl.grantee
    WHERE p.oid IN ('public.check_place_feature(uuid,uuid,integer,text)'::regprocedure, 'public.add_place_feature(uuid,uuid,text,text,text)'::regprocedure)
      AND acl.privilege_type = 'EXECUTE' AND acl.grantee <> p.proowner
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.check_place_feature(uuid,uuid,integer,text), public.add_place_feature(uuid,uuid,text,text,text) FROM %I', v_role);
  END LOOP;
END;
$$;

-- The CMS shows each draft an AI app saved with the connection of its save_draft record.
CREATE INDEX mcp_tool_events_by_draft ON mcp_tool_events (draft_id, created_at) WHERE draft_id IS NOT NULL;

INSERT INTO schema_migrations (version) VALUES (53);
