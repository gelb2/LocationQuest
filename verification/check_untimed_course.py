"""Take a mission of the course without a time limit: no countdown, no end, and the next mission waits for a photo."""
import json
from pathlib import Path

from check_web_oidc import HOST, ORIGIN

AREA = json.loads((Path(__file__).resolve().parent.parent / "db/places/namhansanseong.json").read_text())
NO_LIMIT = 2147483647


def check_untimed_course(request, query):
    assert AREA["course"]["timeLimit"] is False
    run = AREA["course"]["runId"]
    quests = "/api/runs/" + run + "/quests"

    def call(method, path, body=None, cookie="", key=""):
        headers = {"Host": HOST, "Origin": ORIGIN, "Cookie": cookie, "Content-Type": "application/json"}
        status, answer, text = request(method, path, body=None if body is None else json.dumps(body), header_pairs=True,
                                       **headers, **({"Idempotency-Key": key} if key else {}))
        return status, text, answer

    seconds = f"SELECT DISTINCT duration_seconds FROM course_slots JOIN quest_definitions USING (definition_id) WHERE run_id = '{run}'"
    assert query(seconds) == str(NO_LIMIT)
    answer = call("POST", "/api/programs/" + AREA["program"]["id"] + "/join", {})[2]
    cookie = next(value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie")
    offer = json.loads(call("GET", quests, cookie=cookie)[1])["offer"]
    assert offer["durationSeconds"] == NO_LIMIT and offer["place"] == AREA["places"][0]["name"]
    course = call("GET", "/runs/" + run, cookie=cookie)[1]
    assert "제한 시간 없음" in course and "제한 시간 안에" not in course

    status, accepted, _ = call("POST", quests, {"offerToken": offer["offerToken"]}, cookie, "untimed-1")
    issue = json.loads(accepted)["quest"]["issueId"]
    assert status == 201
    assert query(f"SELECT deadline_at - started_at = interval '{NO_LIMIT} seconds' FROM quest_issues WHERE issue_id = '{issue}'") == "t"
    page = call("GET", "/quests/" + issue, cookie=cookie)[1]
    assert "<strong>없음</strong>" in page and "남은 시간" not in page and "마감 임박" not in page
    assert json.loads(call("POST", f"/api/quests/{issue}/expire", cookie=cookie)[1])["state"] == "issued"
    current = json.loads(call("GET", quests, cookie=cookie)[1])
    assert current["outcome"] == "open" and current["issueId"] == issue, "the next mission waits for a photo"
    home = call("GET", "/", cookie=cookie)[1]
    assert "<strong>없음</strong>" in home and "남은 시간" not in home
    print("제한 시간이 없는 남한산성 코스의 미션은 마감 확인 뒤에도 진행 중이었고, 제안·미션·첫 화면에 남은 시간 대신 `제한 시간 없음`을 보였습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
