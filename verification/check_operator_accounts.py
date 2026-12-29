"""Operator accounts apart from participant accounts (PRD LQ-07, OPERATOR-SECURITY-CANON.md#최고관리자-계정): the migration that moves
roles off participant accounts and backfills `admin`, `admin` refused at sign-in until the owner's hidden password command sets its password,
the sign-in at /admin/login with username and password only (2026-12-06), signing out, the limits and refusals, accounts made in the CMS,
and that an operator account never shows up as a participant. Passwords are random for each run and never printed."""
import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import runpy
import secrets
import struct
import subprocess
import time
from urllib.parse import quote

from check_runtime_roles import WEB_ROLE
from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent


def totp(secret, step):
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[19] & 15
    return str((int.from_bytes(digest[offset:offset + 4], "big") & 0x7fffffff) % 1_000_000).zfill(6)


def step():
    return int(time.time()) // 30


def new_secret():
    return base64.b32encode(secrets.token_bytes(20)).decode()


# The mark each username's browser keeps after a sign-in, as a browser would send it back.
BROWSERS = {}


def operator_call(request):
    """Requests at the web origin. Returns status, body, the new operator cookie if one was set, and the headers."""
    def call(method, path, cookie="", value=None, origin=ORIGIN, **headers):
        body = None if method == "GET" else json.dumps({} if value is None else value, ensure_ascii=False).encode()
        status, answer, text = request(method, path, body=body, header_pairs=True, Host=HOST, Origin=origin, Cookie=cookie,
                                       **{"Content-Type": "application/json", **headers})
        fresh = next((v.split(";", 1)[0] for k, v in answer if k.lower() == "set-cookie" and v.startswith("__Host-lq-admin=")), "")
        mark = next((v.split(";", 1)[0] for k, v in answer if k.lower() == "set-cookie" and v.startswith("__Host-lq-admin-browser=")), "")
        if mark:
            BROWSERS[value["username"].strip().lower()] = mark
        # A sign-in sets two cookies: the session and the browser's mark.
        return status, text, fresh, {**{k.lower(): v for k, v in answer}, "set-cookie": "\n".join(v for k, v in answer if k.lower() == "set-cookie")}
    return call


def code_of(response):
    try:
        return json.loads(response[1]).get("code")
    except ValueError:
        return None


def set_password(node, owner_env, username, first, second=None, extra=()):
    """The owner's command, given both lines on standard input as an unattended check does."""
    return subprocess.run([*node, "scripts/set-operator-password.mjs", username, "--stdin", *extra], cwd=ROOT, env=owner_env, timeout=60,
                          input=f"{first}\n{first if second is None else second}\n", text=True, capture_output=True)


def sign_in(call, username, password, secret=None, enroll=False, at=None):
    """Username and password; the authenticator step is not asked for since 2026-12-06 (`secret` and the rest are left for the callers).
    Returns the operator cookie."""
    status, text, cookie, _ = call("POST", "/api/admin/session", BROWSERS.get(username, ""), {"username": username, "password": password})
    assert status == 200 and cookie, (username, status, text)
    return cookie


def make_operator(call, admin_cookie, username, roles, password, reason="계정 만들기 시험"):
    status, text, _, _ = call("POST", "/api/admin/accounts", admin_cookie,
                              {"username": username, "roles": roles, "password": password, "passwordAgain": password, "reason": reason})
    assert status == 201, (username, status, text)
    return json.loads(text)["accountId"]


def check_operator_migration():
    """On a disposable database: roles held by participant accounts move to new operator accounts with the password hash and without
    the authenticator; `admin` comes with super_admin and no password; running the two backfill blocks again changes nothing."""
    pg = runpy.run_path(str(ROOT / "verification/check-postgres.py"))
    files = sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql"))
    target = next(path for path in files if path.name.endswith("_separate_operator_accounts.sql"))
    with pg["disposable_database"]() as sock:
        psql = ["psql", "-XqAt", "-h", str(sock), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql):
            return subprocess.check_output(psql, input=sql, text=True, timeout=30, env=pg["ENV"]).strip()

        for path in files[:files.index(target)]:
            query(path.read_text())
        hashed = "s1." + "a" * 22 + "." + "b" * 43
        query(f"""
          INSERT INTO accounts (account_id) VALUES (md5('old boss')::uuid), (md5('old place')::uuid), (md5('player')::uuid);
          INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest, totp_sealed) VALUES
            (md5('old boss')::uuid, 'OldBoss', '{hashed}', sha256('x'), 'sealed-to-the-old-id'),
            (md5('old place')::uuid, '장소담당', 'not-a-hash', sha256('y'), NULL);
          INSERT INTO account_roles VALUES (md5('old boss')::uuid, 'super_admin'), (md5('old boss')::uuid, 'quest_reviewer'),
            (md5('old place')::uuid, 'place_admin');""")
        place_name = "op-" + query("SELECT left(replace(md5('old place')::uuid::text, '-', ''), 8)")
        # 055 stops as a whole when a generated op-<8> name is taken by a role holder's nickname (or by another holder with the same first
        # eight digits). The check in OPERATOR-SECURITY-CANON.md finds it before 055 runs, and removing the listed account's roles lets 055 in.
        names = re.search(r"```sql\n(-- 055 아이디 충돌 확인.*?)```", (ROOT / "OPERATOR-SECURITY-CANON.md").read_text(), re.S).group(1)
        assert query(names) == "", "The fixture itself has no clash"
        a, b = "00000000-0000-4000-8000-0000000000aa", "ffffffff-0000-4000-8000-0000000000bb"
        clash = f"""INSERT INTO accounts (account_id) VALUES ('{a}'), ('{b}');
          INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest) VALUES
            ('{a}', 'op-ffffffff', 'not-a-hash', sha256('a')), ('{b}', '정류장담당', 'not-a-hash', sha256('b'));
          INSERT INTO account_roles VALUES ('{a}', 'quest_reviewer'), ('{b}', 'place_admin');"""
        assert query(f"BEGIN; {clash} {names} ROLLBACK;") == f"{b}|op-ffffffff"
        failed = subprocess.run(psql, input=f"BEGIN; {clash} {target.read_text()} ROLLBACK;", text=True, capture_output=True, timeout=60, env=pg["ENV"])
        assert failed.returncode != 0 and "operator_accounts_username_key" in failed.stderr, failed.stderr[-400:]
        listed = names.strip().rstrip(";")
        fixed = query(f"""BEGIN; {clash} DELETE FROM account_roles WHERE account_id IN (SELECT account_id FROM ({listed}
          ) clashes); {target.read_text()} SELECT string_agg(username, ',' ORDER BY username) FROM operator_accounts; ROLLBACK;""")
        assert fixed == ",".join(sorted(["oldboss", place_name, "op-ffffffff"])), fixed
        query(target.read_text())
        assert query("SELECT count(*) FROM operator_accounts WHERE username = 'admin'") == "0"  # The apply command makes it
        assert query("SELECT ensure_admin_operator()") == "created" and query("SELECT ensure_admin_operator()") == "exists"
        moved = query("""SELECT username, coalesce(password_hash, '-'), enrolled, coalesce(moved_from = md5('old boss')::uuid, false),
                           (SELECT string_agg(role, ',' ORDER BY role) FROM account_roles r WHERE r.account_id = o.account_id)
                         FROM operator_accounts o ORDER BY username""").splitlines()
        assert moved == [f"admin|-|f|f|super_admin", f"oldboss|{hashed}|f|t|quest_reviewer,super_admin",
                         f"{place_name}|-|f|f|place_admin"], moved
        assert query("SELECT count(*) FROM account_roles WHERE account_id IN (md5('old boss')::uuid, md5('old place')::uuid)") == "0"
        assert query("""SELECT count(*) FILTER (WHERE granted), count(*) FILTER (WHERE NOT granted), count(*) FILTER (WHERE actor_id IS NOT NULL)
                        FROM operator_role_audit""") == "4|3|0"
        assert query("SELECT string_agg(action, ',' ORDER BY action) FROM operator_account_audit") == "created,moved,moved"
        assert query("SELECT count(*) FROM participant_web_identities WHERE account_id IN (SELECT account_id FROM operator_accounts)") == "0"
        before = query("SELECT (SELECT count(*) FROM operator_accounts), (SELECT count(*) FROM account_roles), (SELECT count(*) FROM operator_role_audit), "
                       "(SELECT count(*) FROM operator_account_audit), (SELECT operator_role_version FROM accounts JOIN operator_accounts USING (account_id) WHERE username = 'admin')")
        blocks = target.read_text().split("\nDO $$")[1:]
        assert len(blocks) == 1, len(blocks)
        for block in blocks:
            query("DO $$" + block[:block.index("END $$;") + len("END $$;")])
        query("SELECT ensure_admin_operator()")
        assert query("SELECT (SELECT count(*) FROM operator_accounts), (SELECT count(*) FROM account_roles), (SELECT count(*) FROM operator_role_audit), "
                     "(SELECT count(*) FROM operator_account_audit), (SELECT operator_role_version FROM accounts JOIN operator_accounts USING (account_id) WHERE username = 'admin')") == before
        # After the later files: the old participant account reads `참가자 <nickname>` beside the operator account that took its roles.
        for path in files[files.index(target) + 1:]:
            query(path.read_text())
            if path.name.endswith("_operator_password_sign_in.sql"):  # A web role as production has it before 072.
                query("CREATE ROLE lq_old_web NOLOGIN; GRANT EXECUTE ON FUNCTION claim_operator_password(text,text) TO lq_old_web")
        assert query("SELECT has_function_privilege('lq_old_web', 'claim_operator_password(text,text)', 'EXECUTE')") == "f"
        assert query("SELECT account_name(md5('old boss')::uuid), account_name(account_id) FROM operator_accounts WHERE username = 'oldboss'") == \
            "참가자 OldBoss|oldboss"
        # claim_operator_password stays for the owner alone: only an account made without a password and not moved by 055, once.
        other = "s1." + "c" * 22 + "." + "d" * 43
        assert query(f"SELECT claim_operator_password('{place_name}', '{other}') IS NULL") == "t"  # Moved by 055, without a password
        assert query(f"SELECT claim_operator_password('oldboss', '{other}') IS NULL") == "t"  # Has a password
        assert query(f"SELECT claim_operator_password('admin', 'not-a-hash') IS NULL") == "t"
        admin_id = query("SELECT account_id FROM operator_accounts WHERE username = 'admin'")
        assert query(f"SELECT claim_operator_password(' ADMIN ', '{other}')") == admin_id
        assert query(f"SELECT claim_operator_password('admin', '{hashed}') IS NULL") == "t"  # Only once
        assert query(f"""SELECT password_hash = '{other}', (SELECT actor_id || ' ' || action || ' ' || reason FROM operator_account_audit
                         WHERE account_id = '{admin_id}' ORDER BY audit_id DESC LIMIT 1) FROM operator_accounts WHERE account_id = '{admin_id}'""") == \
            f"t|{admin_id} password 첫 로그인"
    print("운영자 계정 분리 마이그레이션: 참가자 계정 2개의 역할 3개를 새 운영자 계정으로 옮기고(아이디 oldboss·op-…, 비밀번호 해시는 형식이 맞는 것만, "
          "인증 앱은 옮기지 않음) 적용 명령의 ensure_admin_operator()가 admin을 비밀번호 없이 최고관리자로 넣었으며(두 번째는 exists), 옮기기 블록과 admin 함수를 다시 실행해도 계정·역할·기록이 그대로였습니다. "
          "역할 가진 참가자의 닉네임이 다른 참가자의 op- 이름과 같으면 055가 멈추고, 정본의 충돌 확인이 그 계정을 찾으며, 그 계정의 역할을 지우면 055가 들어갔습니다. "
          "뒤 마이그레이션을 적용하면 기록의 예전 참가자 계정 이름이 `참가자 OldBoss`, 옮긴 운영자 계정이 `oldboss`였고, 웹 역할의 첫 비밀번호 함수 실행 권한이 없어졌으며, 그 함수는 "
          "소유자가 불러도 비밀번호 없는 admin에만 한 번 저장했습니다(옮긴 계정·비밀번호 있는 계정·형식 다른 해시 거절).")


def check_password_command(query, node, owner_env, username="admin"):
    """Refusals first, then a random password. The password never appears in what the command prints. Returns the password."""
    state = lambda: query(f"SELECT coalesce(password_hash, '-') FROM operator_accounts WHERE username = '{username}'")
    before = state()
    password = secrets.token_urlsafe(18)
    usage = subprocess.run([*node, "scripts/set-operator-password.mjs"], cwd=ROOT, env=owner_env, timeout=30, capture_output=True, text=True)
    assert usage.returncode == 2 and "사용법" in usage.stderr, usage
    as_argument = subprocess.run([*node, "scripts/set-operator-password.mjs", username, password], cwd=ROOT, env=owner_env, timeout=30,
                                 capture_output=True, text=True)
    assert as_argument.returncode == 2 and password not in as_argument.stdout + as_argument.stderr, as_argument
    for first, second, expected in ((password[:7], None, "8~100자"), (password, password + "x", "다릅니다")):
        refused = set_password(node, owner_env, username, first, second)
        assert refused.returncode == 1 and expected in refused.stderr and password not in refused.stdout + refused.stderr, refused
    unknown = set_password(node, owner_env, "nobody-here", password)
    assert unknown.returncode == 1 and "운영자 계정이 없습니다" in unknown.stderr, unknown
    # The web role's connection reaches the database but may not run the function.
    web_env = {**owner_env, "DATABASE_URL": re.sub(r"^postgresql://[^@/]+@", f"postgresql://{WEB_ROLE}@", owner_env["DATABASE_URL"])}
    as_web = set_password(node, web_env, username, password)
    assert as_web.returncode == 1 and "DB 소유자 연결이 아닙니다(연결: DATABASE_URL)" in as_web.stderr, as_web
    # Under `vercel env run` (VERCEL=1) without the Neon integration's owner address, DATABASE_URL is the web role's: refused before asking.
    no_owner = set_password(node, {**owner_env, "VERCEL": "1"}, username, password)
    assert no_owner.returncode == 2 and "직접 연결(LQ_NEON_DATABASE_URL_UNPOOLED)이 없습니다" in no_owner.stderr, no_owner
    assert password not in as_web.stdout + as_web.stderr + no_owner.stdout + no_owner.stderr
    assert state() == before
    saved = set_password(node, owner_env, username, password)
    assert saved.returncode == 0 and f"{username} 비밀번호를 저장했습니다" in saved.stdout, saved
    assert f"/admin/login을 열고 아이디 {username}, 비밀번호는 방금 정한 것으로 로그인합니다" in saved.stdout, saved.stdout
    assert password not in saved.stdout + saved.stderr
    assert query(f"""SELECT password_hash ~ '^p1\\.', password_set_at > now() - interval '1 minute', position('{password}' IN row_to_json(o)::text) = 0
                     FROM operator_accounts o WHERE username = '{username}'""") == "t|t|t"
    assert query(f"""SELECT actor_id IS NULL, action, reason FROM operator_account_audit
                     WHERE account_id = (SELECT account_id FROM operator_accounts WHERE username = '{username}') ORDER BY audit_id DESC LIMIT 1""") == \
        "t|password|DB 소유자의 비밀번호 명령"
    return password


def check_operator_login(request, query, node, owner_env, fixture_id):
    """`admin` from the migration to a verified sign-in, and the refusals around it. Returns admin's password, secret and cookie."""
    call = operator_call(request)
    # What scripts/apply-migrations.mjs --apply does after the migrations: `admin`, once.
    assert query("SELECT ensure_admin_operator()") in ("created", "exists") and query("SELECT ensure_admin_operator()") == "exists"
    admin = query("SELECT account_id FROM operator_accounts WHERE username = 'admin'")
    assert query(f"""SELECT has_password, enrolled, (SELECT string_agg(role, ',') FROM account_roles WHERE account_id = '{admin}'),
                            (SELECT reason FROM operator_role_audit WHERE account_id = '{admin}' AND actor_id IS NULL ORDER BY audit_id LIMIT 1)
                     FROM operator_accounts WHERE account_id = '{admin}'""") == "f|f|super_admin|최고관리자 admin 백필"
    # Without a password `admin` signs in with nothing: any password is 401, no session, no password stored. The failure is recorded.
    failures = lambda kind: int(query(f"SELECT count(*) FROM operator_auth_failures WHERE account_id = '{admin}' AND kind = '{kind}'"))
    for tried in ("short-7", secrets.token_urlsafe(18)):
        status, text, cookie, _ = call("POST", "/api/admin/session", value={"username": "admin", "password": tried})
        assert status == 401 and code_of((status, text)) == "LOGIN_FAILED" and not cookie, (status, text)
    assert failures("password") == 2 and query(f"SELECT has_password FROM operator_accounts WHERE account_id = '{admin}'") == "f"
    assert query(f"SELECT count(*) FROM operator_sessions WHERE account_id = '{admin}'") == "0"
    # The owner's command sets the password; then username and password open the operator site.
    password = check_password_command(query, node, owner_env)
    assert call("POST", "/api/admin/session", value={"username": "admin", "password": password}, origin="https://outside.invalid")[0] == 403
    status, text, cookie, headers = call("POST", "/api/admin/session", value={"username": "ADMIN ", "password": password})
    assert status == 200 and cookie, (status, text)
    session, mark = sorted(headers["set-cookie"].split("\n"), key=lambda line: line.startswith("__Host-lq-admin-browser="))
    assert all(part in session for part in ("Secure", "HttpOnly", "SameSite=lax", "Path=/")), "session cookie"
    assert all(part in mark for part in ("Secure", "HttpOnly", "SameSite=strict", "Path=/", "Max-Age=15552000")), "browser mark"
    raw = cookie.split("=", 1)[1]
    assert query(f"SELECT count(*) FROM operator_sessions WHERE account_id = '{admin}'") == "1"
    assert raw not in query("SELECT string_agg(row_to_json(s)::text, ' ') FROM operator_sessions s")
    # Username and password alone open the operator site: no authenticator step.
    home = call("GET", "/admin", cookie)[1]
    assert "대시보드" in home and 'href="/admin/accounts"' in home and "LocationQuest 운영" in home
    assert all(word not in home for word in ("내 기록", 'href="/ranking"', "game-map/index.html")), "participant header on the operator site"
    assert ">admin</p>" in home and "최고관리자" in home and "로그아웃" in home
    assert call("GET", "/admin/accounts", cookie)[0] == 200 and call("GET", "/api/admin/audit", cookie)[0] == 200
    status, _, _, headers = call("GET", "/admin/login?next=%2Fadmin%2Faccounts", cookie)
    assert status == 307 and headers["location"].endswith("/admin/accounts"), (status, headers.get("location"))
    # Signed out, the same password opens it again; another password does not.
    status, _, _, headers = call("POST", "/api/admin/session/end", cookie)
    assert status == 303 and headers["location"] == "/admin/login"
    assert call("GET", "/admin/visits?days=7", cookie)[0] == 307
    assert call("GET", "/api/admin/audit", cookie)[0] == 401
    cookie = sign_in(call, "admin", password)
    assert call("GET", "/admin/visits?days=7", cookie)[0] == 200
    assert code_of(call("POST", "/api/admin/session", value={"username": "admin", "password": password + "-other"})) == "LOGIN_FAILED"
    secret = new_secret()

    # The operator account is not a participant: no game session, no ranking row, no program.
    assert call("GET", "/api/me/record", cookie)[0] == 401 and call("DELETE", "/api/me", cookie)[0] == 401
    assert "admin" not in call("GET", "/api/rankings", cookie)[1]
    program = fixture_id("operator account is not a participant")
    query(f"INSERT INTO programs (program_id, open_join) VALUES ('{program}', true) ON CONFLICT DO NOTHING")
    assert call("POST", f"/api/admin/programs/{program}/participants", cookie, {"accountId": admin})[0] == 404
    assert query(f"SELECT count(*) FROM program_participations WHERE account_id = '{admin}'") == "0"
    assert query(f"SELECT count(*) FROM participant_web_identities WHERE account_id = '{admin}'") == "0"

    # Accounts made in the CMS: the operator types the first password. The same username twice, a bad name or a mismatch is refused.
    other = secrets.token_urlsafe(15)
    base = {"roles": ["quest_reviewer"], "password": other, "passwordAgain": other, "reason": "계정 시험"}
    assert code_of(call("POST", "/api/admin/accounts", cookie, {**base, "username": "admin"})) == "USERNAME_TAKEN"
    assert code_of(call("POST", "/api/admin/accounts", cookie, {**base, "username": "Bad Name"})) == "INVALID_USERNAME"
    assert code_of(call("POST", "/api/admin/accounts", cookie, {**base, "username": "limit-check", "passwordAgain": other + "x"})) == "PASSWORD_MISMATCH"
    assert code_of(call("POST", "/api/admin/accounts", cookie, {**base, "username": "limit-check", "roles": []})) == "INVALID_ROLES"
    limited = make_operator(call, cookie, "limit-check", ["quest_reviewer"], other)
    assert query(f"""SELECT o.has_password, o.enrolled, o.created_by = '{admin}', a.operator_role_version,
                            (SELECT string_agg(action, ',') FROM operator_account_audit WHERE account_id = o.account_id)
                     FROM operator_accounts o JOIN accounts a USING (account_id) WHERE o.username = 'limit-check'""") == "t|f|t|2|created"
    reviewer_secret = new_secret()
    reviewer = sign_in(call, "limit-check", other)
    assert call("GET", "/admin/submissions", reviewer)[0] == 200
    assert call("GET", "/admin/accounts", reviewer)[0] == 404
    assert call("POST", "/api/admin/accounts", reviewer, {**base, "username": "made-by-reviewer"})[0] == 403

    # Wrong passwords from browsers that never signed in: four tries in five minutes for one username (the sign-in above was the first),
    # then a refusal before any compare, even with the right password. The browser that signed in before still gets in (2026-12-25).
    mark, wrong = BROWSERS["limit-check"], "wrong-password-1"
    attempt = lambda cookie, password: call("POST", "/api/admin/session", cookie, {"username": "limit-check", "password": password})
    for _ in range(3):
        assert code_of(attempt("", wrong)) == "LOGIN_FAILED"
    altered = mark[:-2] + ("A" if mark[-2] != "A" else "B") + mark[-1]
    for stranger in ("", altered, BROWSERS["admin"]):  # No mark, an altered one, and one made for another username.
        answer = attempt(stranger, other)
        assert answer[0] == 429 and not answer[2] and code_of(answer) == "LOGIN_LIMITED" and answer[3].get("retry-after") == "300", answer[:2]
    assert query(f"SELECT string_agg(kind || ' ' || n, ',' ORDER BY kind) FROM (SELECT kind, count(*) n FROM operator_auth_failures "
                 f"WHERE account_id = '{limited}' GROUP BY kind) k") == "limited 1,password 3"
    assert attempt(mark, other)[0] == 200, "someone else's wrong passwords shut the owner out"
    # Two five-minute windows back to back leave the database's ten with tries for the known browser.
    next_window = "UPDATE request_counts SET ends_at = clock_timestamp() WHERE ends_at > clock_timestamp() AND ends_at < clock_timestamp() + interval '301 seconds'"
    query(f"UPDATE operator_accounts SET login_attempts = 0 WHERE account_id = '{limited}'")
    tried = 4
    for _ in range(2):
        query(next_window)
        assert [code_of(attempt("", wrong)) for _ in range(5)] == ["LOGIN_FAILED"] * 4 + ["LOGIN_LIMITED"]
        tried += 4
    assert attempt(mark, other)[0] == 200
    # Twenty in an hour, however many windows pass. The known browser is counted apart.
    while tried < 20:
        query(next_window)
        assert code_of(attempt("", wrong)) == "LOGIN_FAILED", tried
        query(f"UPDATE operator_accounts SET login_attempts = 0 WHERE account_id = '{limited}'")
        tried += 1
    query(next_window)
    answer = attempt("", other)
    assert answer[0] == 429 and code_of(answer) == "TOO_MANY_REQUESTS" and answer[3].get("retry-after") == "3600", answer[:2]
    assert attempt(mark, other)[0] == 200
    # A known browser is limited too: ten in five minutes, the eleventh refused with the right password.
    for _ in range(10):
        assert code_of(attempt(mark, wrong)) == "LOGIN_FAILED"
    answer = attempt(mark, other)
    assert answer[0] == 429 and not answer[2] and code_of(answer) == "LOGIN_LIMITED", answer[:2]
    query(f"UPDATE operator_accounts SET login_window = clock_timestamp() - interval '6 minutes' WHERE account_id = '{limited}'")
    assert attempt(mark, other)[0] == 200

    # The owner's command replaces another operator's password and closes their sign-ins.
    replaced = secrets.token_urlsafe(15)
    run = set_password(node, owner_env, "limit-check", replaced)
    assert run.returncode == 0 and "운영 로그인 5개를 닫았습니다" in run.stdout and replaced not in run.stdout, run.stdout
    assert call("GET", "/admin/submissions", reviewer)[0] == 307
    assert code_of(attempt(mark, other)) == "LOGIN_FAILED"
    reviewer = sign_in(call, "limit-check", replaced)

    # Signing out deletes the session; the old cookie opens nothing.
    status, _, _, headers = call("POST", "/api/admin/session/end", cookie)
    assert status == 303 and headers["location"] == "/admin/login" and "__Host-lq-admin=;" in headers["set-cookie"], headers
    assert query(f"SELECT count(*) FROM operator_sessions WHERE account_id = '{admin}'") == "0"
    assert call("GET", "/admin", cookie)[0] == 307 and call("GET", "/api/admin/audit", cookie)[0] == 401
    # The next day: the password alone.
    cookie = sign_in(call, "admin", password)
    assert call("GET", "/admin/audit?kind=account", cookie)[0] == 200
    listed = call("GET", "/admin/audit?kind=account", cookie)[1]
    assert "limit-check" in listed and "계정 만듦" in listed and "비밀번호 정함" in listed, listed[:400]
    # A participant's sign-in opens no operator page.
    status, _, _, headers = call("GET", "/admin", "__Host-lq-session=" + "A" * 43)
    assert status == 307 and headers["location"].endswith("/admin/login")
    print("운영자 계정: admin 백필 확인, 비밀번호 없는 admin은 아무 비밀번호나 401이고 세션·저장된 비밀번호 없음과 실패 기록, "
          "비밀번호 명령으로 정한 뒤 로그인해 대시보드(참가자 머리말 없음), 로그아웃 뒤 같은 비밀번호 재로그인·다른 비밀번호 거절, "
          "비밀번호 명령의 인수·짧은 비밀번호·확인 불일치·없는 아이디 거절과 해시만 저장·출력에 비밀번호 없음·로그인 종료, 운영자 계정의 참가자 API·순위·참가 등록 거절, "
          "CMS 계정 만들기와 같은 아이디·잘못된 아이디·확인 불일치 거절, 처음 보는 브라우저의 틀린 비밀번호 4번 뒤 맞는 비밀번호 429와 로그인한 적이 있는 브라우저의 로그인, 고친 표시와 다른 아이디의 표시 거절, 시간당 20번, 비밀번호 명령의 교체와 로그인 종료, "
          "로그아웃과 다시 로그인을 확인했습니다.")
    return {"account": admin, "password": password, "secret": secret, "cookie": cookie, "username": "admin",
            "reviewer": {"account": limited, "password": replaced, "secret": reviewer_secret, "cookie": reviewer, "username": "limit-check"}}


if __name__ == "__main__":
    os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    check_operator_migration()
