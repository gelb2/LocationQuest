"""Join without sign-up, return with a nickname, recover it, link SNS, and verify the first administrator."""
import base64
import hashlib
import hmac
import json
import re
import struct
import time
from urllib.parse import parse_qsl, urlencode, urlsplit

from check_web_oidc import HOST, ORIGIN


def totp(secret, step):
    digest = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[19] & 15
    return str((int.from_bytes(digest[offset:offset + 4], "big") & 0x7fffffff) % 1_000_000).zfill(6)


def check_anonymous_accounts(request, query, fixture_id, oidc, logs):
    program, closed, run = map(fixture_id, ("open program", "closed program", "open run"))
    query(f"""INSERT INTO programs (program_id, open_join) VALUES ('{program}', true), ('{closed}', false);
              INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
              INSERT INTO course_slots VALUES ('{run}', 1, md5('definition market')::uuid);""")

    def call(method, path, value=None, cookie="", origin=ORIGIN):
        status, headers, body = request(method, path, body=None if value is None else json.dumps(value), header_pairs=True,
                                        Host=HOST, Cookie=cookie, Origin=origin, **{"Content-Type": "application/json"})
        fresh = next((v.split(";", 1)[0] for k, v in headers if k.lower() == "set-cookie" and v.startswith("__Host-lq-session=")), "")
        return status, body, fresh, headers

    def expect(status, path, value, cookie=""):
        actual, body, fresh, _ = call("POST", path, value, cookie)
        assert actual == status, (path, actual, body)
        return json.loads(body), fresh

    def offers(cookie):
        return call("GET", "/api/runs/" + run + "/quests", cookie=cookie)[0]

    join, accounts = "/api/programs/" + program + "/join", "SELECT count(*) FROM accounts"
    assert "참가하기" in call("GET", "/")[1]
    assert call("POST", join, {}, origin="https://outside.invalid")[0] == 403
    before = int(query(accounts))
    _, guest = expect(200, join, {})
    assert guest and offers(guest) == 200 and int(query(accounts)) == before + 1
    assert not expect(200, join, {}, guest)[1] and int(query(accounts)) == before + 1
    expect(404, "/api/programs/" + closed + "/join", {}, guest)
    assert "참가하기" not in call("GET", "/", cookie=guest)[1]

    nickname, login, recover = "/api/session/nickname", "/api/session/login", "/api/session/recover"
    identity = {"nickname": "경안천Walker", "password": "river-walk-12"}
    expect(400, nickname, {**identity, "password": "short"}, guest)
    expect(400, nickname, {**identity, "nickname": "<b>"}, guest)
    code = expect(201, nickname, identity, guest)[0]["recoveryCode"]
    assert re.fullmatch(r"(?:[0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}", code)
    assert expect(409, nickname, identity, guest)[0]["code"] == "ALREADY_REGISTERED"
    _, other = expect(200, join, {})
    assert expect(409, nickname, {**identity, "nickname": "경안천walker"}, other)[0]["code"] == "NICKNAME_TAKEN"
    stored = query("SELECT row_to_json(c) FROM account_credentials c")
    assert identity["password"] not in stored and code not in stored

    assert call("POST", "/api/session/end", cookie=guest)[0] == 303 and offers(guest) == 401
    expect(401, login, {**identity, "password": "river-walk-13"})
    expect(401, login, {**identity, "nickname": "없는사람"})
    _, back = expect(200, login, {**identity, "nickname": "경안천walker"})
    assert offers(back) == 200
    for _ in range(10):
        expect(401, login, {**identity, "password": "wrong-password"})
    expect(401, login, identity)
    query("UPDATE account_credentials SET login_window = clock_timestamp() - interval '6 minutes'")
    expect(200, login, identity)

    expect(401, recover, {**identity, "recoveryCode": "00000-00000-00000-00000"})
    changed = {**identity, "password": "new-river-walk"}
    renewed, recovered = expect(200, recover, {**changed, "recoveryCode": code.lower().replace("-", " ")})
    assert renewed["recoveryCode"] != code and offers(recovered) == 200 and offers(back) == 401
    expect(401, recover, {**changed, "recoveryCode": code})
    expect(401, login, identity)

    def link(cookie, decision):
        status, _, _, headers = call("POST", "/api/session/start?mode=link", cookie=cookie)
        assert status == 303, status
        sealed = next(v for k, v in headers if k.lower() == "set-cookie" and "lq-signin" in v).split(";", 1)[0]
        params = dict(parse_qsl(urlsplit(next(v for k, v in headers if k.lower() == "location")).query))
        _, sent, _ = oidc["request"]("/authorize?" + urlencode({**params, "fixture": decision}))
        back_to = urlsplit(next(v for k, v in sent if k.lower() == "location"))
        return call("GET", back_to.path + "?" + back_to.query, cookie=sealed + "; " + cookie)[1]

    assert call("POST", "/api/session/start?mode=link")[0] == 401
    assert "sns=linked" in link(recovered, "unlinked") and "sns=linked" in link(recovered, "unlinked")
    assert "sns=taken" in link(other, "unlinked")
    account = query("SELECT account_id FROM account_credentials")
    assert query(f"SELECT cardinality(sns_ids), sns_ids[1] LIKE '%:%' FROM accounts WHERE account_id = '{account}'") == "1|t"

    operator = "/api/session/operator"
    secret = base64.b32encode(hashlib.sha256(b"fixture").digest()[:20]).decode()
    now = int(time.time()) // 30
    expect(403, operator, {"code": totp(secret, now), "secret": secret}, recovered)
    query("SELECT grant_first_super_admin('경안천WALKER', '첫 관리자 시험')")
    enrollment = query("SELECT issue_operator_enrollment_by_owner('경안천WALKER', '첫 관리자 시험')")
    assert "인증 앱 코드" in call("GET", "/admin", cookie=recovered)[1]
    assert call("GET", "/admin/accounts", cookie=recovered)[0] == 404
    expect(401, operator, {"code": totp(secret, now - 9), "secret": secret}, recovered)
    now = int(time.time()) // 30
    expect(200, operator, {"code": totp(secret, now), "secret": secret, "enrollmentCode": enrollment}, recovered)
    assert "최고관리자" in call("GET", "/admin", cookie=recovered)[1]
    assert call("GET", "/admin/accounts?account=" + urlencode({"": "경안천Walker"})[1:], cookie=recovered)[0] == 200
    _, second = expect(200, login, changed)
    assert call("GET", "/admin/accounts", cookie=second)[0] == 404
    expect(401, operator, {"code": totp(secret, now)}, second)
    expect(409, operator, {"code": totp(secret, int(time.time()) // 30), "secret": secret}, second)
    query("UPDATE account_credentials SET totp_step = 0")
    expect(200, operator, {"code": totp(secret, int(time.time()) // 30)}, second)
    assert call("GET", "/admin/accounts", cookie=second)[0] == 200

    for path in logs:
        contents = path.read_text()
        for value in (changed["password"], code, renewed["recoveryCode"], secret, enrollment, guest.split("=", 1)[1]):
            assert value not in contents, path.name
    query(f"""DELETE FROM account_roles WHERE account_id = '{account}';
              DELETE FROM participant_web_sessions;
              DELETE FROM participant_web_identities WHERE issuer <> 'anonymous' AND account_id = '{account}'""")
    print("가입 화면 없는 참가, 닉네임 등록과 로그인, 시도 제한, 복구코드, SNS ID 배열, 최고관리자 인증 앱 확인을 실행했습니다.")
