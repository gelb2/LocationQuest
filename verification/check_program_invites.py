"""Program invite codes as OPERATOR-SECURITY-CANON.md#초대-코드 describes them: a super administrator makes a code shown once and
stored as a keyed hash only, participants join with it until it expires, runs out or is revoked, the last use goes to one person,
and wrong codes stop after ten in an hour."""
from concurrent.futures import ThreadPoolExecutor
import json
import uuid

from check_web_oidc import HOST, ORIGIN


def check_program_invites(request, query, origin, cookie, fixture_id):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    program, run = fixture_id("invite program"), fixture_id("invite run")
    query(f"""INSERT INTO programs (program_id, name, created_by, created_at) VALUES ('{program}', '초대 시험 프로그램', '{player}', clock_timestamp());
              INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
              INSERT INTO course_slots VALUES ('{run}', 1, md5('definition market')::uuid);""")
    invites = f"/api/admin/programs/{program}/invites"

    def admin(method, path, data):
        status, _, body = request(method, path, body=json.dumps(data), Origin=origin, Cookie=cookie, **{"Content-Type": "application/json"})
        return status, json.loads(body)

    def make(uses=2, hours=24, key=None):
        expires = query(f"SELECT to_char((clock_timestamp() + interval '{hours} hours') AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD\"T\"HH24:MI:SS\"+09:00\"')")
        return admin("POST", invites, {"id": key or str(uuid.uuid4()), "maxUses": uses, "expiresAt": expires})

    # Visitors at the web origin, each with their own anonymous account once a code lets them in.
    def visitor():
        return {"cookie": ""}

    def join(person, code, site=ORIGIN):
        status, headers, body = request("POST", "/api/programs/join", body=json.dumps({"code": code}), header_pairs=True,
                                        Host=HOST, Origin=site, Cookie=person["cookie"], **{"Content-Type": "application/json"})
        fresh = next((v.split(";", 1)[0] for k, v in headers if k.lower() == "set-cookie" and v.startswith("__Host-lq-session=")), "")
        if fresh:
            person["cookie"] = fresh
        return status, json.loads(body)

    assert make()[0] == 403
    assert request("GET", "/admin/programs", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
    try:
        assert make(uses=0)[1]["code"] == "INVALID_INVITE"
        assert make(hours=24 * 31)[1]["code"] == "INVALID_INVITE"
        assert admin("POST", f"/api/admin/programs/{uuid.uuid4()}/invites", {"id": str(uuid.uuid4()), "maxUses": 1, "expiresAt": "2099-01-01T00:00:00+09:00"})[0] in (400, 404)
        key = str(uuid.uuid4())
        status, made = make(uses=2, key=key)
        assert status == 201 and len(made["code"]) == 11 and made["code"][5] == "-", made
        code = made["code"]
        assert make(uses=2, key=key)[1]["code"] == "INVITE_CHANGED"
        # Only the keyed hash is stored; the code is nowhere in the database.
        assert query(f"SELECT count(*) FROM program_invites WHERE program_id = '{program}' AND encode(code_digest, 'hex') <> encode(sha256('{code.replace('-', '')}'::bytea), 'hex')") == "1"
        assert query(f"SELECT count(*) FROM program_invites WHERE position('{code.replace('-', '')}' IN program_invites::text) > 0") == "0"
        html = request("GET", "/admin/programs", Cookie=cookie)[2]
        assert "초대 코드 만들기" in html and "0/2명" in html and code not in html

        # A visitor without a session: a wrong code makes no account; a right one makes one and joins.
        before = query("SELECT count(*) FROM accounts")
        stranger = visitor()
        assert join(stranger, "ZZZZZ-ZZZZZ") == (404, {"code": "INVITE_NOT_FOUND"})
        assert join(stranger, "not a code") == (400, {"code": "INVALID_INVITE_CODE"})
        assert query("SELECT count(*) FROM accounts") == before and stranger["cookie"] == ""
        assert join(stranger, code, site="https://outside.invalid")[0] == 403
        first = visitor()
        status, joined = join(first, code.lower().replace("-", " "))
        assert status == 201 and joined["outcome"] == "joined" and joined["programId"] == program and joined["runId"] == run, joined
        assert join(first, code) == (200, {"outcome": "existing", "programId": program, "runId": run})
        assert query(f"SELECT used_count FROM program_invites WHERE program_id = '{program}'") == "1"
        # Two people at once for the last use: one joins.
        second, third = visitor(), visitor()
        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(lambda person: join(person, code), (second, third)))
        assert sorted(status for status, _ in results) == [201, 409], results
        assert {answer.get("code") for _, answer in results} == {None, "INVITE_USED_UP"}
        assert query(f"SELECT used_count, max_uses FROM program_invites WHERE program_id = '{program}'") == "2|2"
        assert query(f"""SELECT count(*) FROM program_invite_redemptions redemption JOIN program_participations participant USING (participation_id)
                         WHERE participant.program_id = '{program}'""") == "2"
        # Expired and revoked codes, and ten wrong codes in an hour.
        expired = make(uses=5)[1]["code"]
        query(f"UPDATE program_invites SET expires_at = clock_timestamp() - interval '1 second', created_at = created_at - interval '1 day' WHERE program_id = '{program}' AND used_count = 0")
        assert join(visitor(), expired) == (410, {"code": "INVITE_EXPIRED"})
        revoked_key = str(uuid.uuid4())
        revoked = make(uses=5, key=revoked_key)[1]["code"]
        assert admin("DELETE", f"{invites}/{revoked_key}", {"reason": " "})[1]["code"] == "INVALID_REASON"
        assert admin("DELETE", f"{invites}/{revoked_key}", {"reason": "잘못 보냄"}) == (200, {"outcome": "revoked"})
        assert join(visitor(), revoked) == (410, {"code": "INVITE_REVOKED"})
        # Someone already in the program is sent back to it whatever the code's state.
        assert join(first, revoked)[1]["outcome"] == "existing"
        guesser = first
        for index in range(10):
            assert join(guesser, f"ZZZZZ-ZZZ{index:02d}")[0] == 404
        assert join(guesser, code)[1]["code"] == "INVITE_ATTEMPTS"
        # The join page is rendered for each request, so its script carries the nonce of the response.
        status, headers, page = request("GET", "/account/join", Host=HOST)
        policy = {key.lower(): value for key, value in headers.items()}.get("content-security-policy", "")
        assert status == 200 and "참가 코드" in page and "'nonce-" in policy and 'nonce="' in page, (status, policy)
        html = request("GET", "/admin/programs", Cookie=cookie)[2]
        assert "2/2명" in html and "취소함" in html and "만료" in html
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'super_admin'")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print("초대 코드: 키 해시만 저장, 같은 요청 번호 재사용 거절, 틀린 코드에 계정을 만들지 않음, 맞는 코드로 익명 참가와 코스 안내, 같은 계정 재사용 시 기존 참가, "
          "남은 1자리에 동시 2명 중 1명만 참가, 만료·취소 코드 거절, 틀린 코드 10번 뒤 차단을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
