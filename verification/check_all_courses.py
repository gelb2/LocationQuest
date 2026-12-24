"""Every recorded course through the app: the numbers on its intro, the region buttons of the first screen, a friend race,
and a stamp in each of the nine regions."""
from decimal import ROUND_HALF_UP, Decimal
import html
import json
import re
from pathlib import Path
from urllib.parse import quote

from check_web_oidc import HOST, ORIGIN

ROOT = Path(__file__).resolve().parent.parent


def check_all_courses(request, query):
    def call(method, path, cookie="", body=None):
        status, answer, text = request(method, path, body=body, header_pairs=True, Host=HOST, Origin=ORIGIN, Cookie=cookie,
                                       **{"Content-Type": "application/json"})
        return status, text.replace("<!-- -->", ""), next((value.split(";", 1)[0] for name, value in answer if name.lower() == "set-cookie"), cookie)

    notes = (ROOT / "src/entities/quest/course-notes.ts").read_text()
    courses = []
    for file in sorted((ROOT / "db/places").glob("*.json")):
        area = json.loads(file.read_text())
        title = area["program"]["name"]
        line = next(line for line in notes.splitlines() if line.strip().startswith(f"'{title}':"))
        meters, region = int(re.search(r"meters: (\d+)", line)[1]), re.search(r"region: '([^']+)'", line)[1]
        untimed = area["course"].get("timeLimit") is False
        assert untimed or sum(place["walkMeters"] for place in area["places"]) == meters, title
        courses.append((area, title, region))
        # The drawn walk of each place starts and ends on the two photo points. QUEST-COURSE-CANON.md#코스-파일의-걷는-길
        for before, place in zip(area["places"], area["places"][1:]):
            line = place.get("path")
            assert line is None or (len(line) >= 2 and line[0] == [before["latitude"], before["longitude"]]
                                    and line[-1] == [place["latitude"], place["longitude"]]), (title, place["name"])
        assert untimed or all("path" in place for place in area["places"][1:]), title
        places, minutes = len(area["places"]), round((meters / 63 + len(area["places"]) * 2) / 5) * 5
        clock = (f"{minutes // 60}시간" if minutes >= 60 else "") + (f" {minutes % 60}분" if minutes % 60 else "")
        level = "쉬움" if minutes <= 45 else "보통" if minutes <= 90 else "어려움"
        status, page, _ = call("GET", "/runs/" + area["course"]["runId"])
        text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", page)).split())
        # The screen rounds with JavaScript's toFixed: the float's exact value, a tie going up. Python's format sends 2.25 to 2.2.
        km = Decimal(meters / 1000).quantize(Decimal("0.1"), ROUND_HALF_UP)
        for piece in (f"{places}곳", f"{km}km", clock.strip(), level):
            assert status == 200 and piece in text, (title, piece)
        assert ("이 코스의 미션에는 제한 시간이 없습니다." in text) == untimed, title

    regions = {}
    for _, title, region in courses:
        regions.setdefault(region, []).append(title)
    assert len(regions) == 9, regions
    kept = query("SELECT string_agg(quote_literal(host_id::text || guest_id::text), ',') FROM race_friends")
    for area, title, _ in courses:
        run, program = area["course"]["runId"], area["program"]["id"]
        first_cookie = call("POST", f"/api/programs/{program}/join", body="{}")[2]
        code = re.search(r"\?with=([0-9a-f]{12})", call("GET", "/runs/" + run, first_cookie)[1])[1]
        second_cookie = call("POST", f"/api/programs/{program}/join", body="{}")[2]
        assert call("POST", f"/api/runs/{run}/race?with={code}", second_cookie)[0] == 200, title
        for cookie in (first_cookie, second_cookie):
            race = re.search(r'<ol class="ranking race">(.*?)</ol>', call("GET", "/runs/" + run, cookie)[1])
            assert race and race[1].count("<li") == 2, title

    # The first screen of someone who joined one course leads with it and lists the rest by region.
    # A visitor's list is cached for 30 minutes, so a signed-in participant reads it here.
    page = call("GET", "/", first_cookie)[1]
    buttons = dict((name, int(count)) for name, count in re.findall(r'<button[^>]*style="left[^"]*"[^>]*>([^<]+?) (\d+)</button>', page))
    expected = {name: len([other for other in titles if other != title]) for name, titles in regions.items()}
    assert buttons == {name: count for name, count in expected.items() if count}, (buttons, expected)
    for name, titles in regions.items():
        listed = call("GET", "/?region=" + quote(name), first_cookie)[1]
        listed = listed[listed.find('class="courses"'):]
        assert all(other in listed for other in titles if other != title), name

    before = set(query("SELECT account_id FROM accounts").split())
    walker = call("POST", f"/api/programs/{courses[0][0]['program']['id']}/join", body="{}")[2]
    account = (set(query("SELECT account_id FROM accounts").split()) - before).pop()
    picked = {}
    for area, _, region in courses:
        picked.setdefault(region, area)
    for area in picked.values():
        assert call("POST", f"/api/programs/{area['program']['id']}/join", walker, "{}")[0] in (200, 201)
        query(f"""INSERT INTO quest_issues (program_id, participation_id, run_id, quest_identity_id, definition_id, published_copy, started_at, deadline_at, state)
          SELECT program_id, participation_id, run_id, quest_identity_id, definition_id, '시험', now() - interval '1 hour', now() - interval '30 minutes', 'approved'
          FROM program_participations JOIN course_runs USING (program_id) JOIN course_slots USING (run_id) JOIN quest_definitions USING (definition_id)
          WHERE account_id = '{account}' AND run_id = '{area['course']['runId']}'""")
    page = call("GET", "/account", walker)[1]
    assert "동네 도장 9 / 9" in page and sorted(re.findall(r'class="on"[^>]*>([^<]+)<', page)) == sorted(regions), page[-3000:]
    # Later checks count every friend race, so the ones made here go.
    query("DELETE FROM race_friends" + (f" WHERE host_id::text || guest_id::text NOT IN ({kept})" if kept else ""))
    print(f"코스 {len(courses)}개의 소개 거리·시간·난이도, 첫 화면 동네 단추 9개, 코스마다 두 사람의 겨루기, 동네 도장 9곳을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
