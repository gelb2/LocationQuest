"""A course address opened without the game session, as when an AI app hands it out, offers the sign-in that comes back to that course.
USER-LLM-CANON.md#코스-사실과-게임-주소"""
import json
from pathlib import Path
from urllib.parse import quote

from check_web_oidc import HOST

ROOT = Path(__file__).resolve().parent.parent


def check_course_address(request):
    run = json.loads((ROOT / "db/places/gyeongan.json").read_text())["course"]["runId"]
    path, back = "/runs/" + run, quote("/runs/" + run, safe="")
    status, _, page = request("GET", path, Host=HOST)
    # Since 2026-12-07 the link opens the sign-in page, which keeps the course for after signing in (and for signing up instead).
    assert status == 200 and "참가하기" in page and f'href="/login?next={back}"' in page and "로그인하고 이어 하기" in page
    status, _, page = request("GET", "/login?next=" + back, Host=HOST)
    assert status == 200 and f'href="/signup?next={back}"' in page
    status, _, page = request("GET", "/login?next=" + quote("https://outside.invalid/runs/" + run, safe=""), Host=HOST)
    assert status == 200 and 'href="/signup?next=' not in page
    # The SNS sign-in on /account comes back the same way.
    status, _, page = request("GET", "/account?next=" + back, Host=HOST)
    assert status == 200 and f'action="/api/session/start?next={back}"' in page
    # Only course, mission and report addresses come back; anything else signs in to the first screen.
    status, _, page = request("GET", "/account?next=" + quote("https://outside.invalid/runs/" + run, safe=""), Host=HOST)
    assert status == 200 and 'action="/api/session/start"' in page and 'action="/api/session/start?next=' not in page
    print("세션 없이 연 코스 주소에 로그인하고 이어 하기가 있고, 로그인이 그 코스로 돌아오며 다른 주소로는 돌아가지 않습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
