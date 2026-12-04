"""Exercise signed OIDC responses from a disposable TLS issuer."""
from contextlib import contextmanager
from http.client import HTTPSConnection
import json
from pathlib import Path
import select
from secrets import token_hex, token_urlsafe
import ssl
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import parse_qsl, urlencode, urlsplit

from check_participant_evidence import (approve_private_photo, check_transferred_evidence,
                                        create_privacy_course, submit_participant_photo)

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = "https://preview.example"
HOST = urlsplit(ORIGIN).hostname
CALLBACK = ORIGIN + "/api/session/callback"


@contextmanager
def disposable_web_issuer():
    with TemporaryDirectory(prefix="lq-oidc-fixture-") as folder:
        key, cert = [str(Path(folder) / name) for name in ("key.pem", "cert.pem")]
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-keyout", key, "-out", cert,
             "-nodes", "-days", "1", "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=10, check=True,
        )
        secret, client = token_hex(32), "lq-preview-fixture"
        fixture = subprocess.Popen(
            ["node", "verification/oidc-fixture.mjs", key, cert, CALLBACK, client, secret],
            cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
        )
        try:
            assert select.select([fixture.stdout], [], [], 6)[0], "OIDC fixture did not listen"
            port = int(fixture.stdout.readline().strip())
            issuer = f"https://127.0.0.1:{port}"
            context = ssl.create_default_context(cafile=cert)

            def request(path):
                client = HTTPSConnection("127.0.0.1", port, context=context, timeout=4)
                try:
                    client.request("GET", path)
                    response = client.getresponse()
                    return response.status, response.getheaders(), response.read()
                finally:
                    client.close()

            yield {
                "settings": {
                    "LOCATIONQUEST_WEB_ORIGIN": ORIGIN, "LOCATIONQUEST_OIDC_ISSUER": issuer,
                    "LOCATIONQUEST_OIDC_CLIENT_ID": client, "LOCATIONQUEST_OIDC_CLIENT_SECRET": secret,
                    "LOCATIONQUEST_OIDC_COOKIE_KEY": token_urlsafe(32),
                    "LOCATIONQUEST_OPERATOR_OIDC_ACR": "urn:locationquest:fixture:mfa",
                    "NODE_EXTRA_CA_CERTS": cert,
                },
                "request": request,
            }
        finally:
            fixture.terminate()
            try:
                fixture.wait(timeout=4)
            except subprocess.TimeoutExpired:
                fixture.kill()
                fixture.wait(timeout=3)


def check_web_oidc(request, query, course, fixture, logs, local_origin, local_cookie, image, inspect, writes):
    def call(method, path, cookie="", **extra):
        return request(method, path, header_pairs=True, **{"Host": HOST, "Cookie": cookie, **extra})

    def header(values, name):
        return next(value for label, value in values if label.lower() == name)

    def begin(operator=False, next_path=None):
        path = "/api/session/start?mode=operator" if operator else "/api/session/start"
        if next_path:
            path += "?" + urlencode({"next": next_path})
        status, headers, _ = call("POST", path, Origin=ORIGIN)
        assert status == 303
        sealed = header(headers, "set-cookie")
        assert sealed.startswith("__Host-lq-signin=")
        assert "HttpOnly" in sealed and "Secure" in sealed and "SameSite=lax" in sealed
        provider = urlsplit(header(headers, "location"))
        params = dict(parse_qsl(provider.query))
        assert provider.scheme == "https" and provider.path == "/authorize"
        assert params["redirect_uri"] == CALLBACK and params["code_challenge_method"] == "S256"
        assert params["state"] not in sealed and params["nonce"] not in sealed
        assert "code_verifier" not in params
        if operator:
            assert params["acr_values"] == fixture["settings"]["LOCATIONQUEST_OPERATOR_OIDC_ACR"] and params["max_age"] == "0"
        return sealed.split(";", 1)[0], params

    def authorize(params, decision):
        status, headers, _ = fixture["request"]("/authorize?" + urlencode({**params, "fixture": decision}))
        assert status == 303
        target = urlsplit(header(headers, "location"))
        assert target.netloc == HOST
        return target.path + "?" + target.query

    def finish(path, pending):
        response = call("GET", path, pending)
        assert response[0] == 200
        assert "no-store" in header(response[1], "cache-control")
        assert "no-referrer" in header(response[1], "referrer-policy")
        assert fixture["settings"]["LOCATIONQUEST_OIDC_CLIENT_SECRET"] not in response[2]
        assert "fixture-access-ignored" not in response[2]
        return response[1], response[2]

    def session_cookie(headers):
        cookie = next(value for key, value in headers if key.lower() == "set-cookie"
                      and value.startswith("__Host-lq-session="))
        assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=lax" in cookie
        return cookie.split(";", 1)[0]

    def sign_in():
        challenge, setup = begin()
        entries, body = finish(authorize(setup, "valid"), challenge)
        assert "?signin=" not in body
        return session_cookie(entries)

    def offers(cookie=""):
        return call("GET", "/api/runs/" + course + "/quests", cookie)[0]

    assert call("POST", "/api/session/start", Origin="https://outside.invalid")[0] == 403
    assert call("POST", "/api/session/start", Origin=ORIGIN, Host="outside.invalid")[0] == 403
    assert offers() == 401
    assert "로그인" in call("GET", "/")[2]
    assert query("SELECT count(*) FROM participant_web_sessions") == "0"

    earlier_exchanges = json.loads(fixture["request"]("/proof")[2])["exchange"]
    pending, params = begin()
    full_callback = authorize(params, "valid")
    wrong_state = full_callback.replace(params["state"], "changed-state")
    assert "?signin=retry" in finish(wrong_state, pending)[1]
    assert "?signin=retry" in finish(full_callback, "__Host-lq-signin=altered")[1]
    assert json.loads(fixture["request"]("/proof")[2])["exchange"] == earlier_exchanges
    headers, html = finish(full_callback, pending)
    assert "?signin=" not in html, json.loads(fixture["request"]("/proof")[2])
    live_cookie = session_cookie(headers)
    raw = live_cookie.split("=", 1)[1]
    assert query("SELECT count(*) FROM participant_web_sessions") == "1"

    issuer = fixture["settings"]["LOCATIONQUEST_OIDC_ISSUER"]
    player = query(f"SELECT bootstrap_operator('{issuer}', 'enrolled-player', '격리 운영 시험')")
    account_path = "/api/admin/accounts/" + player + "/roles"
    assert call("GET", account_path, live_cookie)[0] == 403
    assert call("GET", "/admin/accounts", live_cookie)[0] == 404
    assert call("GET", "/api/admin/place-submissions", live_cookie)[0] == 403
    assert call("POST", "/api/place-submissions", live_cookie, Origin=ORIGIN, body=json.dumps({"publishReason": "시험"}),
                **{"Content-Type": "application/json"})[0] == 403

    for decision in ("wrong-acr", "missing-auth-time", "old-auth-time"):
        challenge, setup = begin(operator=True)
        entries, body = finish(authorize(setup, decision), challenge)
        assert '/admin?signin=retry' in body
        assert not any(name.lower() == "set-cookie" and value.startswith("__Host-lq-session=") for name, value in entries)

    challenge, setup = begin(operator=True)
    entries, body = finish(authorize(setup, "valid"), challenge)
    assert 'url=/admin' in body
    operator_cookie = session_cookie(entries)
    assert "최고관리자" in call("GET", "/admin", operator_cookie)[2]
    status, entries, body = call("GET", account_path, operator_cookie)
    assert status == 200 and json.loads(body)["version"] == 2
    assert "no-store" in header(entries, "cache-control") and "frame-ancestors 'none'" in header(entries, "content-security-policy")

    def patch(target, role, granted, version, expected):
        path = "/api/admin/accounts/" + target + "/roles"
        response = call("PATCH", path, operator_cookie, Origin=ORIGIN,
                        body=json.dumps({"role": role, "granted": granted, "version": version, "reason": "시험 권한 변경"}),
                        **{"Content-Type": "application/json"})
        assert response[0] == expected, response[2]
        return json.loads(response[2])

    assert patch(player, "super_admin", False, 2, 409)["code"] == "LAST_SUPER_ADMIN"
    visitor = query("SELECT md5('visitor')::uuid")
    assert patch(visitor, "quest_editor", True, 1, 200)["outcome"] == "changed"
    assert patch(visitor, "quest_editor", False, 1, 409)["code"] == "ROLE_VERSION_CHANGED"
    assert patch(visitor, "quest_editor", True, 2, 200)["outcome"] == "unchanged"
    assert patch(visitor, "quest_editor", False, 2, 200)["outcome"] == "changed"
    assert query(f"SELECT count(*) FROM operator_role_audit WHERE account_id = '{visitor}'") == "2"
    query("UPDATE participant_web_sessions SET operator_authenticated_at = statement_timestamp() - interval '31 minutes' "
          "WHERE operator_authenticated_at IS NOT NULL")
    assert call("GET", account_path, operator_cookie)[0] == 403 and offers(operator_cookie) == 200
    assert call("POST", "/api/session/end", operator_cookie, Origin=ORIGIN)[0] == 303
    assert query("SELECT count(*) FROM participant_web_sessions") == "1"
    assert raw not in query("SELECT row_to_json(s) FROM participant_web_sessions s")
    assert offers(live_cookie) == 200
    assert 'href="/runs/' + course + '"' in call("GET", "/", live_cookie)[2]
    replay_headers, replay_body = finish(full_callback, pending + "; " + live_cookie)
    assert "?signin=retry" in replay_body
    assert not any(name.lower() == "set-cookie" and value.startswith("__Host-lq-session=")
                   for name, value in replay_headers)
    assert offers(live_cookie) == 200
    for mode in ("signature", "nonce", "deny", "unlinked"):
        different, setup = begin()
        _, failure = finish(authorize(setup, mode), different)
        assert ('?signin=unlinked' if mode == "unlinked" else '?signin=retry') in failure
    assert query("SELECT count(*) FROM participant_web_sessions") == "1"
    for wanted, landed in (("/runs/" + course, "/runs/" + course), ("https://outside.invalid/", "/"), ("//outside.invalid", "/")):
        challenge, setup = begin(next_path=wanted)
        entries, body = finish(authorize(setup, "valid"), challenge)
        assert f'content="0;url={landed}"' in body
        assert call("POST", "/api/session/end", session_cookie(entries), Origin=ORIGIN)[0] == 303
    status, entries, _ = call("GET", "/runs/" + course)
    assert status == 307 and header(entries, "location").endswith("/?next=%2Fruns%2F" + course)
    second_cookie = sign_in()
    assert live_cookie != second_cookie and offers(second_cookie) == 200
    assert query("SELECT count(*) FROM participant_web_sessions") == "2"
    assert call("POST", "/api/session/end", live_cookie, Origin="https://outside.invalid")[0] == 403
    assert call("POST", "/api/session/end", live_cookie, Origin=ORIGIN)[0] == 303
    assert offers(live_cookie) == 401 and offers(second_cookie) == 200
    assert query("SELECT count(*) FROM participant_web_sessions") == "1"

    privacy_run = create_privacy_course(query, player, visitor)
    old_photo = submit_participant_photo(call, query, privacy_run, second_cookie, ORIGIN, image, inspect, writes)
    award = approve_private_photo(request, query, local_origin, local_cookie, old_photo["receipt"])
    assert call("POST", "/api/rewards/" + award + "/claim", second_cookie, Origin=ORIGIN)[0] == 201

    query(f"""BEGIN;
              DELETE FROM participant_web_identities WHERE issuer = '{issuer}' AND subject = 'enrolled-player';
              INSERT INTO participant_web_identities (issuer, subject, account_id)
              VALUES ('{issuer}', 'enrolled-player', md5('visitor')::uuid);
              COMMIT;""")
    assert offers(second_cookie) == 401
    transferred = sign_in()
    assert offers(transferred) == 200
    assert query("SELECT account_id = md5('visitor')::uuid FROM participant_web_sessions") == "t"
    other_offer = call("POST", "/api/runs/" + privacy_run + "/quests", transferred, Origin=ORIGIN,
                       body=json.dumps({"offerToken": old_photo["offerToken"]}),
                       **{"Content-Type": "application/json", "Idempotency-Key": "foreign-offer"})
    assert other_offer[0] == 409 and json.loads(other_offer[2])["code"] == "OFFER_CHANGED"
    new_photo = submit_participant_photo(call, query, privacy_run, transferred, ORIGIN, image, inspect, writes)
    check_transferred_evidence(call, request, ORIGIN, local_cookie, transferred, second_cookie, old_photo, new_photo, award, image)
    query(f"DELETE FROM participant_web_identities WHERE issuer = '{issuer}' AND subject = 'enrolled-player'")
    assert offers(transferred) == 401
    assert query("SELECT count(*) FROM participant_web_sessions") == "0"
    for path in logs:
        contents = path.read_text()
        protected = {"first cookie": raw, "challenge cookie": pending.split("=", 1)[1],
                     "second cookie": second_cookie.split("=", 1)[1], "transferred cookie": transferred.split("=", 1)[1],
                     "offer token": old_photo["offerToken"], "photo hash": old_photo["digest"], **params}
        for label, value in protected.items():
            if len(value) >= 24 and not value.startswith("https://"):
                assert value not in contents, f"{path.name}: leaked {label}"
    print("HTTPS OIDC 서명·PKCE·nonce, 승인 재전송의 세션 보존, 개별 로그아웃과 계정 재연결을 확인했습니다.")
    print("운영 추가 인증의 ACR·시각·만료, 계정 역할 변경과 감사, 마지막 최고관리자·오래된 권한 판본 차단을 확인했습니다.")
