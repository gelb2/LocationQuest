"""Open the public pages again and again without a session and count what reaches the database."""
import json

from check_runtime_roles import WEB_ROLE
from check_web_oidc import HOST


def check_visitor_reads(request, query, origin, operator_cookie):
    run, version = query("""SELECT run_id, distribution_version FROM course_runs JOIN programs USING (program_id)
                            WHERE open_join AND paused_at IS NULL ORDER BY run_id LIMIT 1""").split("|")
    pages = ("/", "/ranking", "/runs/" + run, "/api/rankings", "/api/me/next", "/api/me/places")
    visit = lambda: [request("GET", page, Host=HOST) for page in pages]
    assert all(answer[0] == 200 for answer in visit())
    began = query("SELECT clock_timestamp()")
    for _ in range(10):
        assert all(answer[0] == 200 for answer in visit())
    reached = f"SELECT count(*) FROM pg_stat_activity WHERE usename = '{WEB_ROLE}' AND query_start > '{began}'"
    assert query(reached) == "0", "A visitor without a session woke the database"
    assert request("GET", "/api/health")[0] == 200 and int(query(reached)) > 0

    def switch(paused, expected):
        status, _, body = request("PATCH", f"/api/admin/quest-courses/{run}/availability", Origin=origin, Cookie=operator_cookie,
                                  body=json.dumps({"paused": paused, "version": expected, "reason": "공사"}), **{"Content-Type": "application/json"})
        assert status == 200, body
        return run in request("GET", "/", Host=HOST)[2]

    assert not switch(True, int(version)) and switch(False, int(version) + 1)
    print("세션 없는 방문자가 공개 화면 6개를 10번씩 다시 여는 동안 DB 조회는 0건이었습니다. 코스를 멈추거나 다시 열면 바로 바뀌었습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
