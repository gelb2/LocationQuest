// 맥과 윈도에만 있는 동작. tauri/src-tauri/src/lib.rs 가 부른다.
use std::path::PathBuf;
use tauri::http::{Method, Request, Response, StatusCode};
use tauri::utils::config::WindowConfig;
use tauri::webview::WebviewWindowBuilder;
use tauri::{App, AppHandle, Builder, Manager, RunEvent, WebviewWindow, Wry};

#[cfg(feature = "validation")]
mod validation;

// 앞 이름으로 깐 앱의 번들 ID. 그 저장 폴더는 읽기만 한다.
const FORMER: &str = "com.gelb2.locationquest";

#[cfg(target_os = "macos")]
pub(crate) fn source_reader(window: &WebviewWindow, command: crate::reader::Command) -> i32 {
    crate::reader::apple(window, command)
}

#[cfg(target_os = "windows")]
pub(crate) fn source_reader(_: &WebviewWindow, command: crate::reader::Command) -> i32 {
    use std::ffi::c_void;

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteW(window: *mut c_void, verb: *const u16, file: *const u16,
            parameters: *const u16, directory: *const u16, show: i32) -> *mut c_void;
    }

    let address = match command.operation.as_str() {
        "external" => match &command.original { Some(url) => url.as_str(), None => return 0 },
        "line" => &command.share,
        _ => return 0,
    };
    let wide = address.encode_utf16().chain([0]).collect::<Vec<_>>();
    // Pass the verified URL to the system browser association as a single argument.
    let opened = unsafe {
        ShellExecuteW(std::ptr::null_mut(), std::ptr::null(), wide.as_ptr(),
            std::ptr::null(), std::ptr::null(), 1)
    };
    i32::from(opened as usize > 32)
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub(crate) fn source_reader(_: &WebviewWindow, _: crate::reader::Command) -> i32 {
    0
}

pub fn builder(builder: Builder<Wry>) -> Builder<Wry> {
    builder
}

pub fn event(_: &AppHandle, _: RunEvent) {}

/// 첫 창을 연다. 맥 시험판은 사이트 저장 정리가 끝난 뒤 연다.
pub fn launch(app: &App) -> tauri::Result<()> {
    #[cfg(feature = "validation")]
    return validation::launch(app);
    #[cfg(not(feature = "validation"))]
    crate::open(app)
}

/// 온 차례대로 받을 요청이 없다.
pub fn at_once(_: &AppHandle, _: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    None
}

/// 진행 기록을 둘 폴더. 앞 이름의 진행 기록을 처음 켤 때 한 번 옮겨 적는다. 옮기지 못해도 게임은 연다.
pub fn progress(app: &App, folder: PathBuf) -> Result<PathBuf, Box<dyn std::error::Error>> {
    if !cfg!(feature = "validation") {
        let former = app.path().data_dir()?.join(FORMER).join("progress");
        let _ = crate::progress::inherit(&former, &folder);
    }
    #[cfg(feature = "validation")]
    let folder = validation::progress(app, folder)?;
    Ok(folder)
}

/// 웹 파일과 진행 기록보다 먼저 받을 주소.
pub fn respond(app: &AppHandle, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    #[cfg(feature = "validation")]
    if let Some(response) = validation::respond(app, request) {
        return Some(response);
    }
    if request.method() != Method::POST || request.uri().path() != "/__desktop/fullscreen" {
        return None;
    }
    let response = fullscreen(app);
    answered(request, &response);
    Some(response)
}

/// 답한 뒤에 한 번. 검증판이 없는 파일을 적는다.
pub fn answered(_request: &Request<Vec<u8>>, _response: &Response<Vec<u8>>) {
    #[cfg(feature = "validation")]
    validation::watch(_request, _response);
}

// 앱 안 주소 중 이 명령만 기본 창의 전체 화면 상태를 바꿀 수 있다.
fn fullscreen(app: &AppHandle) -> Response<Vec<u8>> {
    let switched = crate::active_window(app).is_some_and(|window| {
        window
            .is_fullscreen()
            .and_then(|active| window.set_fullscreen(!active))
            .is_ok()
    });
    let mut response = Response::new(vec![]);
    *response.status_mut() = if switched {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::INTERNAL_SERVER_ERROR
    };
    response
}

/// 창을 만들기 전에 설정을 고친다.
pub fn standalone_entry() -> Option<&'static str> {
    None
}

pub fn prepare<M: Manager<Wry>>(_app: &M, _settings: &mut WindowConfig) {
    #[cfg(feature = "validation")]
    validation::prepare(_app, _settings);
}

/// 창에 이 플랫폼의 대본을 넣는다.
pub fn dress<'a, M: Manager<Wry>>(
    _app: &M,
    game: WebviewWindowBuilder<'a, Wry, M>,
) -> WebviewWindowBuilder<'a, Wry, M> {
    let game = game.initialization_script(include_str!("fullscreen.js"));
    #[cfg(feature = "validation")]
    let game = {
        validation::started();
        #[cfg(target_os = "macos")]
        let game = game.data_store_identifier(validation::DATA_STORE_ID);
        #[cfg(not(target_os = "macos"))]
        let game = game.incognito(validation::fresh());
        game.initialization_script(validation::script(_app))
    };
    game
}

pub fn opened(window: &WebviewWindow) -> tauri::Result<()> {
    window.set_focus()
}
