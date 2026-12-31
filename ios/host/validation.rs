// 정본: design/BATTLE-CANON.md 치트 검증판
// 시험판에만 든다. 실행 인자로 받은 조건으로 묶음의 판 하나를 열고, 페이지의 말과 기기의 상태를 적고, 숨었다 돌아오는 일을 대신한다.
// 페이지는 POST /__app/tell 로 말하고(ios/host/start.js), /__app/hide 로 화면을 잠시 떼어 달라고 한다.
use objc2::msg_send;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use std::path::Path;
use std::sync::mpsc::channel;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};
use tauri::http::{Method, Request, Response, StatusCode};
use tauri::utils::config::{WebviewUrl, WindowConfig};
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, AppHandle, Manager, WebviewWindow, Wry};

use super::screen::Id;

mod launch;
mod options;
mod pack;
mod report;
mod state;

struct Trial {
    options: options::Options,
    pack: pack::Pack,
    report: report::Report,
    launch: Mutex<launch::Launch>,
}

const DATA_STORE_ID: [u8; 16] = [
    0x4c, 0x51, 0x49, 0x4f, 0x53, 0x56, 0x61, 0x6c, 0x69, 0x64, 0x30, 0x30, 0x30, 0x30, 0x30, 0x31,
];
static CLEARED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

pub fn is_cleared() -> bool {
    CLEARED.load(std::sync::atomic::Ordering::Acquire)
}

extern "C" fn finish_clear(ctx: *mut std::ffi::c_void) {
    // SAFETY: launch()가 Box::into_raw로 넘긴 AppHandle 포인터를 한 번만 회수한다.
    let app = unsafe { Box::from_raw(ctx.cast::<AppHandle>()) };
    CLEARED.store(true, std::sync::atomic::Ordering::Release);
    if crate::active_window(&app).is_none() {
        let _ = crate::open(&*app);
    }
}

pub fn launch(app: &App) -> tauri::Result<()> {
    if std::env::var("LQ_APP_KEEP").as_deref() == Ok("1") {
        CLEARED.store(true, std::sync::atomic::Ordering::Release);
        return crate::open(app);
    }
    CLEARED.store(false, std::sync::atomic::Ordering::Release);
    let ctx = Box::into_raw(Box::new(app.handle().clone())).cast();
    crate::clear_site_data(&DATA_STORE_ID, ctx, finish_clear);
    Ok(())
}

/// 조건과 묶음을 읽고 적기 시작한다. 정식 앱의 저장 자리를 건드리지 않게 시험판 이름일 때만 연다. 진행 기록은 켤 때마다 비운다.
pub fn start(app: &App, progress: &Path) -> Result<(), Box<dyn std::error::Error>> {
    let name = &app.config().identifier;
    assert!(name.ends_with(".validation"), "시험판이 아닙니다: {name}");
    if std::env::var("LQ_APP_KEEP").as_deref() != Ok("1") {
        let _ = std::fs::remove_dir_all(progress);
    }
    let documents = app.path().document_dir()?;
    let options = options::Options::read(std::env::args());
    let pack = pack::Pack::open(
        app.path().resource_dir()?.join("web"),
        documents.join("web"),
        options.build(),
    );
    let launch = Mutex::new(launch::Launch::new(options.values.is_empty(), &documents));
    let report = report::Report::new(&options, documents);
    std::panic::set_hook(Box::new(|info| report::speak(&format!("[오류] {info}"))));
    if options.values.is_empty() {
        report.say(&pack, "시작", "앱 초기화");
    }
    if !pack.has_page() {
        let builds = pack.builds.join(" ");
        report.say(
            &pack,
            "열기 실패",
            &format!("없는 판 {}. 묶음의 판: {builds}", pack.build),
        );
    }
    state::watch_battery();
    report.note(&pack);
    app.manage(Trial {
        options,
        pack,
        report,
        launch,
    });
    beat(app.handle().clone());
    Ok(())
}

/// 10초마다 프로세스와 기기의 상태를 적는다. 열의 단계는 1초마다 살펴 바뀌면 바로 페이지에 넣는다.
fn beat(app: AppHandle) {
    std::thread::spawn(move || {
        let mut heat = state::heat();
        for second in 1u64.. {
            std::thread::sleep(Duration::from_secs(1));
            let (now, whole) = (state::heat(), second % 10 == 0);
            let trial = app.state::<Trial>();
            let waiting = trial.options.values.is_empty()
                && trial
                    .launch
                    .lock()
                    .unwrap_or_else(PoisonError::into_inner)
                    .waiting();
            let device = now != heat || whole;
            if !device && !waiting {
                continue;
            }
            heat = now;
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if waiting {
                    // 창을 만들기 전에 활성 알림이 온 경우도 잡는다.
                    let active = state::active();
                    if active && (second == 1 || whole) {
                        check_view(&handle);
                    }
                    advance(&handle, |watch| {
                        let now = Instant::now();
                        let next = watch.front(active, now);
                        if next == launch::Next::Nothing {
                            watch.tick(now)
                        } else {
                            next
                        }
                    });
                }
                if whole {
                    tell_processes(&handle);
                }
                if device {
                    tell_device(&handle);
                }
                if whole {
                    let trial = handle.state::<Trial>();
                    trial.report.note(&trial.pack);
                }
            });
        }
    });
}

pub fn prepare<M: Manager<Wry>>(app: &M, settings: &mut WindowConfig) {
    let page = app.state::<Trial>().options.page();
    settings.url = WebviewUrl::App(page.into());
}

/// 실행 조건, 묶음에 든 입장 대본(entry.js), start.js, 측정 대본(pair.js) 차례로 게임보다 먼저 돈다. 저장은 앱을 끄면 사라진다.
pub fn dress<'a, M: Manager<Wry>>(
    app: &M,
    game: WebviewWindowBuilder<'a, Wry, M>,
) -> WebviewWindowBuilder<'a, Wry, M> {
    let trial = app.state::<Trial>();
    let packed = |name: &str| {
        std::fs::read_to_string(trial.pack.root.join(name)).unwrap_or_else(|_| {
            trial.report.say(
                &trial.pack,
                "열기 실패",
                &format!("앱에 web/{name} 이 없습니다"),
            );
            String::new()
        })
    };
    let (entry, pair) = (packed("entry.js"), packed("pair.js"));
    let given = serde_json::to_string(&trial.options.values).unwrap_or_else(|_| "{}".into());
    let game = game
        .data_store_identifier(DATA_STORE_ID)
        .initialization_script(format!("window.lqRun = {given};"))
        .initialization_script(entry)
        .initialization_script(include_str!("start.js"))
        .initialization_script(pair);
    if trial.options.values.is_empty() {
        game.initialization_script(include_str!("first.js"))
    } else {
        game
    }
}

/// 맥의 사파리에서 이 화면을 들여다볼 수 있게 한다.
pub fn opened(window: &WebviewWindow) {
    let app = window.app_handle();
    let trial = app.state::<Trial>();
    if trial.options.values.is_empty() {
        // 화면을 만든 직후부터 HTML의 로딩 문구가 그려질 때까지만 붙인다.
        if trial
            .launch
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .waiting()
        {
            // SAFETY: Retry.mm의 lq_loading은 살아 있는 WKWebView에 레이블 한 개만 둔다.
            with_page(app, |page| unsafe { lq_loading(page.cast(), true) });
        }
        trial.report.say(&trial.pack, "시작", "창 생성");
        front(app, state::active());
    }
    with_page(app, |page| {
        // SAFETY: iOS 16.4 부터 있는 이름이고 이 앱은 17 부터 깔린다.
        unsafe {
            let () = msg_send![page, setInspectable: true];
        }
    });
}

pub fn loaded(app: &AppHandle) {
    tell_processes(app);
    tell_device(app);
}

pub fn died(app: &AppHandle) {
    let trial = app.state::<Trial>();
    trial
        .report
        .say(&trial.pack, "죽음", "웹 화면의 프로세스가 끝났다");
    advance(app, |watch| watch.died(Instant::now()));
}

/// 페이지의 말. 메인 스레드에서 온 차례대로 적는다.
pub fn at_once(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    if request.method() != Method::POST || request.uri().path() != "/__app/tell" {
        return None;
    }
    let Ok([kind, text]) = serde_json::from_slice::<[String; 2]>(request.body()) else {
        return Some(crate::web::plain(StatusCode::BAD_REQUEST));
    };
    let trial = app.state::<Trial>();
    if kind == "시작" {
        if text == "빈 문서" {
            trial.report.say(&trial.pack, &kind, &text);
            advance(app, |watch| watch.empty(Instant::now()));
            return Some(crate::web::plain(StatusCode::NO_CONTENT));
        } else if text == "첫 메뉴" {
            advance(app, launch::Launch::ready);
        } else if text.starts_with("그리기 요청 ") {
            advance(app, launch::Launch::drawn);
        }
    }
    if kind == "report" {
        trial.report.report(&trial.pack, &text);
    } else {
        // 그리기 프로세스는 첫 그림이 나올 때 생긴다. 구간이 바뀔 때 번호를 먼저 살핀다.
        if kind == "구간" {
            tell_processes(app);
        }
        trial.report.say(&trial.pack, &kind, &text);
    }
    Some(crate::web::plain(StatusCode::NO_CONTENT))
}

/// 묶음의 파일과 화면을 떼어 달라는 말. 진행 기록은 앱의 것을 그대로 쓴다.
pub fn respond(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let path = request.uri().path();
    if path.starts_with("/__desktop/progress/") {
        return None;
    }
    if request.method() == Method::POST && path == "/__app/hide" {
        let seconds = std::str::from_utf8(request.body())
            .ok()
            .and_then(|text| text.parse::<f64>().ok())
            .filter(|seconds| (0.0..600.0).contains(seconds))
            .unwrap_or(3.0);
        return Some(crate::web::plain(match hide(app, seconds) {
            Some(()) => StatusCode::NO_CONTENT,
            None => StatusCode::INTERNAL_SERVER_ERROR,
        }));
    }
    let trial = app.state::<Trial>();
    Some(trial.pack.give(trial.report.seconds(), request))
}

/// 메인 스레드에서만 만지는 화면을 작업 스레드가 들고 있게 한다.
struct Kept(Option<Retained<AnyObject>>);
// SAFETY: 들고 있기만 하고, 부르는 일은 with_page 안에서만 한다.
unsafe impl Send for Kept {}

/// 웹 화면을 떼었다가 붙인다. 페이지는 숨었다가 돌아온 것으로 안다. 붙인 뒤에 답한다.
fn hide(app: &AppHandle, seconds: f64) -> Option<()> {
    let (give, take) = channel();
    with_page(app, move |page| {
        // SAFETY: UIView 의 이름이고 메인 스레드다.
        let above: Option<Retained<AnyObject>> = unsafe { msg_send![page, superview] };
        let () = unsafe { msg_send![page, removeFromSuperview] };
        let _ = give.send(Kept(above));
    });
    let above = take.recv().ok()?;
    std::thread::sleep(Duration::from_secs_f64(seconds));
    let (give, take) = channel();
    with_page(app, move |page| {
        let above = above;
        if let Some(above) = &above.0 {
            // SAFETY: 떼기 전에 이 화면을 담고 있던 것이다.
            let () = unsafe { msg_send![&**above, addSubview: page] };
        }
        let _ = give.send(());
    });
    take.recv().ok()
}

fn with_page(app: &AppHandle, work: impl FnOnce(Id) + Send + 'static) {
    if let Some(window) = crate::active_window(app) {
        let _ = window.with_webview(move |view| work(view.inner().cast()));
    }
}

pub(crate) fn clear_overlays(window: &WebviewWindow) {
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    if window
        .with_webview(move |view| {
            unsafe {
                let page = view.inner().cast();
                lq_loading(page, false);
                lq_show_retry(page, false);
            }
            let _ = tx.send(());
        })
        .is_ok()
    {
        let _ = rx.recv_timeout(Duration::from_secs(2));
    }
}

/// 게임이 실제로 도는 프로세스의 번호. 번호가 바뀌었을 때만 말한다.
fn tell_processes(app: &AppHandle) {
    let handle = app.clone();
    with_page(app, move |page| {
        let trial = handle.state::<Trial>();
        trial.report.processes(&trial.pack, state::processes(page));
    });
}

/// 기기의 열과 전원을 페이지에 넣는다. 재는 대본이 읽는다.
fn tell_device(app: &AppHandle) {
    if let Some(window) = crate::active_window(app) {
        let now = state::now(state::uptime());
        let _ = window.eval(format!("window.lqDevice = {now}; void 0"));
    }
}

pub fn front(app: &AppHandle, active: bool) {
    if active {
        check_view(app);
    }
    advance(app, |watch| watch.front(active, Instant::now()));
}

pub fn home(app: &AppHandle, finished: bool) {
    let trial = app.state::<Trial>();
    if trial.options.values.is_empty() {
        // Wry는 WebKit의 didCommitNavigation에서 Started를 보낸다.
        trial.report.say(
            &trial.pack,
            "시작",
            if finished {
                "문서 완료"
            } else {
                "문서 열림"
            },
        );
    }
}

fn check_view(app: &AppHandle) {
    let trial = app.state::<Trial>();
    if !trial.options.values.is_empty()
        || !trial
            .launch
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .waiting()
    {
        return;
    }
    let Some(window) = crate::active_window(app) else {
        return;
    };
    let app = app.clone();
    let _ = window.with_webview(move |view| {
        let trial = app.state::<Trial>();
        // SAFETY: UIKit의 메인 스레드다. Retry.mm은 반환 전 버퍼에 UTF-8 문자열을 쓴다.
        let mut buffer = [0u8; 512];
        unsafe {
            lq_check_view(
                view.inner(),
                view.view_controller(),
                buffer.as_mut_ptr(),
                buffer.len(),
            );
        }
        if let Ok(message) = std::ffi::CStr::from_bytes_until_nul(&buffer) {
            trial
                .report
                .say(&trial.pack, "화면", &message.to_string_lossy());
        }
    });
}

extern "C" {
    fn lq_check_view(
        page: *mut std::ffi::c_void,
        host: *mut std::ffi::c_void,
        buffer: *mut u8,
        size: usize,
    );
    fn lq_loading(page: *mut std::ffi::c_void, show: bool);
    fn lq_open_home(page: *mut std::ffi::c_void);
    fn lq_show_retry(page: *mut std::ffi::c_void, show: bool);
}

fn advance(app: &AppHandle, ask: impl FnOnce(&mut launch::Launch) -> launch::Next) {
    use launch::Next;
    let trial = app.state::<Trial>();
    if !trial.options.values.is_empty() {
        return;
    }
    let next = ask(&mut trial.launch.lock().unwrap_or_else(PoisonError::into_inner));
    let message = match next {
        Next::Nothing => return,
        Next::HideLoading => {
            with_page(app, |page| unsafe { lq_loading(page.cast(), false) });
            return;
        }
        Next::Home => "첫 화면 자동으로 다시 열기",
        Next::ShowRetry => "다시 열기 단추 표시",
        Next::HideRetry => "다시 열기 단추 숨김",
    };
    trial.report.say(&trial.pack, "복구", message);
    // SAFETY: Retry.mm의 함수는 메인 스레드에서 살아 있는 WKWebView를 받는다.
    with_page(app, move |page| unsafe {
        if next == Next::Home {
            lq_loading(page.cast(), true);
            lq_open_home(page.cast());
        } else {
            lq_show_retry(page.cast(), next == Next::ShowRetry);
        }
    });
}
