#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::Manager;

mod progress;
#[cfg(feature = "validation")]
mod validation;
mod web;

// 앞 이름으로 깐 앱의 번들 ID. 그 저장 폴더는 읽기만 한다.
const FORMER: &str = "com.gelb2.locationquest";

struct Desktop {
    web: PathBuf,
    progress: progress::Progress,
}

// 앱 안 주소 중 이 명령만 기본 창의 전체 화면 상태를 바꿀 수 있다.
fn fullscreen(app: &tauri::AppHandle) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::StatusCode;
    let switched = app.get_webview_window("main").is_some_and(|window| {
        window
            .is_fullscreen()
            .and_then(|active| window.set_fullscreen(!active))
            .is_ok()
    });
    let mut response = tauri::http::Response::new(vec![]);
    *response.status_mut() = if switched {
        StatusCode::NO_CONTENT
    } else {
        StatusCode::INTERNAL_SERVER_ERROR
    };
    response
}

fn main() {
    let mut context: tauri::Context = tauri::generate_context!();
    // 파일 이름에는 쌍점을 쓰지 못한다. 메뉴의 앱 정보와 오류 글에는 창 제목의 이름을 쓴다.
    let title = context.config().app.windows[0].title.clone();
    context.package_info_mut().name = title.clone();

    tauri::Builder::default()
        // 이름이 tauri 인 처리기를 등록하면 묶인 자원 대신 이것이 앱 안 주소에 답한다.
        .register_asynchronous_uri_scheme_protocol("tauri", |context, request, responder| {
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                #[cfg(feature = "validation")]
                if let Some(response) = validation::respond(&app, &request) {
                    return responder.respond(response);
                }
                let desktop = app.state::<Desktop>();
                let response = if request.method() == tauri::http::Method::POST
                    && request.uri().path() == "/__desktop/fullscreen"
                {
                    fullscreen(&app)
                } else {
                    desktop
                        .progress
                        .respond(&request)
                        .unwrap_or_else(|| web::respond(&desktop.web, &request))
                };
                #[cfg(feature = "validation")]
                validation::watch(&request, &response);
                responder.respond(response);
            });
        })
        .setup(|app| {
            let folder = app.path().app_data_dir()?.join("progress");
            // 앞 이름의 진행 기록을 처음 켤 때 한 번 옮겨 적는다. 옮기지 못해도 게임은 연다.
            if !cfg!(feature = "validation") {
                let former = app.path().data_dir()?.join(FORMER).join("progress");
                let _ = progress::inherit(&former, &folder);
            }
            #[cfg(feature = "validation")]
            let folder = validation::progress(app, folder)?;
            app.manage(Desktop {
                web: app.path().resource_dir()?.join("web"),
                progress: progress::Progress::new(folder),
            });
            open(app)?;
            Ok(())
        })
        .run(context)
        .unwrap_or_else(|error| panic!("{title} 창을 열지 못했습니다: {error}"));
}

/// 설정에 적힌 창 하나를 연다. 서울 지도 밖의 주소와 새 창은 열지 않는다.
fn open(app: &tauri::App) -> tauri::Result<()> {
    let mut settings = app.config().app.windows[0].to_owned();
    #[cfg(feature = "validation")]
    validation::prepare(app, &mut settings);
    settings.focus = true;

    let game = WebviewWindowBuilder::from_config(app, &settings)?
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .initialization_script(include_str!("../../web/fullscreen.js"))
        .on_navigation(|url| {
            web::allowed(url) && (cfg!(feature = "validation") || web::regular(url))
        });
    #[cfg(feature = "validation")]
    let game = {
        validation::started();
        game.incognito(validation::fresh())
            .initialization_script(validation::script(app))
    };
    game.build()?.set_focus()
}
