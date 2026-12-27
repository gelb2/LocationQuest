// 앱의 시작. 나머지는 러스트(tauri/src-tauri/src/lib.rs, ios/host)가 한다.
#include <signal.h>
#include <unistd.h>

extern "C" void start_app(void);

/// 앱을 켠 맥의 터미널. 타우리가 표준 출력을 제 기록으로 돌려놓기 전에 원래 자리를 잡아 둔다. 시험판의 말이 이리로 나간다(ios/host/validation/report.rs).
extern "C" int lq_console;
int lq_console = -1;

int main() {
    // 터미널이 먼저 닫혀도 앱이 꺼지지 않는다.
    signal(SIGPIPE, SIG_IGN);
    lq_console = dup(STDOUT_FILENO);
    start_app();
    return 0;
}
