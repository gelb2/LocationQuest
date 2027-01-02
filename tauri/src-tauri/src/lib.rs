// 맥, 윈도, 아이폰, 아이패드 앱이 함께 쓰는 시작 코드. 창 하나를 열고, 앱 안 주소에 자원 폴더의 웹 파일과 진행 기록으로 답한다.
// 한쪽에만 있는 동작은 그 플랫폼 폴더가 맡는다. 두 폴더가 같은 이름의 함수를 내놓고, 여기서는 어느 쪽인지 묻지 않는다.
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, PoisonError};
use tauri::http::{Method, Request, StatusCode};
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::{AppHandle, Manager, Wry};

mod entry;
#[cfg(desktop)]
#[path = "../../../desktop/tauri/src/mod.rs"]
mod platform;
#[cfg(target_os = "ios")]
#[path = "../../../ios/host/mod.rs"]
mod platform;
mod progress;
mod reader;
mod web;

struct Game {
    web: PathBuf,
    progress: progress::Progress,
    reader: reader::Reader,
}

pub(crate) struct ActiveWindow {
    label: Mutex<String>,
    seq: AtomicU64,
    swap: Mutex<()>,
}

impl ActiveWindow {
    fn new() -> Self {
        Self {
            label: Mutex::new(String::new()),
            seq: AtomicU64::new(0),
            swap: Mutex::new(()),
        }
    }

    fn next_label(&self) -> (u64, String) {
        let seq = self.seq.fetch_add(1, Ordering::Relaxed) + 1;
        (seq, format!("main-{seq}"))
    }

    fn get(&self) -> String {
        self.label
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn set(&self, next: String) -> String {
        let mut guard = self.label.lock().unwrap_or_else(PoisonError::into_inner);
        std::mem::replace(&mut *guard, next)
    }
}

pub(crate) fn active_label(app: &AppHandle) -> Option<String> {
    let state = app.try_state::<ActiveWindow>()?;
    let label = state.get();
    (!label.is_empty()).then_some(label)
}

pub(crate) fn active_window(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    let label = active_label(app)?;
    app.get_webview_window(&label)
}

pub(crate) fn is_active_window(app: &AppHandle, label: &str) -> bool {
    active_label(app).as_deref() == Some(label)
}

#[cfg(all(feature = "validation", any(target_os = "macos", target_os = "ios")))]
pub(crate) fn clear_site_data(
    identifier: &[u8; 16],
    ctx: *mut std::ffi::c_void,
    done: extern "C" fn(*mut std::ffi::c_void),
) {
    extern "C" {
        fn lq_clear_site_data(
            identifier: *const u8,
            ctx: *mut std::ffi::c_void,
            done: extern "C" fn(*mut std::ffi::c_void),
        );
    }
    unsafe { lq_clear_site_data(identifier.as_ptr(), ctx, done) };
}

#[cfg(any(target_os = "macos", target_os = "ios"))]
fn teardown_webview(window: &tauri::WebviewWindow) {
    extern "C" {
        fn lq_teardown_webview(view: *mut std::ffi::c_void);
    }
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    if window
        .with_webview(move |view| {
            unsafe { lq_teardown_webview(view.inner()) };
            let _ = tx.send(());
        })
        .is_ok()
    {
        let _ = rx.recv_timeout(std::time::Duration::from_secs(2));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(feature = "validation")]
    std::hint::black_box("LQ_VALIDATION_MARKER");
    let mut context: tauri::Context = tauri::generate_context!();
    // 파일 이름에는 쌍점을 쓰지 못한다. 메뉴의 앱 정보와 오류 글에는 창 제목의 이름을 쓴다.
    let title = context.config().app.windows[0].title.clone();
    context.package_info_mut().name = title.clone();

    platform::builder(tauri::Builder::default())
        // 이름이 tauri 인 처리기를 등록하면 묶인 자원 대신 이것이 앱 안 주소에 답한다.
        .register_asynchronous_uri_scheme_protocol("tauri", |context, request, responder| {
            let app = context.app_handle().clone();
            let caller = context.webview_label().to_owned();
            // 온 차례를 지켜야 하는 말은 작업 스레드에 넘기지 않고 바로 받는다.
            if let Some(response) = platform::at_once(&app, &request) {
                return responder.respond(response);
            }
            tauri::async_runtime::spawn_blocking(move || {
                let game = app.state::<Game>();
                if let Some(response) = game.reader.respond(&app, &caller, &request) {
                    return responder.respond(response);
                }
                if let Some((response, old)) = open_page(&app, &caller, &request) {
                    responder.respond(response);
                    teardown_old(&app, old);
                    return;
                }
                if let Some(response) = platform::respond(&app, &request) {
                    return responder.respond(response);
                }
                let response = game
                    .progress
                    .respond(&request)
                    .unwrap_or_else(|| web::respond(&game.web, &request, platform::standalone_mode()));
                platform::answered(&request, &response);
                responder.respond(response);
            });
        })
        .setup(|app| {
            app.manage(ActiveWindow::new());
            let folder = app.path().app_data_dir()?.join("progress");
            let web = app.path().resource_dir()?.join("web");
            app.manage(Game {
                reader: reader::Reader::load(&web),
                web,
                progress: progress::Progress::new(platform::progress(app, folder)?),
            });
            platform::launch(app)?;
            Ok(())
        })
        .build(context)
        .unwrap_or_else(|error| panic!("{title} 창을 열지 못했습니다: {error}"))
        .run(platform::event);
}

/// 설정에 적힌 창 하나를 연다. 서울 지도 밖의 주소와 새 창은 열지 않는다. 아이폰에서는 떨어졌던 화면이 다시 붙을 때도 부른다.
pub(crate) fn open<M: Manager<Wry>>(app: &M) -> tauri::Result<()> {
    let state = app.state::<ActiveWindow>();
    let _swap = state.swap.lock().unwrap_or_else(PoisonError::into_inner);
    let (_, label) = state.next_label();
    let mut settings = app.config().app.windows[0].to_owned();
    platform::prepare(app, &mut settings);
    settings.label = label.clone();
    settings.focus = true;

    let game = WebviewWindowBuilder::from_config(app, &settings)?
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_navigation(|url| web::navigation_allowed(url, platform::standalone_mode()));
    let created = platform::dress(app, game).build()?;
    state.set(label);
    platform::opened(&created)
}

fn open_page(
    app: &AppHandle,
    caller_label: &str,
    request: &Request<Vec<u8>>,
) -> Option<(tauri::http::Response<Vec<u8>>, Option<tauri::WebviewWindow>)> {
    if !web::is_open_page_path(request.uri().path()) {
        return None;
    }
    if request.method() != Method::POST {
        return Some((web::plain(StatusCode::METHOD_NOT_ALLOWED), None));
    }
    if !is_active_window(app, caller_label) {
        return Some((web::plain(StatusCode::FORBIDDEN), None));
    }
    let mode = platform::standalone_mode();
    let parsed = match web::parse_open_page(request.body(), mode) {
        Ok(parsed) => parsed,
        Err(status) => return Some((web::plain(status), None)),
    };

    let state = app.state::<ActiveWindow>();
    let _swap = state.swap.lock().unwrap_or_else(PoisonError::into_inner);
    if state.get() != caller_label {
        return Some((web::plain(StatusCode::CONFLICT), None));
    }
    let Some(current) = app.get_webview_window(caller_label) else {
        return Some((web::plain(StatusCode::FORBIDDEN), None));
    };
    let Ok(current_url) = current.url() else {
        return Some((web::plain(StatusCode::FORBIDDEN), None));
    };
    let current_allowed = if mode.is_some() { web::navigation_allowed(&current_url, mode) } else { web::allowed(&current_url) };
    if !current_allowed || !web::same_origin(&parsed.url, &current_url) {
        return Some((web::plain(StatusCode::FORBIDDEN), None));
    }

    let (seq, label) = state.next_label();
    let mut settings = app.config().app.windows[0].to_owned();
    platform::prepare(app, &mut settings);
    settings.label = label.clone();
    settings.focus = true;
    settings.url = tauri::utils::config::WebviewUrl::CustomProtocol(parsed.url);
    #[cfg(desktop)]
    if let Ok(fullscreen) = current.is_fullscreen() {
        settings.fullscreen = fullscreen;
        if !fullscreen {
            if let (Ok(size), Ok(scale)) = (current.inner_size(), current.scale_factor()) {
                let logical = size.to_logical::<f64>(scale);
                if logical.width > 0.0 && logical.height > 0.0 {
                    settings.width = logical.width;
                    settings.height = logical.height;
                }
            }
        }
    }

    let script = web::handoff_script(seq, &parsed.session, parsed.state.as_ref());
    let Ok(game) = WebviewWindowBuilder::from_config(app, &settings) else {
        return Some((web::plain(StatusCode::INTERNAL_SERVER_ERROR), None));
    };
    let game = game
        .initialization_script(script)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_navigation(move |url| web::navigation_allowed(url, mode));
    let Ok(created) = platform::dress(app, game).build() else {
        return Some((web::plain(StatusCode::INTERNAL_SERVER_ERROR), None));
    };
    let old_label = state.set(label);
    let _ = platform::opened(&created);
    let old = (old_label != state.get())
        .then(|| app.get_webview_window(&old_label))
        .flatten();
    Some((web::plain(StatusCode::NO_CONTENT), old))
}

fn teardown_old(app: &AppHandle, old: Option<tauri::WebviewWindow>) {
    let Some(old) = old else {
        return;
    };
    #[cfg(all(target_os = "ios", feature = "validation"))]
    platform::clear_overlays(&old);
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    teardown_webview(&old);
    #[cfg(desktop)]
    for wv in old.as_ref().window().webviews() {
        let _ = wv.close();
    }
    let _ = old.destroy();
    let _ = app;
}
