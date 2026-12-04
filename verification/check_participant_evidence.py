"""Submit real fixture bytes and verify the participant account boundary."""
import hashlib
import json


def create_privacy_course(query, player, visitor):
    program, run = query("SELECT md5('evidence privacy program')::uuid, md5('evidence privacy run')::uuid").split("|")
    query(f"""
      INSERT INTO programs (program_id) VALUES ('{program}');
      INSERT INTO program_participations (program_id, account_id) VALUES ('{program}', '{player}'), ('{program}', '{visitor}');
      INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
      INSERT INTO course_slots (run_id, position, definition_id) VALUES ('{run}', 1, md5('definition market')::uuid);
    """)
    return run


def submit_participant_photo(call, query, run, cookie, origin, image, inspect, writes):
    def action(path, key, data=None):
        return call("POST", path, cookie, Origin=origin, **{"Idempotency-Key": key, "Content-Type": "application/json"},
                    body=json.dumps(data) if data is not None else None)

    path = "/api/runs/" + run + "/quests"
    status, _, offered = call("GET", path, cookie)
    assert status == 200 and json.loads(offered)["outcome"] == "offer", (status, offered)
    token = json.loads(offered)["offer"]["offerToken"]
    status, _, response = action(path, "privacy-accept", {"offerToken": token})
    assert status == 201, response
    issue = json.loads(response)["quest"]["issueId"]
    quest = "/api/quests/" + issue
    status, _, raw_capture = action(quest + "/capture-sessions", "privacy-capture")
    assert status == 201, raw_capture
    unused = json.loads(raw_capture)
    assert call("PUT", unused["uploadPath"], cookie, Origin=origin, body=image + b"earlier")[0] == 204
    status, _, body = call("PUT", unused["uploadPath"], cookie, Origin=origin, body=image)
    assert status == 409 and json.loads(body)["code"] == "OBJECT_ALREADY_UPLOADED"
    discard = quest + "/capture-sessions/" + unused["sessionId"]
    assert call("DELETE", discard, cookie, Origin="https://outside.invalid")[0] == 403
    assert [call("DELETE", discard, cookie, Origin=origin)[0] for _ in range(2)] == [204, 204]
    assert json.loads(call("PUT", unused["uploadPath"], cookie, Origin=origin, body=image)[2])["code"] == "CAPTURE_EXPIRED"
    status, _, raw_capture = action(quest + "/capture-sessions", "privacy-recapture")
    assert status == 201, raw_capture
    capture = json.loads(raw_capture)
    upload = call("PUT", capture["uploadPath"], cookie, Origin=origin, body=image, **{"Content-Type": "image/jpeg"})
    assert upload[0] == 204, upload[2]
    payload = {"sessionId": capture["sessionId"]}
    status, _, receipt = action(quest + "/submissions", "privacy-submit", payload)
    assert status == 201, receipt
    before = writes()
    again = action(quest + "/submissions", "privacy-submit", payload)
    assert (again[0], again[2]) == (200, receipt)
    assert writes() == before
    assert call("DELETE", quest + "/capture-sessions/" + capture["sessionId"], cookie, Origin=origin)[0] == 204
    assert query(f"SELECT state FROM capture_sessions WHERE capture_session_id = '{capture['sessionId']}'") == "consumed"
    receipt_id = json.loads(receipt)["receiptId"]
    file_id, digest = query(f"SELECT file_id, encode(sha256, 'hex') FROM evidence_files WHERE submission_id = '{receipt_id}'").split("|")
    assert digest == hashlib.sha256(image).hexdigest() and digest not in receipt
    assert inspect() == {"ready": 1, "bad_file": 0, "retry": 0, "stale": 0}
    preview = "/api/evidence/" + file_id + "/preview"
    assert call("GET", preview, cookie, raw=True)[0] == 200
    status, _, view = call("GET", quest, cookie)
    assert status == 200 and json.loads(view)["latestReceiptAt"] and digest not in view
    return {"quest": quest, "capture": capture, "receipt": receipt_id, "preview": preview, "digest": digest,
            "offerToken": token}


def approve_private_photo(request, query, local_origin, local_cookie, submission):
    review = "/api/admin/submissions/" + submission + "/review"
    status, _, details = request("POST", review, Cookie=local_cookie, Origin=local_origin,
                                 body=json.dumps({"stateVersion": 2, "decision": "approved", "reason": "격리 사진 승인"}),
                                 **{"Content-Type": "application/json", "Idempotency-Key": "photo-privilege-review"})
    assert status == 201, details
    return query(f"SELECT award_id FROM test_reward_awards JOIN quest_submissions USING(issue_id) WHERE submission_id = '{submission}'")


def check_transferred_evidence(call, request, origin, local_cookie, new_cookie, old_cookie, old_photo, new_photo, award, image):
    for path in (old_photo["quest"], old_photo["preview"]):
        assert call("GET", path, old_cookie)[0] == 401
        status, _, body = call("GET", path, new_cookie)
        assert status == 404 and json.loads(body)["code"] == "NOT_FOUND"
    original = old_photo["capture"]["uploadPath"]
    assert call("GET", original, new_cookie)[0] == 405
    assert call("DELETE", original.removesuffix("/file"), new_cookie, Origin=origin)[0] == 404
    assert call("PUT", original, new_cookie, Origin=origin, body=image, **{"Content-Type": "image/jpeg"})[0] == 404
    submission = {"sessionId": old_photo["capture"]["sessionId"]}
    assert call("POST", old_photo["quest"] + "/submissions", new_cookie, Origin=origin, body=json.dumps(submission),
                **{"Content-Type": "application/json", "Idempotency-Key": "privacy-submit"})[0] == 404
    assert call("POST", "/api/rewards/" + award + "/claim", new_cookie, Origin=origin)[0] == 404
    assert new_photo["digest"] == old_photo["digest"] and new_photo["receipt"] != old_photo["receipt"]
    status, _, html = request("GET", "/admin/submissions/" + new_photo["receipt"], Cookie=local_cookie)
    assert status == 200 and "이 프로그램의 이전 제출에 같은 사진 파일이 있습니다." in html
    assert new_photo["digest"] not in html
    print("OIDC 계정 이동 뒤 이전 발급·사진·영수증·보상을 차단했습니다. 재전송은 같은 영수증, 다른 발급의 동일 사진은 심사 신호를 반환했습니다.")
