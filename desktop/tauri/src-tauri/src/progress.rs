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

// 읽기 자체가 실패하면 오류를 돌려준다. 끝까지 읽었는데 형식이 틀릴 때만 원본을 옮긴다.
fn keep_corrupt(file: &Path) -> io::Result<()> {
    let mut n = 0;
    loop {
        let mut name = file.as_os_str().to_owned();
        name.push(".corrupt");
        if n > 0 {
            name.push(format!(".{n}"));
        }
        // 앞서 보관한 파일과 충돌하면 다른 이름을 예약한다.
        match File::create_new(&name) {
            Ok(reserved) => {
                drop(reserved);
                let moved = fs::rename(file, &name);
                if moved.is_err() {
                    let _ = fs::remove_file(name);
                }
                return moved;
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => n += 1,
            Err(e) => return Err(e),
        }
    }
}

fn checked(file: &Path) -> io::Result<Option<Vec<u8>>> {
    match fs::read(file) {
        Ok(bytes) if bytes == b"null" || object(&bytes) => Ok(Some(bytes)),
        Ok(_) => {
            keep_corrupt(file)?;
            Ok(None)
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e),
    }
}

fn read(file: &Path) -> io::Result<Option<Vec<u8>>> {
    match checked(file)? {
        Some(bytes) => Ok(Some(bytes)),
        None => checked(&file.with_extension("previous")),
    }
}

fn save(file: &Path, bytes: &[u8]) -> io::Result<()> {
    fs::create_dir_all(file.parent().unwrap())?;
    let current = checked(file)?;
    if current.as_deref() == Some(bytes) {
        return Ok(());
    }
    // 덮어쓸 백업도 먼저 검사한다. 본 기록이 없으면 남은 정상 백업을 그대로 둔다.
    let backup = file.with_extension("previous");
    let previous = checked(&backup)?;
    if let Some(valid) = current {
        if previous.as_ref() != Some(&valid) {
            replace(&backup, &valid)?;
        }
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

    fn damaged(case: &str, main: bool, backup: bool, action: Method) {
        let root = std::env::temp_dir().join(format!("lq-{case}-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let files = Progress::new(root.clone());
        let ask = |method: Method, data: &[u8]| {
            let req = Request::builder()
                .uri("/__desktop/progress/argos")
                .method(method)
                .body(data.to_vec())
                .unwrap();
            files.respond(&req).unwrap()
        };
        if main {
            fs::write(root.join("argos.json"), b"broken-main").unwrap();
        }
        if backup {
            fs::write(root.join("argos.previous"), b"[1,2]").unwrap();
        }
        fs::write(root.join("argos.json.corrupt"), b"old").unwrap();
        let before = ask(Method::GET, &[]);
        let next = br#"{"count":7}"#;
        let stored = ask(action.clone(), next);
        let after = ask(Method::GET, &[]);
        let on_disk = fs::read_dir(&root)
            .unwrap()
            .map(|entry| {
                let path = entry.unwrap().path();
                (
                    path.file_name().unwrap().to_owned(),
                    fs::read(path).unwrap(),
                )
            })
            .collect::<Vec<_>>();
        fs::remove_dir_all(root).unwrap();
        assert_eq!(
            (before.status().as_u16(), stored.status().as_u16()),
            (204, 204)
        );
        assert!(before.body().is_empty());
        if action == Method::DELETE {
            assert_eq!(after.status(), 204);
            assert!(on_disk
                .iter()
                .any(|(path, bytes)| path == "argos.json" && bytes == b"null"));
        } else {
            assert_eq!(after.body(), next);
        }
        let kept = |value: &[u8]| {
            on_disk
                .iter()
                .filter(|(name, bytes)| {
                    name.to_string_lossy().contains(".corrupt") && bytes == value
                })
                .count()
        };
        assert_eq!(kept(b"old"), 1);
        assert_eq!(kept(b"broken-main"), usize::from(main));
        assert_eq!(kept(b"[1,2]"), usize::from(backup));
    }

    #[test]
    fn missing_backup_does_not_block_a_new_save() {
        damaged("bad-main", true, false, Method::POST);
    }

    #[test]
    fn two_broken_files_do_not_block_a_new_save() {
        damaged("bad-both", true, true, Method::POST);
    }

    #[test]
    fn broken_backup_alone_does_not_block_a_new_save() {
        damaged("bad-backup", false, true, Method::POST);
    }

    #[test]
    fn two_broken_files_can_be_cleared() {
        damaged("clear", true, true, Method::DELETE);
    }

    #[test]
    fn saving_without_reading_keeps_bad_files_and_a_good_backup() {
        let root = std::env::temp_dir().join(format!("lq-direct-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        let file = root.join("journal.json");
        let backup = file.with_extension("previous");
        fs::write(&file, b"{").unwrap();
        fs::write(&backup, b"bad").unwrap();
        save(&file, b"{}").unwrap();
        assert_eq!(fs::read(root.join("journal.json.corrupt")).unwrap(), b"{");
        assert_eq!(
            fs::read(root.join("journal.previous.corrupt")).unwrap(),
            b"bad"
        );
        assert!(!backup.exists());
        fs::write(&backup, b"null").unwrap();
        fs::write(&file, b"broken").unwrap();
        save(&file, b"{}").unwrap();
        assert_eq!(fs::read(&backup).unwrap(), b"null");
        assert_eq!(fs::read(&file).unwrap(), b"{}");
        assert_eq!(
            fs::read(root.join("journal.json.corrupt.1")).unwrap(),
            b"broken"
        );
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_read_error_is_not_a_damaged_record() {
        let root = std::env::temp_dir().join(format!("lq-io-{}", std::process::id()));
        fs::create_dir(&root).unwrap();
        fs::create_dir(root.join("story.json")).unwrap();
        let files = Progress::new(root.clone());
        for method in [Method::GET, Method::POST, Method::DELETE] {
            let req = Request::builder()
                .uri("/__desktop/progress/story")
                .method(method)
                .body(b"{}".to_vec())
                .unwrap();
            assert_eq!(files.respond(&req).unwrap().status(), 500);
        }
        assert!(root.join("story.json").is_dir());
        fs::remove_dir_all(root).unwrap();
    }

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
        assert_eq!(fs::read(root.join("argos.json.corrupt")).unwrap(), b"{");
        assert_eq!(fs::read_dir(&root).unwrap().count(), 3);
        fs::remove_dir_all(root).unwrap();
    }
}
