-- 운영자 비밀번호에 PBKDF2 형식('p1.<salt>.<key>')을 받는다. 클라우드플레어 워커의 CPU 한도 때문에 새 비밀번호는 이 형식으로 저장하고,
-- 전에 저장한 scrypt 값('s1.…')은 그대로 쓴다. 행은 바꾸지 않으며 이전 코드와 함께 돈다. 정본: OPERATOR-SECURITY-CANON.md#최고관리자-계정

ALTER TABLE operator_accounts DROP CONSTRAINT operator_accounts_password_hash_check;
ALTER TABLE operator_accounts ADD CONSTRAINT operator_accounts_password_hash_check
  CHECK (password_hash ~ '^[sp]1\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$');

-- 저장하는 함수 셋은 형식 검사 한 줄만 바꾼다. 줄을 찾지 못하면 전체를 되돌린다.
DO $$
DECLARE
  v_function regprocedure;
  v_body text;
BEGIN
  FOREACH v_function IN ARRAY ARRAY['claim_operator_password(text,text)', 'create_operator_account(uuid,text,text[],text,text)',
    'set_operator_password(text,text,text)']::regprocedure[] LOOP
    v_body := pg_get_functiondef(v_function);
    IF position('''^s1\.' IN v_body) = 0 THEN RAISE EXCEPTION 'No password format check in %', v_function; END IF;
    EXECUTE replace(v_body, '''^s1\.', '''^[sp]1\.');
  END LOOP;
END;
$$;

INSERT INTO schema_migrations (version) VALUES (67);
