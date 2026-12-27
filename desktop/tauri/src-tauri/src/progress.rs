// 앱 밖에 두는 진행 기록. 주소나 본문으로 파일 경로를 지정할 수 없다.
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::http::{header, Method, Request, Response, StatusCode};

pub struct Progress(Mutex<PathBuf>);

impl Progress {
    pub fn new(folder: PathBuf) -> Self {
        Self(Mutex::new(folder))
    }

    pub fn respond(&self, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
        let name = match request.uri().path() {
            "/__desktop/progress/argos" => "argos.json",
            "/__desktop/progress/armory" => "armory.json",
            "/__desktop/progress/operation" => "operation.json",
            "/__desktop/progress/story" => "story.json",
            "/__desktop/progress/journal" => "journal.json",
            "/__desktop/progress/gauge" => "gauge.json",
            _ => return None,
        };
        let Ok(root) = self.0.lock() else {
            return Some(answer(StatusCode::INTERNAL_SERVER_ERROR, vec![]));
        };
        let file = root.join(name);
        let result = match *request.method() {
            Method::GET => read(&file),
            Method::POST if request.body().len() > 4 * 1024 * 1024 => {
                return Some(answer(StatusCode::PAYLOAD_TOO_LARGE, vec![]));
            }
            Method::POST if object(request.body()) => save(&file, request.body()).map(|_| None),
            Method::POST => return Some(answer(StatusCode::BAD_REQUEST, vec![])),
            // 지운 기록을 백업에서 다시 살리지 않도록 빈 값도 한 번의 저장으로 다룬다.
            Method::DELETE => save(&file, b"null").map(|_| None),
            _ => return Some(answer(StatusCode::METHOD_NOT_ALLOWED, vec![])),
        };
        Some(match result {
            Ok(Some(bytes)) if bytes != b"null" => answer(StatusCode::OK, bytes),
            Ok(_) => answer(StatusCode::NO_CONTENT, vec![]),
            Err(_) => answer(StatusCode::INTERNAL_SERVER_ERROR, vec![]),
        })
    }
}

fn answer(status: StatusCode, body: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::CACHE_CONTROL, "no-store")
        .body(body)
        .unwrap()
}

fn object(bytes: &[u8]) -> bool {
    serde_json::from_slice::<serde_json::Value>(bytes).is_ok_and(|value| value.is_object())
}

fn checked(file: &Path) -> io::Result<Option<Vec<u8>>> {
    match fs::read(file) {
        Ok(bytes) if bytes == b"null" || object(&bytes) => Ok(Some(bytes)),
        Ok(_) => Err(io::Error::from(io::ErrorKind::InvalidData)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn read(file: &Path) -> io::Result<Option<Vec<u8>>> {
    match checked(file) {
        Ok(Some(bytes)) => Ok(Some(bytes)),
        Ok(None) => checked(&file.with_extension("previous")),
        Err(error) if error.kind() == io::ErrorKind::InvalidData => {
            checked(&file.with_extension("previous"))?
                .map(Some)
                .ok_or(error)
        }
        Err(error) => Err(error),
    }
}

fn save(file: &Path, bytes: &[u8]) -> io::Result<()> {
    fs::create_dir_all(file.parent().unwrap())?;
    if let Some(previous) = read(file)? {
        if previous == bytes && checked(file).is_ok_and(|value| value.is_some()) {
            return Ok(());
        }
        replace(&file.with_extension("previous"), &previous)?;
    }
    replace(file, bytes)
}

fn replace(file: &Path, bytes: &[u8]) -> io::Result<()> {
    let temp = file.with_extension(format!("{}.tmp", std::process::id()));
    let finish = || {
        let mut output = File::create(&temp)?;
        output.write_all(bytes)?;
        output.sync_all()?;
        drop(output);
        if fs::read(&temp)? != bytes {
            return Err(io::Error::from(io::ErrorKind::InvalidData));
        }
        fs::rename(&temp, file)
    };
    let result = finish();
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn progress_files_are_separate_and_recover_the_previous_record() {
        let root = std::env::temp_dir().join(format!("lq-files-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let files = Progress::new(root.clone());
        let ask = |action: Method, key: &str, body: &[u8]| {
            let req = Request::builder()
                .uri(format!("/__desktop/progress/{key}"))
                .method(action)
                .body(body.to_vec())
                .unwrap();
            files.respond(&req)
        };
        let first = br#"{"count":2,"future":"keep"}"#;
        let next = br#"{"count":3}"#;
        assert!(ask(Method::GET, "../name", b"").is_none());
        assert_eq!(ask(Method::GET, "argos", b"").unwrap().status(), 204);
        assert_eq!(ask(Method::POST, "argos", first).unwrap().status(), 204);
        assert_eq!(ask(Method::GET, "armory", b"").unwrap().status(), 204);
        for key in ["operation", "story", "journal", "gauge"] {
            assert_eq!(ask(Method::GET, key, b"").unwrap().status(), 204);
        }
        assert_eq!(ask(Method::POST, "argos", b"[").unwrap().status(), 400);
        assert_eq!(ask(Method::POST, "argos", &[0; 1]).unwrap().status(), 400);
        assert_eq!(
            ask(Method::POST, "argos", &vec![0; 4 * 1024 * 1024 + 1])
                .unwrap()
                .status(),
            413
        );
        assert_eq!(ask(Method::POST, "argos", next).unwrap().status(), 204);
        assert_eq!(ask(Method::GET, "argos", b"").unwrap().body(), next);
        fs::write(root.join("argos.json"), b"{").unwrap();
        assert_eq!(ask(Method::GET, "argos", b"").unwrap().body(), first);
        assert_eq!(ask(Method::POST, "argos", next).unwrap().status(), 204);
        assert_eq!(fs::read(root.join("argos.previous")).unwrap(), first);
        assert_eq!(ask(Method::DELETE, "argos", b"").unwrap().status(), 204);
        assert_eq!(ask(Method::GET, "argos", b"").unwrap().status(), 204);
        assert_eq!(fs::read(root.join("argos.previous")).unwrap(), next);
        assert_eq!(fs::read_dir(&root).unwrap().count(), 2);
        fs::remove_dir_all(root).unwrap();
    }
}
