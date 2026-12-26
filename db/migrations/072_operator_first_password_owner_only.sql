-- 운영자 첫 비밀번호는 DB 소유자의 비밀번호 명령으로만 정한다: 소유자가 아닌 역할에 준 claim_operator_password 실행 권한을 거둔다.
-- 웹 실행 역할의 이름은 DB마다 달라서 지금 권한을 가진 역할을 읽어 거둔다. 함수는 그대로 둔다.
DO $$
DECLARE
  grantee_name name;
BEGIN
  FOR grantee_name IN
    SELECT r.rolname FROM pg_proc p CROSS JOIN LATERAL aclexplode(p.proacl) a JOIN pg_roles r ON r.oid = a.grantee
    WHERE p.oid = 'claim_operator_password(text,text)'::regprocedure AND a.grantee <> p.proowner
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION claim_operator_password(text,text) FROM %I', grantee_name);
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION claim_operator_password(text,text) FROM PUBLIC;

INSERT INTO schema_migrations (version) VALUES (72);
