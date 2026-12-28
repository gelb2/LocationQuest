// 맥, 윈도, 아이폰, 아이패드 앱이 함께 쓰는 시작 코드. 창 하나를 열고, 앱 안 주소에 자원 폴더의 웹 파일과 진행 기록으로 답한다.
// 한쪽에만 있는 동작은 그 플랫폼 폴더가 맡는다. 두 폴더가 같은 이름의 함수를 내놓고, 여기서는 어느 쪽인지 묻지 않는다.
use std::path::PathBuf;
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::{Manager, Wry};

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut context: tauri::Context = tauri::generate_context!();
    // 파일 이름에는 쌍점을 쓰지 못한다. 메뉴의 앱 정보와 오류 글에는 창 제목의 이름을 쓴다.
    let title = context.config().app.windows[0].title.clone();
    context.package_info_mut().name = title.clone();

    platform::builder(tauri::Builder::default())
        // 이름이 tauri 인 처리기를 등록하면 묶인 자원 대신 이것이 앱 안 주소에 답한다.
        .register_asynchronous_uri_scheme_protocol("tauri", |context, request, responder| {
            let app = context.app_handle().clone();
            let main = context.webview_label() == "main";
            // 온 차례를 지켜야 하는 말은 작업 스레드에 넘기지 않고 바로 받는다.
            if let Some(response) = platform::at_once(&app, &request) {
                return responder.respond(response);
            }
            tauri::async_runtime::spawn_blocking(move || {
                let game = app.state::<Game>();
                if let Some(response) = game.reader.respond(&app, main, &request) {
                    return responder.respond(response);
                }
                if let Some(response) = platform::respond(&app, &request) {
                    return responder.respond(response);
                }
                let response = game
                    .progress
                    .respond(&request)
                    .unwrap_or_else(|| web::respond(&game.web, &request));
                platform::answered(&request, &response);
                responder.respond(response);
            });
        })
        .setup(|app| {
            let folder = app.path().app_data_dir()?.join("progress");
            let web = app.path().resource_dir()?.join("web");
            app.manage(Game {
                reader: reader::Reader::load(&web),
                web,
                progress: progress::Progress::new(platform::progress(app, folder)?),
            });
            open(app)?;
            Ok(())
        })
        .build(context)
        .unwrap_or_else(|error| panic!("{title} 창을 열지 못했습니다: {error}"))
        .run(platform::event);
}

/// 설정에 적힌 창 하나를 연다. 서울 지도 밖의 주소와 새 창은 열지 않는다. 아이폰에서는 떨어졌던 화면이 다시 붙을 때도 부른다.
fn open<M: Manager<Wry>>(app: &M) -> tauri::Result<()> {
    let mut settings = app.config().app.windows[0].to_owned();
    platform::prepare(app, &mut settings);
    settings.focus = true;

    let game = WebviewWindowBuilder::from_config(app, &settings)?
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_navigation(|url| {
            web::allowed(url) && (cfg!(feature = "validation") || web::regular(url))
        });
    platform::opened(&platform::dress(app, game).build()?)
}
