"""The program report as OPERATOR-SECURITY-CANON.md#프로그램-운영-보고서 describes it: numbers that match a direct count, one
program only, Korean dates, no account IDs or nicknames, and a CSV whose cells a spreadsheet will not run."""
import json
from urllib.parse import urlencode


def check_program_reports(request, query, origin, cookie, fixture_id):
    player = fixture_id("player")
    held = query(f"DELETE FROM account_roles WHERE account_id = '{player}' RETURNING role").split()
    program, other, run = fixture_id("report program"), fixture_id("report other program"), fixture_id("report run")
    name = '=HYPERLINK("http://outside.invalid","보고서")'
    walkers = [fixture_id(f"report walker {index}") for index in range(4)]
    query(f"""INSERT INTO programs (program_id, name, created_by, created_at) VALUES ('{program}', '{name.replace("'", "''")}', '{player}', clock_timestamp()),
                ('{other}', '다른 보고서 프로그램', '{player}', clock_timestamp());
              INSERT INTO course_runs (run_id, program_id, course_version) VALUES ('{run}', '{program}', 1);
              INSERT INTO course_slots VALUES ('{run}', 1, md5('definition market')::uuid), ('{run}', 2, md5('definition park')::uuid);
              INSERT INTO accounts SELECT unnest(ARRAY['{"','".join(walkers)}']::uuid[]);
              INSERT INTO account_credentials (account_id, nickname, password_hash, recovery_digest) VALUES ('{walkers[0]}', '보고서걷기', 'x', sha256('x'));
              INSERT INTO program_participations (program_id, account_id) SELECT '{program}', unnest(ARRAY['{"','".join(walkers)}']::uuid[]);
              INSERT INTO program_participations (program_id, account_id) VALUES ('{other}', '{walkers[0]}');""")
    issues = [query(f"SELECT issue_id FROM issue_next_quest('{walker}', '{run}', 'report {walker}')") for walker in walkers]
    assert all(issues), issues
    # Four missions in different states, one received a day after the period ends.
    query(f"""UPDATE quest_issues SET state = 'approved' WHERE issue_id = '{issues[0]}';
              UPDATE quest_issues SET state = 'skipped' WHERE issue_id = '{issues[1]}';
              -- The expired one starts and ends today in Seoul. In the first ten minutes after midnight it starts at midnight and ends halfway
              -- to now, or ten minutes back would be yesterday and the next day's report would miss it.
              WITH clock AS (SELECT clock_timestamp() AS now),
                   span AS (SELECT now, greatest(now - interval '10 minutes', ((now AT TIME ZONE 'Asia/Seoul')::date)::timestamp AT TIME ZONE 'Asia/Seoul') AS start FROM clock)
              UPDATE quest_issues SET started_at = span.start, deadline_at = greatest(span.now - interval '1 minute', span.start + (span.now - span.start) / 2)
                FROM span WHERE issue_id = '{issues[2]}';
              UPDATE quest_issues SET started_at = ((now() AT TIME ZONE 'Asia/Seoul')::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul',
                deadline_at = ((now() AT TIME ZONE 'Asia/Seoul')::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul' + interval '1 hour' WHERE issue_id = '{issues[3]}';""")
    today = query("SELECT to_char(now() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD')")
    week = query("SELECT to_char((now() AT TIME ZONE 'Asia/Seoul')::date - 6, 'YYYY-MM-DD')")
    path = "/api/admin/reports/program?" + urlencode({"programId": program, "from": week, "to": today})

    def get(url):
        status, headers, body = request("GET", url, Cookie=cookie)
        return status, headers, body

    assert get(path)[0] == 403
    assert request("GET", "/admin/reports", Cookie=cookie)[0] == 404
    query(f"INSERT INTO account_roles VALUES ('{player}', 'quest_publisher')")
    try:
        status, headers, body = get(path)
        assert status == 200 and {key.lower(): value for key, value in headers.items()}.get("cache-control") == "private, no-store", (status, body[:300])
        report = json.loads(body)
        # The same count straight from the tables.
        direct = query(f"""SELECT count(*), count(*) FILTER (WHERE state = 'approved'), count(*) FILTER (WHERE state = 'skipped'),
                             count(*) FILTER (WHERE state IN ('issued', 'needs_resubmission') AND deadline_at < now()), count(DISTINCT participation_id)
                           FROM quest_issues WHERE program_id = '{program}' AND started_at >= ('{week}'::date)::timestamp AT TIME ZONE 'Asia/Seoul'
                             AND started_at < ('{today}'::date + 1)::timestamp AT TIME ZONE 'Asia/Seoul'""")
        totals = report["totals"]
        assert f"{totals['issued']}|{totals['approved']}|{totals['skipped']}|{totals['expired']}|{report['active']}" == direct == "3|1|1|1|3", (totals, direct)
        assert report["registered"] == 4 and totals["open"] == 0
        assert len(report["courses"]) == 1 and report["courses"][0]["places"] == 2 and report["courses"][0]["started"] == 3
        assert sum(place["issued"] for place in report["places"]) == 3
        # The other program and the day after are not in it; the next day's report has the fourth mission.
        later = json.loads(get("/api/admin/reports/program?" + urlencode({"programId": program, "from": today, "to": query("SELECT to_char((now() AT TIME ZONE 'Asia/Seoul')::date + 1, 'YYYY-MM-DD')")}))[2])
        assert later["totals"]["issued"] == 4
        for walker in walkers:
            assert walker not in body
        assert "보고서걷기" not in body and "latitude" not in body
        assert json.loads(get(path.replace(f"from={week}", f"from={today}&x=").replace(f"to={today}", f"to={week}"))[2])["code"] == "INVALID_REPORT_PERIOD"
        # The CSV: a byte order mark, CRLF, and the formula in the program name made plain text. The download is recorded.
        status, headers, raw = request("GET", path + "&format=csv", raw=True, Cookie=cookie)
        named = {key.lower(): value for key, value in headers.items()}
        assert status == 200 and named.get("cache-control") == "private, no-store" and "attachment" in named.get("content-disposition", ""), (status, named)
        text = raw.decode("utf-8")
        assert text.startswith("﻿") and "\r\n" in text and "\n" not in text.replace("\r\n", "")
        assert "'=HYPERLINK" in text and ",=HYPERLINK" not in text and not any(cell.startswith(("=", "+", "-", "@")) for line in text.splitlines() for cell in line.split(","))
        assert "보고서걷기" not in text and all(walker not in text for walker in walkers)
        assert query(f"SELECT count(*) FROM operator_access WHERE account_id = '{player}' AND page LIKE '/api/admin/reports/program.csv?programId={program}%'") == "1"
        html = request("GET", f"/admin/reports?program={program}&from={week}&to={today}", Cookie=cookie)[2]
        assert "CSV 내려받기" in html and "등록한 참가자 4명" in html and "보고서걷기" not in html
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_publisher'; INSERT INTO account_roles VALUES ('{player}', 'quest_reviewer')")
        assert get(path)[0] == 403
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role = 'quest_reviewer'; INSERT INTO account_roles VALUES ('{player}', 'super_admin')")
        assert get(path)[0] == 200
    finally:
        query(f"DELETE FROM account_roles WHERE account_id = '{player}' AND role IN ('quest_publisher', 'quest_reviewer', 'super_admin')")
        query("".join(f"INSERT INTO account_roles VALUES ('{player}', '{role}');" for role in held))
    print("운영 보고서: 받은 미션 3·승인 1·건너뜀 1·시간 초과 1·참가자 3이 직접 집계와 같고, 다음 날 미션과 다른 프로그램은 빠짐, 계정 ID·닉네임 없음, "
          "CSV의 BOM·CRLF와 식 셀 무력화, 내려받기 기록, 게시자·최고관리자만 허용을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
