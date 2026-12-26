#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;
use tauri::{webview::NewWindowResponse, Manager};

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
            let config = app.config().app.windows[0].clone();
            #[cfg(feature = "validation")]
            let config = validation::window(app, config);
            #[cfg(feature = "validation")]
            validation::started();
            let window = tauri::WebviewWindowBuilder::from_config(app, &config)?
                .on_navigation(|url| {
                    web::allowed(url.scheme(), url.host_str(), url.path(), url.query())
                })
                .on_new_window(|_, _| NewWindowResponse::Deny);
            #[cfg(feature = "validation")]
            let window = window
                .initialization_script(validation::script())
                .incognito(validation::fresh());
            let window = window.build()?;
            window.set_focus()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("LocationQuest 창을 열지 못했습니다.");
}
