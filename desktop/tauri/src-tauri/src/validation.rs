// 검증판에만 든다. 검사 대본을 넣고, 화면이 /__probe 로 보낸 줄을 표준 출력에 적는다.
// LQ_APP_SCRIPT 검사 대본, LQ_APP_PATH 처음 열 주소, LQ_APP_SIZE 가로x세로, LQ_APP_OUT 그림 폴더, LQ_APP_KEEP=1 이면 저장을 남긴다,
// LQ_APP_FULL=1 이면 전체 화면으로 연다.
use std::io::Write;
use std::path::PathBuf;
use tauri::http::{Method, Request, Response, StatusCode};
use tauri::utils::config::{WebviewUrl, WindowConfig};
use tauri::{AppHandle, Manager, WebviewWindow};

pub fn window(app: &tauri::App, mut config: WindowConfig) -> WindowConfig {
    assert_eq!(
        app.config().identifier,
        "com.gelb2.locationquest.validation"
    );
    if let Ok(path) = std::env::var("LQ_APP_PATH") {
        config.url = WebviewUrl::App(path.into());
    }
    if let Some((width, height)) = std::env::var("LQ_APP_SIZE").ok().and_then(|size| {
        let (width, height) = size.split_once('x')?;
        Some((width.parse().ok()?, height.parse().ok()?))
    }) {
        (config.width, config.height) = (width, height);
    }
    config.fullscreen = std::env::var("LQ_APP_FULL").as_deref() == Ok("1");
    config
}

pub fn started() {
    say(&format!(
        "{{\"event\":\"started\",\"pid\":{}}}",
        std::process::id()
    ));
}

pub fn script() -> String {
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

/// 검사 대본의 말. 줄은 표준 출력으로, 그림은 LQ_APP_OUT 폴더로 간다.
pub fn respond(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let command = request.uri().path().strip_prefix("/__probe")?;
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
        window.with_webview(move |view| {
            // Tauri가 메인 스레드에서 살아 있는 WKWebView를 건넨다.
            let webview = unsafe { &*view.inner().cast::<WKWebView>() };
            let (own, edge) = (webview.frame(), webview.safeAreaInsets());
            let parent = unsafe { webview.superview() }.map(|view| view.frame());
            say(&format!(
                "{{\"event\":\"frame\",\"inner\":{:?},\"outer\":{:?},\"webview\":{:?},\"parent\":{:?},\"edge\":{:?}}}",
                [inner.width, inner.height],
                [outer.width, outer.height],
                [own.origin.x, own.origin.y, own.size.width, own.size.height],
                parent.map(|own| [own.origin.x, own.origin.y, own.size.width, own.size.height]).unwrap_or_default(),
                [edge.top, edge.left, edge.bottom, edge.right]
            ));
        })
    })
}

#[cfg(not(target_os = "macos"))]
fn frame(_: &AppHandle) -> Result<(), String> {
    Ok(())
}

/// 글자와 단추까지 든 창 전체의 그림.
#[cfg(target_os = "macos")]
fn snapshot(app: &AppHandle, name: &str) -> Result<(), String> {
    use block2::RcBlock;
    use objc2_app_kit::NSImage;
    use objc2_web_kit::WKWebView;
    let output = file(&format!("{name}-window"), "tiff")?;
    let (send, receive) = std::sync::mpsc::channel();
    with_window(app, |window| {
        window.with_webview(move |view| {
            let callback = RcBlock::new(move |image: *mut NSImage, _| {
                // WebKit은 이 호출 중에 그림을 보유한다.
                let result = unsafe { image.as_ref() }
                    .and_then(NSImage::TIFFRepresentation)
                    .ok_or_else(|| "화면을 읽지 못했습니다.".to_string())
                    .and_then(|data| {
                        std::fs::write(&output, data.to_vec()).map_err(|error| error.to_string())
                    });
                let _ = send.send(result);
            });
            // Tauri가 메인 스레드에서 살아 있는 WKWebView를 건넨다.
            let webview = unsafe { &*view.inner().cast::<WKWebView>() };
            unsafe { webview.takeSnapshotWithConfiguration_completionHandler(None, &callback) };
        })
    })?;
    receive
        .recv_timeout(std::time::Duration::from_secs(20))
        .map_err(|error| error.to_string())?
}

#[cfg(not(target_os = "macos"))]
fn snapshot(_: &AppHandle, _: &str) -> Result<(), String> {
    Err("맥에서만 찍습니다.".into())
}

pub fn watch(request: &Request<Vec<u8>>, response: &Response<Vec<u8>>) {
    if response.status().as_u16() >= 400 {
        say(&format!(
            "{{\"event\":\"missing\",\"status\":{},\"path\":{:?}}}",
            response.status().as_u16(),
            request.uri().path()
        ));
    }
}
