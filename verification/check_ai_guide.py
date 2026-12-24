"""The guide to adding LocationQuest to Claude or ChatGPT while MCP is on. USER-LLM-CANON.md#연결-안내"""
import html


def check_ai_guide(request, origin, cookie):
    def page(path, **headers):
        status, _, text = request("GET", path, **headers)
        return status, html.unescape(text.replace("<!-- -->", ""))

    # Open without a session; the address is the resource the server announces, with no trailing slash.
    status, text = page("/account/ai")
    assert status == 200 and "<code>" + origin + "/mcp</code>" in text, status
    for words in ("Customize", "Add custom connector", "무료 요금제는 사용자 지정 커넥터를 1개까지", "Add custom MCP server", "휴대폰 앱에서는 연결을 추가할 수 없습니다",
                  "관리자가 허용해야", "Pro 요금제는 읽기만", "게임 닉네임으로 로그인", "서버는 AI를 부르지 않고", "장소 건너뛰기는 게임에서", "미션 수락·사진 제출", "끊기",
                  "읽기: 진행 중인 미션·공개 코스·내 진행", "코스 참가", "나만 보는 코스 만들기", "noindex"):
        assert words in text, words
    assert "준비 중" not in text
    status, text = page("/account", Cookie=cookie)
    assert status == 200 and 'href="/account/ai"' in text and "Claude·ChatGPT에 연결하는 방법" in text
    print("AI 연결 안내가 연결 주소, Claude·ChatGPT 순서와 요금제 조건, 허락하는 일, 게임에서만 하는 일과 끊는 법을 보이고 내 기록에서 열립니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
