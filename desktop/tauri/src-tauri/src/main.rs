#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;
use tauri::webview::{NewWindowResponse, WebviewWindowBuilder};
use tauri::Manager;

#[cfg(feature = "validation")]
mod validation;
mod web;

fn main() {
    tauri::Builder::default()
        // 이름이 tauri 인 처리기를 등록하면 묶인 자원 대신 이것이 앱 안 주소에 답한다.
        .register_asynchronous_uri_scheme_protocol("tauri", |context, request, responder| {
            let root = context
                .app_handle()
                .state::<Arc<std::path::PathBuf>>()
                .inner()
                .clone();
            #[cfg(feature = "validation")]
            let app = context.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                #[cfg(feature = "validation")]
                if let Some(response) = validation::respond(&app, &request) {
                    return responder.respond(response);
                }
                let response = web::respond(&root, &request);
                #[cfg(feature = "validation")]
                validation::watch(&request, &response);
                responder.respond(response);
            });
        })
        .setup(|app| {
            app.manage(Arc::new(app.path().resource_dir()?.join("web")));
            open(app)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("LocationQuest 창을 열지 못했습니다.");
}

/// 설정에 적힌 창 하나를 연다. 서울 지도 밖의 주소와 새 창은 열지 않는다.
fn open(app: &tauri::App) -> tauri::Result<()> {
    let mut settings = app.config().app.windows[0].to_owned();
    #[cfg(feature = "validation")]
    validation::prepare(app, &mut settings);
    settings.focus = true;
    #[allow(unused_mut)]
    let mut game = WebviewWindowBuilder::from_config(app, &settings)?
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .on_navigation(web::allowed);
    #[cfg(feature = "validation")]
    {
        game = game
            .incognito(validation::fresh())
            .initialization_script(validation::script());
        validation::started();
    }
    game.build()?.set_focus()
}
