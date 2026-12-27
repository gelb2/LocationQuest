// 맥 앱스토어용 검증판이 만들어 둔 이번 실행의 폴더 한 곳만 검사한다.
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, Wry};

struct Trial(PathBuf);

pub fn active(app: &impl Manager<Wry>) -> bool {
    app.config().identifier.ends_with(".sandbox.validation")
}

pub fn progress(app: &impl Manager<Wry>, base: PathBuf) -> io::Result<PathBuf> {
    let inside = base
        .to_string_lossy()
        .contains(&format!("/Containers/{}/Data/", app.config().identifier));
    super::say(&format!(r#"{{"event":"container","inside":{inside}}}"#));
    if !inside {
        return Err(io::Error::other("앱의 샌드박스가 아닙니다."));
    }
    let dir = base.with_file_name(format!("probe-{}", std::process::id()));
    fs::create_dir_all(dir.parent().unwrap())?;
    // 앞서 남은 폴더가 있으면 사용하지 않는다.
    fs::create_dir(&dir)?;
    app.manage(Trial(dir.clone()));
    Ok(dir)
}

fn clear(dir: &Path) -> io::Result<(usize, u64)> {
    let mut paths = Vec::new();
    let mut bytes = 0;
    for item in fs::read_dir(dir)? {
        let item = item?;
        let path = item.path();
        if !item.file_type()?.is_file()
            || !matches!(
                path.extension().and_then(|ext| ext.to_str()),
                Some("json" | "previous")
            )
        {
            return Err(io::Error::other("예상하지 않은 검사 파일입니다."));
        }
        bytes += item.metadata()?.len();
        paths.push(path);
    }
    for path in &paths {
        fs::remove_file(path)?;
    }
    fs::remove_dir(dir)?;
    Ok((paths.len(), bytes))
}

pub fn finish(app: &AppHandle) -> Result<(), String> {
    let folder = app
        .try_state::<Trial>()
        .ok_or("샌드박스 검증판이 아닙니다.")?;
    let (count, bytes) = clear(&folder.inner().0).map_err(|error| error.to_string())?;
    super::say(&format!(
        r#"{{"event":"cleared","count":{count},"bytes":{bytes}}}"#
    ));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sandbox_removes_only_validation_records() {
        let dir = std::env::temp_dir().join(format!("lq-container-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        fs::write(dir.join("argos.json"), b"{}").unwrap();
        fs::write(dir.join("argos.previous"), b"null").unwrap();
        fs::write(dir.join("readme"), b"extra").unwrap();
        assert!(clear(&dir).is_err());
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 3);
        fs::remove_file(dir.join("readme")).unwrap();
        assert_eq!(clear(&dir).unwrap(), (2, 6));
        assert!(!dir.exists());
    }
}
