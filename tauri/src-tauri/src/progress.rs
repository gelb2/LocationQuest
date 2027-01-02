// 앱 밖에 두는 진행 기록. 주소나 본문으로 파일 경로를 지정할 수 없다.
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::http::{header, Method, Request, Response, StatusCode};

/// 기록마다 `이름.json` 과 바로 앞의 정상 기록 `이름.previous` 를 둔다.
const RECORDS: [&str; 10] = [
    "argos",
    "armory",
    "operation",
    "story",
    "journal",
    "gauge",
    "argos-gwangju",
    "story-gwangju",
    "journal-gwangju",
    "gauge-gwangju",
];

pub struct Progress(Mutex<PathBuf>);

impl Progress {
    pub fn new(folder: PathBuf) -> Self {
        Self(Mutex::new(folder))
    }

    pub fn respond(&self, request: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
        let name = request.uri().path().strip_prefix("/__desktop/progress/")?;
        if !RECORDS.contains(&name) {
            return None;
        }
        let Ok(root) = self.0.lock() else {
            return Some(answer(StatusCode::INTERNAL_SERVER_ERROR, vec![]));
        };
        let file = root.join(format!("{name}.json"));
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

/// 앞 이름의 폴더에 있는 기록을 새 폴더에 옮겨 적고 그 수를 돌려준다. 앞 폴더는 읽기만 한다.
/// 새 폴더에 무엇이든 있으면 하지 않는다. 다 적은 임시 폴더의 이름을 바꾸므로 중간에 꺼져도 일부만 남지 않는다.
/// 읽지 못한 파일은 건너뛴다. 깨진 파일은 그대로 옮겨서, 게임이 찾을 때 `read` 가 보관하고 백업을 고르게 한다.
#[cfg(desktop)]
pub fn inherit(former: &Path, folder: &Path) -> io::Result<usize> {
    if fs::read_dir(folder).is_ok_and(|mut items| items.next().is_some()) {
        return Ok(0);
    }
    let found = RECORDS
        .iter()
        .flat_map(|name| [format!("{name}.json"), format!("{name}.previous")])
        .filter_map(|name| {
            let bytes = fs::read(former.join(&name)).ok()?;
            Some((name, bytes))
        })
        .collect::<Vec<_>>();
    if found.is_empty() {
        return Ok(0);
    }
    let temp = folder.with_extension(format!("{}.tmp", std::process::id()));
    let finish = || {
        fs::create_dir_all(&temp)?;
        for (name, bytes) in &found {
            replace(&temp.join(name), bytes)?;
        }
        // 비어 있을 때만 지워진다. 그사이 기록이 생겼으면 아래의 이름 바꾸기가 실패하고 그 기록이 남는다.
        let _ = fs::remove_dir(folder);
        fs::rename(&temp, folder)
    };
    let result = finish();
    if result.is_err() {
        let _ = fs::remove_dir_all(&temp);
    }
    result.map(|()| found.len())
}

pub fn answer(status: StatusCode, body: Vec<u8>) -> Response<Vec<u8>> {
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

    /// 앞 이름의 폴더와 새 폴더가 나란히 있는 자리. 파일은 `former` 에만 적는다.
    fn renamed(case: &str, files: &[(&str, &[u8])]) -> (PathBuf, PathBuf, PathBuf) {
        let root = std::env::temp_dir().join(format!("lq-renamed-{case}-{}", std::process::id()));
        let former = root.join("former/progress");
        fs::create_dir_all(&former).unwrap();
        for (name, bytes) in files {
            fs::write(former.join(name), bytes).unwrap();
        }
        let folder = root.join("current/progress");
        (root, former, folder)
    }

    fn told(folder: &Path, name: &str) -> (u16, Vec<u8>) {
        let req = Request::builder()
            .uri(format!("/__desktop/progress/{name}"))
            .body(vec![])
            .unwrap();
        let answer = Progress::new(folder.to_owned()).respond(&req).unwrap();
        (answer.status().as_u16(), answer.into_body())
    }

    #[test]
    fn records_of_the_former_name_are_copied_once() {
        let kept: [(&str, &[u8]); 4] = [
            ("argos.json", br#"{"count":9}"#),
            ("argos.previous", br#"{"count":8}"#),
            ("armory.json", br#"{"revision":4}"#),
            ("journal.json", b"null"),
        ];
        let (root, former, folder) = renamed("once", &kept);
        fs::write(former.join("argos.json.corrupt"), b"old").unwrap();
        assert_eq!(inherit(&former, &folder).unwrap(), 4);
        for (name, bytes) in kept {
            assert_eq!(fs::read(folder.join(name)).unwrap(), bytes, "{name}");
            assert_eq!(fs::read(former.join(name)).unwrap(), bytes, "{name}");
        }
        assert_eq!(fs::read_dir(&folder).unwrap().count(), 4);
        assert_eq!(fs::read_dir(root.join("current")).unwrap().count(), 1);
        assert_eq!(told(&folder, "argos"), (200, br#"{"count":9}"#.to_vec()));
        assert_eq!(told(&folder, "journal").0, 204);

        // 새 이름으로 이어서 논 뒤에는 앞 폴더가 바뀌어도 다시 옮기지 않는다.
        save(&folder.join("argos.json"), br#"{"count":10}"#).unwrap();
        fs::write(former.join("argos.json"), br#"{"count":1}"#).unwrap();
        fs::write(former.join("story.json"), b"{}").unwrap();
        assert_eq!(inherit(&former, &folder).unwrap(), 0);
        assert_eq!(told(&folder, "argos"), (200, br#"{"count":10}"#.to_vec()));
        assert!(!folder.join("story.json").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_record_of_the_new_name_is_never_replaced() {
        let (root, former, folder) =
            renamed("newer", &[("argos.json", b"{}"), ("gauge.json", b"{}")]);
        // 기록을 지운 것도 한 번의 저장이다. 앞 이름의 기록이 되살아나지 않는다.
        save(&folder.join("argos.json"), b"null").unwrap();
        assert_eq!(inherit(&former, &folder).unwrap(), 0);
        assert_eq!(told(&folder, "argos").0, 204);
        assert!(!folder.join("gauge.json").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn an_empty_folder_of_the_new_name_receives_the_records() {
        let (root, former, folder) = renamed("empty", &[("story.json", b"{}")]);
        fs::create_dir_all(&folder).unwrap();
        assert_eq!(inherit(&former, &folder).unwrap(), 1);
        assert_eq!(told(&folder, "story"), (200, b"{}".to_vec()));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn broken_or_unreadable_files_do_not_stop_the_others() {
        let (root, former, folder) = renamed(
            "broken",
            &[
                ("argos.json", b"{"),
                ("argos.previous", br#"{"count":5}"#),
                ("armory.json", br#"{"revision":2}"#),
            ],
        );
        // 폴더는 파일로 읽지 못한다. 권한이 없는 파일과 같은 길을 간다.
        fs::create_dir(former.join("operation.json")).unwrap();
        assert_eq!(inherit(&former, &folder).unwrap(), 3);
        assert_eq!(told(&folder, "argos"), (200, br#"{"count":5}"#.to_vec()));
        assert_eq!(
            told(&folder, "armory"),
            (200, br#"{"revision":2}"#.to_vec())
        );
        assert_eq!(told(&folder, "operation").0, 204);
        assert_eq!(fs::read(former.join("argos.json")).unwrap(), b"{");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn nothing_to_copy_or_nowhere_to_write_leaves_no_trace() {
        let (root, former, folder) = renamed("none", &[]);
        assert_eq!(inherit(&former, &folder).unwrap(), 0);
        assert_eq!(inherit(&root.join("missing"), &folder).unwrap(), 0);
        assert!(!root.join("current").exists());

        // 새 자리를 만들 수 없으면 오류만 돌려준다. 앞 기록은 그대로다.
        fs::write(former.join("argos.json"), b"{}").unwrap();
        fs::write(root.join("current"), b"file").unwrap();
        assert!(inherit(&former, &folder).is_err());
        assert_eq!(fs::read(former.join("argos.json")).unwrap(), b"{}");
        assert_eq!(fs::read(root.join("current")).unwrap(), b"file");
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
        for key in [
            "operation",
            "story",
            "journal",
            "gauge",
            "argos-gwangju",
            "story-gwangju",
            "journal-gwangju",
            "gauge-gwangju",
        ] {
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
