"""Open a quest offer on a server that has no local test sign-in settings."""
from contextlib import closing
import hashlib
from http.client import HTTPConnection
import json
from pathlib import Path
import secrets
import socket
import subprocess
import time
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent


def check_hosted_offer(query, app_env, guarded_node, run, offer_token, log_path):
    env = {key: value for key, value in app_env.items() if not key.startswith("LOCATIONQUEST_LOCAL_")}
    issuer, host = env["LOCATIONQUEST_OIDC_ISSUER"], urlsplit(env["LOCATIONQUEST_WEB_ORIGIN"]).netloc
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    query(f"""INSERT INTO participant_web_sessions (token_digest, issuer, subject, account_id, expires_at)
              SELECT decode('{digest}', 'hex'), issuer, subject, account_id, clock_timestamp() + interval '5 minutes'
              FROM participant_web_identities WHERE issuer = '{issuer}' AND subject = 'enrolled-player'""")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    with log_path.open("wb") as output:
        app = subprocess.Popen(
            [*guarded_node, str(ROOT / "node_modules/.bin/next"), "start", "--hostname", "127.0.0.1", "--port", str(port)],
            cwd=ROOT, stdout=output, stderr=subprocess.STDOUT, env=env,
        )
    try:
        for _ in range(50):
            assert app.poll() is None, "Hosted Next.js stopped"
            try:
                with closing(HTTPConnection("127.0.0.1", port, timeout=5)) as client:
                    client.request("GET", "/api/runs/" + run + "/quests", headers={
                        "Host": host, "Cookie": "__Host-lq-session=" + token})
                    response = client.getresponse()
                    status, body = response.status, response.read().decode()
                break
            except ConnectionRefusedError:
                time.sleep(0.1)
        else:
            raise AssertionError("Hosted Next.js did not listen on loopback")
        assert status == 200, (status, body)
        assert json.loads(body)["offer"]["offerToken"] == offer_token
    finally:
        app.terminate()
        app.wait(timeout=8)
        query(f"DELETE FROM participant_web_sessions WHERE token_digest = decode('{digest}', 'hex')")
    print("로컬 시험 로그인 설정이 없는 서버에서 참가자 로그인으로 같은 미션 제안을 열었습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
