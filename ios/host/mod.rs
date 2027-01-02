// 아이폰과 아이패드에만 있는 동작. tauri/src-tauri/src/lib.rs 가 부른다. 맥과 윈도는 desktop/tauri/src/mod.rs 가 같은 이름의 함수를 내놓는다.
use std::path::PathBuf;
#[cfg(not(feature = "validation"))]
use std::{
    sync::{Mutex, PoisonError},
    time::Instant,
};
use tauri::http::{Request, Response};
use tauri::utils::config::WindowConfig;
use tauri::webview::{PageLoadEvent, WebviewWindowBuilder};
use tauri::{App, AppHandle, Builder, Manager, RunEvent, WebviewWindow, WindowEvent, Wry};

use crate::entry::EntryMode;

mod entry;
#[cfg(not(feature = "validation"))]
mod revive;
mod screen;
#[cfg(feature = "validation")]
mod validation;

const ENTRY: EntryMode = EntryMode::built();

pub fn standalone_mode() -> Option<&'static str> {
    ENTRY.standalone_mode()
}

pub(crate) fn source_reader(window: &WebviewWindow, command: crate::reader::Command) -> i32 {
    crate::reader::apple(window, command)
}

pub fn builder(builder: Builder<Wry>) -> Builder<Wry> {
    builder.on_web_content_process_terminate(|page| {
        let app = page.app_handle();
        if !crate::is_active_window(app, page.label()) {
            return;
        }
        #[cfg(feature = "validation")]
        validation::died(app);
        // 아이콘으로 연 시험판의 첫 화면은 validation이 따로 살핀다.
        #[cfg(not(feature = "validation"))]
        revived(app, |watch| watch.died(Instant::now()));
    })
}

#[cfg(not(feature = "validation"))]
static WATCH: Mutex<revive::Watch> = Mutex::new(revive::Watch::new());

#[cfg(not(feature = "validation"))]
fn revived(app: &AppHandle, ask: impl FnOnce(&mut revive::Watch) -> revive::Next) {
    let next = ask(&mut WATCH.lock().unwrap_or_else(PoisonError::into_inner));
    let Some(window) = crate::active_window(app) else {
        return;
    };
    let _ = match next {
        revive::Next::Nothing => Ok(()),
        revive::Next::Reload => window.reload(),
        revive::Next::Home => match ENTRY.recovery_url().parse::<tauri::Url>() {
            Ok(home) => window.navigate(home),
            Err(_) => window.reload(),
        },
    };
}

pub fn event(app: &AppHandle, event: RunEvent) {
    match event {
        // 화면이 떨어지면 타우리는 마지막 창이 닫힌 것으로 알고 끝내려 한다. 앱을 끝내는 것은 iOS 가 정한다.
        RunEvent::ExitRequested {
            code: None, api, ..
        } => api.prevent_exit(),
        // iOS 가 뒤에 있던 화면을 버렸다가 다시 붙였다. 새 창을 만들어 준다. 바깥 모니터가 붙은 것이면 창이 이미 있다.
        RunEvent::SceneRequested { .. }
            if crate::active_window(app).is_none() && ready_to_open() =>
        {
            let _ = crate::open(app);
        }
        RunEvent::WindowEvent { event, .. } => {
            let front = match event {
                WindowEvent::Focused(front) => front,
                WindowEvent::Resumed => true,
                WindowEvent::Suspended => false,
                _ => return,
            };
            #[cfg(feature = "validation")]
            validation::front(app, front);
            #[cfg(not(feature = "validation"))]
            revived(app, |watch| watch.front(front, Instant::now()));
        }
        _ => {}
    }
}

fn ready_to_open() -> bool {
    #[cfg(feature = "validation")]
    return validation::is_cleared();
    #[cfg(not(feature = "validation"))]
    true
}

/// 첫 창을 연다. 시험판은 사이트 저장 정리가 끝난 뒤 연다.
pub fn launch(app: &App) -> tauri::Result<()> {
    #[cfg(feature = "validation")]
    return validation::launch(app);
    #[cfg(not(feature = "validation"))]
    crate::open(app)
}

/// 온 차례대로 받을 요청. 시험판의 말만 그렇다.
pub fn at_once(_app: &AppHandle, _request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    #[cfg(feature = "validation")]
    return validation::at_once(_app, _request);
    #[cfg(not(feature = "validation"))]
    None
}

/// 진행 기록을 둘 폴더. 앱의 저장 자리이고 앱을 지울 때까지 남는다. 시험판은 켤 때마다 비운다.
pub fn progress(_app: &App, folder: PathBuf) -> Result<PathBuf, Box<dyn std::error::Error>> {
    #[cfg(feature = "validation")]
    validation::start(_app, &folder)?;
    Ok(folder)
}

/// 웹 파일과 진행 기록보다 먼저 받을 주소.
pub fn respond(_app: &AppHandle, _request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    #[cfg(feature = "validation")]
    return validation::respond(_app, _request);
    #[cfg(not(feature = "validation"))]
    None
}

pub fn answered(_: &Request<Vec<u8>>, _: &Response<Vec<u8>>) {}

/// 창을 만들기 전에 설정을 고친다.
pub fn prepare<M: Manager<Wry>>(_app: &M, _settings: &mut WindowConfig) {
    #[cfg(feature = "validation")]
    validation::prepare(_app, _settings);
    if let Some(url) = ENTRY.standalone_url() {
        _settings.url = tauri::utils::config::WebviewUrl::CustomProtocol(
            url.parse().expect("valid standalone entry URL"),
        );
    }
}

/// 창에 이 플랫폼의 대본을 넣는다.
pub fn dress<'a, M: Manager<Wry>>(
    _app: &M,
    game: WebviewWindowBuilder<'a, Wry, M>,
) -> WebviewWindowBuilder<'a, Wry, M> {
    let game = game.on_page_load(|window, load| {
        let ready = load.event() == PageLoadEvent::Finished;
        let _ = window.with_webview(move |view| screen::page(&view, ready));
        #[cfg(feature = "validation")]
        {
            if load.url().path() == "/game-map/home.html" {
                validation::home(window.app_handle(), ready);
            }
            if ready {
                validation::loaded(window.app_handle());
            }
        }
    });
    #[cfg(feature = "validation")]
    let game = validation::dress(_app, game);
    match ENTRY.initialization() {
        Some(script) => game.initialization_script(script),
        None => game,
    }
}

pub fn opened(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|view| screen::window(&view))?;
    #[cfg(feature = "validation")]
    let win = window.clone();
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    window.app_handle().run_on_main_thread(move || {
        screen::start();
        #[cfg(feature = "validation")]
        validation::opened(&win);
        let _ = tx.send(());
    })?;
    let _ = rx.recv();
    Ok(())
}

#[cfg(feature = "validation")]
pub(crate) fn clear_overlays(window: &WebviewWindow) {
    validation::clear_overlays(window);
}
