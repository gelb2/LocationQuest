"""The connect screen an AI app's authorization lands on and the record's AI connection list. USER-LLM-CANON.md#연결-화면과-내-기록"""
import base64
from hashlib import sha256
import html
import json
from secrets import token_urlsafe
from urllib.parse import urlencode

CALLBACK = "http://127.0.0.1:49090/callback"


def check_ai_connect_screen(request, origin, cookie):
    status, _, body = request("POST", "/api/oauth/register", json.dumps({"client_name": "화면 시험 앱", "redirect_uris": [CALLBACK]}),
                              **{"Content-Type": "application/json"})
    assert status == 201, (status, body)
    client = json.loads(body)["client_id"]
    challenge = base64.urlsafe_b64encode(sha256(token_urlsafe(48).encode()).digest()).decode().rstrip("=")
    query = urlencode({"response_type": "code", "client_id": client, "redirect_uri": CALLBACK, "state": "s1", "scope": "quest:read",
                       "resource": origin + "/mcp", "code_challenge": challenge, "code_challenge_method": "S256"})

    def page(path, **headers):
        status, _, text = request("GET", path, **headers)
        return status, html.unescape(text.replace("<!-- -->", ""))

    status, text = page("/account/connect?" + query, Cookie=cookie)
    assert status == 200 and "화면 시험 앱" in text and "127.0.0.1:49090" in text and "읽기: 진행 중인 미션·공개 코스·내 진행" in text
    assert "연결하기" in text and "거절" in text and "noindex" in text
    status, text = page("/account/connect?" + query)
    assert status == 200 and "로그인한 뒤 연결합니다" in text and "연결하기" not in text
    status, text = page("/account/connect?" + query.replace(client, "lqc_" + "z" * 32), Cookie=cookie)
    assert status == 200 and "연결 요청을 확인하지 못했습니다" in text and "연결하기" not in text
    # A known client with a bad request is shown here too: nothing goes back to an address a request names before consent (H1).
    status, text = page("/account/connect?" + query.replace("S256", "plain"), Cookie=cookie)
    assert status == 200 and "연결 요청을 확인하지 못했습니다" in text and "연결하기" not in text
    # The host the answer goes to comes first; this computer's address gets a warning.
    status, text = page("/account/connect?" + query, Cookie=cookie)
    assert text.index("127.0.0.1:49090") < text.index("화면 시험 앱") and "이 컴퓨터의 프로그램으로 돌아갑니다" in text and "확인하지 않음" in text

    status, _, body = request("POST", "/api/oauth/consent", json.dumps({"query": query, "allow": True}), Cookie=cookie, Origin=origin,
                              **{"Content-Type": "application/json"})
    assert status == 200 and json.loads(body)["redirect"].startswith(CALLBACK + "?code=")
    status, text = page("/account", Cookie=cookie)
    assert status == 200 and "AI 연결" in text and "화면 시험 앱" in text and "끊기" in text and "읽기: 진행 중인 미션·공개 코스·내 진행" in text
    connection = next(item for item in json.loads(request("GET", "/api/me/ai-connections", Cookie=cookie)[2])["connections"]
                      if item["client"] == "화면 시험 앱")
    assert request("DELETE", "/api/me/ai-connections?id=" + connection["id"], Cookie=cookie, Origin=origin)[0] == 200
    assert "화면 시험 앱" not in page("/account", Cookie=cookie)[1]
    print("연결 화면이 앱 이름·돌아갈 호스트·권한과 연결·거절을 보이고, 로그인 전·모르는 클라이언트·잘못된 요청을 가르며, 내 기록의 AI 연결에서 끊었습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
