// 웹 화면이 부르는 파일을 앱의 묶음에서 준다. 묶음은 ios/scripts/pack.mjs 가 만든다. 내용이 같은 파일은 판이 여럿이어도 한 벌만 있다.
// Documents/web/<판> 에 같은 이름이 있으면 그것을 먼저 준다(코드만 바꿔 다시 잴 때 쓴다).
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::http::{Request, Response, StatusCode};

const PAGE: &str = "/game-map/index.html";

pub struct Pack {
    pub root: PathBuf,
    /// 묶음에 든 판의 이름. 묶은 차례 그대로다.
    pub builds: Vec<String>,
    pub build: String,
    newer: PathBuf,
    /// 이 판의 주소와 묶음 속 파일을 잇는 표.
    list: HashMap<String, String>,
    answers: HashMap<String, String>,
    asked: Mutex<Vec<(f64, String)>>,
    missing: Mutex<Vec<String>>,
}

/// 묶음의 표. 없거나 읽지 못하면 빈 것으로 본다.
macro_rules! table {
    ($file:expr) => {
        std::fs::read($file)
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    };
}

impl Pack {
    pub fn open(root: PathBuf, newer: PathBuf, wanted: Option<&str>) -> Self {
        let builds: Vec<String> = table!(root.join("builds.json"));
        let build = wanted.map_or_else(
            || builds.first().cloned().unwrap_or_default(),
            str::to_owned,
        );
        let known = builds.contains(&build);
        Self {
            newer: newer.join(if known { build.as_str() } else { "-" }),
            list: if known {
                table!(root.join("builds").join(format!("{build}.json")))
            } else {
                HashMap::new()
            },
            answers: table!(root.join("api.json")),
            asked: Mutex::default(),
            missing: Mutex::default(),
            root,
            builds,
            build,
        }
    }

    pub fn has_page(&self) -> bool {
        let explore = self.place("/game-map/explore.html").is_some();
        let battle = self.place("/game-map/battle.html").is_some();
        self.place(PAGE).is_some() && explore == battle
    }

    fn place(&self, path: &str) -> Option<PathBuf> {
        let newer = crate::web::file_for(&self.newer, path).filter(|file| file.is_file());
        newer.or_else(|| {
            let name = self.list.get(&crate::web::decoded(path)?)?;
            Some(self.root.join("files").join(name))
        })
    }

    pub fn give(&self, seconds: f64, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
        let path = request.uri().path();
        if crate::web::decoded(path).as_deref() == Some("/seoul-events/reader-index.json") {
            return crate::web::plain(StatusCode::NOT_FOUND);
        }
        if let Ok(mut asked) = self.asked.lock() {
            asked.push(((seconds * 10.0).round() / 10.0, path.to_owned()));
        }
        let answer = self.answers.get(path).map(String::as_str);
        let visitor = path.starts_with("/api/me/").then_some(r#"{"places":[]}"#);
        if let Some(text) = answer.or(visitor) {
            return crate::progress::answer(StatusCode::OK, text.into());
        }
        let response = match self.place(path) {
            Some(file) => crate::web::deliver(&file, request),
            None => crate::web::plain(StatusCode::NOT_FOUND),
        };
        if response.status() == StatusCode::NOT_FOUND {
            if let Ok(mut missing) = self.missing.lock() {
                missing.push(path.to_owned());
            }
        }
        response
    }

    /// 앱의 기록에 함께 적을 것.
    pub fn told(&self) -> Value {
        let (asked, missing) = (
            self.asked.lock().map(|all| json!(*all)),
            self.missing.lock().map(|all| json!(*all)),
        );
        json!({ "build": self.build, "asked": asked.unwrap_or_default(), "missing": missing.unwrap_or_default() })
    }
}
