// 정본: ../../../WEB-ARCHITECTURE-CANON.md#행사와-명소의-원문
use std::collections::HashMap;
use std::path::Path;
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::{AppHandle, Url};

const PATH: &str = "/__source-reader";

#[derive(Default)]
pub struct Reader {
    origin: Option<Url>,
    records: HashMap<String, Option<String>>,
}

impl Reader {
    pub fn load(web: &Path) -> Self {
        let Ok(input) = std::fs::read(web.join("seoul-events/reader-index.json")) else {
            return Self::default();
        };
        let Ok(mut index) = serde_json::from_slice::<serde_json::Value>(&input) else {
            return Self::default();
        };
        Self {
            origin: index["origin"]
                .as_str()
                .and_then(web_address)
                .filter(|url| {
                    url.scheme() == "https"
                        && url.path() == "/"
                        && url.query().is_none()
                        && url.fragment().is_none()
                }),
            records: serde_json::from_value(index["records"].take()).unwrap_or_default(),
        }
    }

    pub fn respond(
        &self,
        app: &AppHandle,
        caller: &str,
        request: &Request<Vec<u8>>,
    ) -> Option<Response<Vec<u8>>> {
        if request.uri().path() != PATH {
            return None;
        }
        Some(self.perform(app, caller, request))
    }

    fn perform(
        &self,
        app: &AppHandle,
        caller: &str,
        request: &Request<Vec<u8>>,
    ) -> Response<Vec<u8>> {
        use crate::web::plain;
        if request.method() != Method::POST {
            return plain(StatusCode::METHOD_NOT_ALLOWED);
        }
        if request
            .headers()
            .get("X-LQ-Source-Reader")
            .and_then(|value| value.to_str().ok())
            != Some("1")
            || request.body().len() > 1400
        {
            return plain(StatusCode::FORBIDDEN);
        }
        let Some(window) = crate::active_window(app) else {
            return plain(StatusCode::FORBIDDEN);
        };
        if window.label() != caller || !crate::is_active_window(app, caller) {
            return plain(StatusCode::FORBIDDEN);
        }
        if !window.url().is_ok_and(|url| crate::web::allowed(&url)) {
            return plain(StatusCode::FORBIDDEN);
        }
        let Ok(body) = serde_json::from_slice::<serde_json::Value>(request.body()) else {
            return plain(StatusCode::BAD_REQUEST);
        };
        let Some(command) = self.command(&body) else {
            return plain(StatusCode::BAD_REQUEST);
        };
        let result = crate::platform::source_reader(&window, command);
        let body = serde_json::to_vec(&serde_json::json!({
            "ok": result & 1 != 0,
            "loading": result & 2 != 0,
            "back": result & 4 != 0,
            "forward": result & 8 != 0,
            "failed": result & 16 != 0,
        }))
        .unwrap_or_default();
        Response::builder()
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::CACHE_CONTROL, "no-store")
            .body(body)
            .unwrap_or_else(|_| plain(StatusCode::INTERNAL_SERVER_ERROR))
    }

    fn command(&self, body: &serde_json::Value) -> Option<Command> {
        let lang = body["lang"].as_str()?;
        let district = body["district"].as_str()?;
        let id = body["id"].as_str()?;
        let token = body["token"].as_str()?;
        let operation = body["op"].as_str()?;
        if !["ko", "en", "ja", "de"].contains(&lang)
            || district.is_empty()
            || !district.bytes().all(|b| b.is_ascii_lowercase())
            || id.is_empty()
            || id.len() > 180
            || token.is_empty()
            || token.len() > 80
            || !token.bytes().all(|b| b.is_ascii_alphanumeric())
        {
            return None;
        }
        let path = format!("/{lang}/seoul/{district}#{}", encode(id, true));
        let original = self.records.get(&path)?.as_deref().and_then(web_address);
        let share = self.origin.as_ref()?.join(&path).ok()?;
        let frame = match operation {
            "open" | "frame" => Some(screen(&body["frame"])?),
            "state" | "close" | "back" | "forward" | "external" | "share" | "copy" | "line" => None,
            _ => return None,
        };
        if operation == "open" && !original.as_ref().is_some_and(|url| url.scheme() == "https") {
            return None;
        }
        if operation == "external" && original.is_none() {
            return None;
        }
        let share = if operation == "line" {
            format!(
                "https://line.me/R/share?text={}",
                encode(share.as_str(), false)
            )
        } else {
            share.into()
        };
        Some(Command {
            operation: operation.into(),
            token: token.into(),
            original,
            share,
            frame,
        })
    }
}

fn screen(value: &serde_json::Value) -> Option<[f64; 6]> {
    let input = value.as_array()?;
    if input.len() != 6 {
        return None;
    }
    let mut frame = [0.0; 6];
    for (out, input) in frame.iter_mut().zip(input) {
        *out = input.as_f64().filter(|n| (0.0..=20_000.0).contains(n))?;
    }
    let [x, y, width, height, full_width, full_height] = frame;
    (width >= 12.0
        && height >= 12.0
        && x + width <= full_width + 1.0
        && y + height <= full_height + 1.0)
        .then_some(frame)
}

fn web_address(text: &str) -> Option<Url> {
    let url = Url::parse(text).ok()?;
    let domain = url.domain()?;
    let host = domain.trim_end_matches('.');
    (matches!(url.scheme(), "http" | "https")
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && host.contains('.')
        && !["localhost", "local", "lan", "internal", "home"].contains(&host.rsplit('.').next()?))
    .then_some(url)
}

fn encode(input: &str, component: bool) -> String {
    use std::fmt::Write;
    let allowed = if component { "-_.!~*'()" } else { "-_.~" };
    let mut encoded = String::new();
    for byte in input.bytes() {
        if byte.is_ascii_alphanumeric() || allowed.as_bytes().contains(&byte) {
            encoded.push(char::from(byte));
        } else {
            let _ = write!(encoded, "%{byte:02X}");
        }
    }
    encoded
}

pub(crate) struct Command {
    pub operation: String,
    pub token: String,
    pub original: Option<Url>,
    pub share: String,
    pub frame: Option<[f64; 6]>,
}

#[cfg(any(target_os = "macos", target_os = "ios"))]
pub(crate) fn apple(window: &tauri::WebviewWindow, command: Command) -> i32 {
    use std::ffi::{c_char, c_void, CString};
    use std::time::Duration;

    extern "C" {
        fn lq_source_reader(
            host: *mut c_void,
            operation: *const c_char,
            token: *const c_char,
            original: *const c_char,
            share: *const c_char,
            frame: *const f64,
        ) -> i32;
    }
    let (answer, result) = std::sync::mpsc::sync_channel(1);
    let sent = window.with_webview(move |host| {
        let op = CString::new(command.operation).expect("reader operation");
        let token = CString::new(command.token).expect("reader token");
        let original = command
            .original
            .and_then(|url| CString::new(url.as_str()).ok());
        let share = CString::new(command.share).expect("reader URL");
        let frame = command
            .frame
            .as_ref()
            .map_or(std::ptr::null(), |f| f.as_ptr());
        let original = original
            .as_ref()
            .map_or(std::ptr::null(), |url| url.as_ptr());
        // with_webview holds the game's view on the main thread for the call.
        let flags = unsafe {
            lq_source_reader(
                host.inner(),
                op.as_ptr(),
                token.as_ptr(),
                original,
                share.as_ptr(),
                frame,
            )
        };
        let _ = answer.send(flags);
    });
    if sent.is_err() {
        return 0;
    }
    result
        .recv_timeout(Duration::from_secs(3))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_only_the_bundled_original_and_builds_the_public_item_share() {
        let reader = Reader {
            origin: Some("https://example.test/".parse().unwrap()),
            records: [
                (
                    "/ko/seoul/dobong#sight-1".into(),
                    Some("https://source.example/p".into()),
                ),
                ("/ko/seoul/dobong#market-1".into(), None),
            ]
            .into(),
        };
        let item = |id, op| {
            serde_json::json!({
                "id": id, "district": "dobong", "lang": "ko", "token": "session1", "op": op,
                "frame": [10, 20, 300, 200, 320, 240],
                "url": "https://elsewhere.example/",
            })
        };
        assert_eq!(
            reader
                .command(&item("sight-1", "open"))
                .unwrap()
                .original
                .unwrap()
                .as_str(),
            "https://source.example/p"
        );
        assert_eq!(
            reader.command(&item("market-1", "share")).unwrap().share,
            "https://example.test/ko/seoul/dobong#market-1"
        );
        assert!(reader.command(&item("market-1", "open")).is_none());
        assert!(reader.command(&item("missing", "external")).is_none());
        assert!(reader.command(&item("sight-1", "arbitrary")).is_none());
    }
}
