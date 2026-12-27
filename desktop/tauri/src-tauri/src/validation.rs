// 검증판에만 든다. 검사 대본을 넣고, 화면이 /__probe 로 보낸 줄을 표준 출력에 적는다.
// LQ_APP_SCRIPT 검사 대본, LQ_APP_PATH 처음 열 주소, LQ_APP_SIZE 가로x세로, LQ_APP_OUT 그림 폴더, LQ_APP_KEEP=1 이면 저장을 남긴다,
// LQ_APP_FULL=1 이면 전체 화면으로 연다.
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::http::{Method, Request, Response, StatusCode};
use tauri::utils::config::{WebviewUrl, WindowConfig};
use tauri::{AppHandle, Manager, WebviewWindow};

/// 환경 변수로 받은 주소와 크기를 창 설정에 넣는다. 정식 앱의 저장 자리를 건드리지 않게 검증판 이름일 때만 연다.
pub fn prepare(app: &tauri::App, settings: &mut WindowConfig) {
    let name = &app.config().identifier;
    assert!(name.ends_with(".validation"), "검증판이 아닙니다: {name}");
    let given = |key: &str| std::env::var(key).ok();
    if let Some(path) = given("LQ_APP_PATH") {
        settings.url = WebviewUrl::App(path.into());
    }
    if let Some(size) = given("LQ_APP_SIZE") {
        let mut sides = size
            .split('x')
            .map(|side| side.parse().expect("LQ_APP_SIZE"));
        settings.width = sides.next().unwrap_or(settings.width);
        settings.height = sides.next().unwrap_or(settings.height);
    }
    settings.fullscreen = given("LQ_APP_FULL").is_some_and(|full| full == "1");
}

pub fn started() {
    say(&format!(
        "{{\"event\":\"started\",\"pid\":{}}}",
        std::process::id()
    ));
}

mod sandbox;

pub fn progress(app: &tauri::App, base: PathBuf) -> std::io::Result<PathBuf> {
    if sandbox::active(app) {
        return sandbox::progress(app, base);
    }
    Ok(std::env::var_os("LQ_APP_OUT").map_or(base, |out| PathBuf::from(out).join("progress")))
}

pub fn script(app: &tauri::App) -> String {
    if sandbox::active(app) {
        return concat!(
            include_str!("../../probe/common.js"),
            "\n",
            include_str!("../../probe/sandbox.js")
        )
        .to_owned();
    }
    std::env::var("LQ_APP_SCRIPT").map_or(String::new(), |file| {
        std::fs::read_to_string(file).expect("검사 대본을 읽지 못했습니다.")
    })
}

pub fn fresh() -> bool {
    std::env::var("LQ_APP_KEEP").as_deref() != Ok("1")
}

fn say(line: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "{line}").and_then(|()| out.flush());
}

// 투입을 누른 뒤에는 워커나 모듈, 그림이 따로 읽는 파일도 남긴다.
static TRACE: AtomicBool = AtomicBool::new(false);

/// 검사 대본의 말. 줄은 표준 출력으로, 그림은 LQ_APP_OUT 폴더로 간다.
pub fn respond(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let path = request.uri().path();
    if request.method() == Method::GET && TRACE.load(Ordering::Relaxed) {
        say(&format!("{{\"event\":\"read\",\"path\":{path:?}}}"));
    }
    let command = path.strip_prefix("/__probe")?;
    if request.method() != Method::POST {
        return None;
    }
    let done = match command.split('/').collect::<Vec<_>>()[..] {
        [""] => {
            say(&String::from_utf8_lossy(request.body()));
            Ok(())
        }
        ["", "picture", name] => file(name, "png").and_then(|path| {
            std::fs::write(path, request.body()).map_err(|error| error.to_string())
        }),
        ["", "snapshot", name] => snapshot(app, name),
        ["", "frame"] => frame(app),
        ["", "finish"] => sandbox::finish(app),
        ["", "minimize-and-return"] => minimize_and_return(app),
        ["", "trace"] => {
            TRACE.store(true, Ordering::Relaxed);
            Ok(())
        }
        ["", "hide"] => with_window(app, |window| window.minimize()),
        ["", "show"] => with_window(app, |window| {
            window.unminimize().and_then(|()| window.set_focus())
        }),
        _ => Err("모르는 명령".into()),
    };
    if let Err(message) = &done {
        say(&format!("{{\"event\":\"failed\",\"message\":{message:?}}}"));
    }
    let mut response = Response::new(Vec::new());
    *response.status_mut() = if done.is_ok() {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::INTERNAL_SERVER_ERROR
    };
    Some(response)
}

// 최소화한 동안 웹뷰의 타이머도 설 수 있어 검증판의 작업 스레드가 창을 되돌린다.
fn minimize_and_return(app: &AppHandle) -> Result<(), String> {
    use std::{thread::sleep, time::Duration};
    let window = app.get_webview_window("main").ok_or("창이 없습니다.")?;
    let reached = |state| {
        for _ in 0..60 {
            if window.is_minimized().map_err(|e| e.to_string())? == state {
                return Ok(());
            }
            sleep(Duration::from_millis(50));
        }
        Err(format!("최소화 상태 확인 실패 {state}"))
    };
    window.minimize().map_err(|e| e.to_string())?;
    let hidden = reached(true);
    sleep(Duration::from_millis(1500));
    window.unminimize().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())?;
    hidden?;
    reached(false)?;
    say(r#"{"event":"window-return","minimized":true,"restored":true}"#);
    Ok(())
}

fn with_window(
    app: &AppHandle,
    work: impl FnOnce(&WebviewWindow) -> tauri::Result<()>,
) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("창이 없습니다.")?;
    work(&window).map_err(|error| error.to_string())
}

fn file(name: &str, end: &str) -> Result<PathBuf, String> {
    if name.is_empty()
        || !name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
    {
        return Err("그림 이름이 올바르지 않습니다.".into());
    }
    let folder = std::env::var("LQ_APP_OUT").map_err(|error| error.to_string())?;
    Ok(PathBuf::from(folder).join(format!("{name}.{end}")))
}

/// 창과 웹 화면의 실제 크기.
#[cfg(target_os = "macos")]
fn frame(app: &AppHandle) -> Result<(), String> {
    use objc2_web_kit::WKWebView;
    with_window(app, |window| {
        let (inner, outer) = (window.inner_size()?, window.outer_size()?);
        let fullscreen = window.is_fullscreen()?;
        window.with_webview(move |view| {
            // Tauri가 메인 스레드에서 살아 있는 WKWebView를 건넨다.
            let webview = unsafe { &*view.inner().cast::<WKWebView>() };
            let (own, edge) = (webview.frame(), webview.safeAreaInsets());
            let layout = webview.window().map(|window| window.contentLayoutRect()).unwrap_or_default();
            let parent = unsafe { webview.superview() }.map(|view| view.frame());
            say(&format!(
                "{{\"event\":\"frame\",\"inner\":{:?},\"outer\":{:?},\"webview\":{:?},\"parent\":{:?},\"edge\":{:?},\"layout\":{:?},\"fullscreen\":{fullscreen}}}",
                [inner.width, inner.height],
                [outer.width, outer.height],
                [own.origin.x, own.origin.y, own.size.width, own.size.height],
                parent.map(|own| [own.origin.x, own.origin.y, own.size.width, own.size.height]).unwrap_or_default(),
                [edge.top, edge.left, edge.bottom, edge.right],
                [layout.size.width, layout.size.height]
            ));
        })
    })
}

#[cfg(not(target_os = "macos"))]
fn frame(_: &AppHandle) -> Result<(), String> {
    Ok(())
}

/// 글자와 단추까지 든 창 전체를 `<이름>-window.tiff` 로 남긴다. 그림이 다 적힌 뒤에 답해서, 대본이 다음 장면으로 먼저 넘어가지 않는다.
fn snapshot(app: &AppHandle, name: &str) -> Result<(), String> {
    let path = file(&format!("{name}-window"), "tiff")?;
    let (page, taken) = std::sync::mpsc::sync_channel(1);
    with_window(app, |window| {
        window.with_webview(move |view| photograph(&view, page))
    })?;
    let bytes: Vec<u8> = taken
        .recv_timeout(std::time::Duration::from_secs(15))
        .map_err(|_| format!("{name}: 15초 안에 그림이 오지 않았습니다."))?;
    if bytes.is_empty() {
        return Err(format!("{name}: 빈 그림입니다."));
    }
    std::fs::write(path, bytes).map_err(|error| error.to_string())
}

#[cfg(target_os = "macos")]
fn photograph(view: &tauri::webview::PlatformWebview, page: std::sync::mpsc::SyncSender<Vec<u8>>) {
    type Picture = *mut objc2_app_kit::NSImage;
    // SAFETY: with_webview 는 메인 스레드에서 부르고, 부르는 동안 웹 화면이 살아 있다.
    let web: &objc2_web_kit::WKWebView = unsafe { &*view.inner().cast() };
    let done = block2::RcBlock::new(move |picture: Picture, _| {
        // SAFETY: 실패하면 null 이 오고, 아니면 이 블록이 끝날 때까지 살아 있다.
        let data = unsafe { picture.as_ref() }.and_then(|picture| picture.TIFFRepresentation());
        let _ = page.try_send(data.map_or_else(Vec::new, |data| data.to_vec()));
    });
    // SAFETY: 설정을 비우면 지금 보이는 영역을 찍는다.
    unsafe { web.takeSnapshotWithConfiguration_completionHandler(None, &done) }
}

/// 맥 밖에서는 찍지 않는다. 보내는 쪽이 닫혀 snapshot 이 오류로 답한다.
#[cfg(not(target_os = "macos"))]
fn photograph(_: &tauri::webview::PlatformWebview, _: std::sync::mpsc::SyncSender<Vec<u8>>) {}

pub fn watch(request: &Request<Vec<u8>>, response: &Response<Vec<u8>>) {
    if response.status().as_u16() >= 400 {
        say(&format!(
            "{{\"event\":\"missing\",\"status\":{},\"path\":{:?}}}",
            response.status().as_u16(),
            request.uri().path()
        ));
    }
}
