"""Close the web server's idle connections the way a suspended database does."""
from check_runtime_roles import WEB_ROLE


def check_service_health(request, query, app_log):
    closed = query(f"SELECT count(pg_terminate_backend(pid)) FROM pg_stat_activity WHERE usename = '{WEB_ROLE}'")
    assert int(closed) > 0
    assert [request("GET", "/api/rankings")[0] for _ in range(6)] == [200] * 6
    log = app_log.read_text()
    assert "Idle database connection closed 57P01" in log and "terminating connection" not in log
    print(f"DB가 유휴 연결 {closed}개를 끊은 뒤 요청 6건이 모두 성공했고 서버 로그에 접속 정보가 남지 않았습니다.")
