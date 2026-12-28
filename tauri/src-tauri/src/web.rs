// 앱 안 주소(맥 tauri://localhost, 윈도 http://tauri.localhost)가 자원 폴더의 웹 파일을 읽어 답한다.
// 웹 파일은 실행 파일에 묶지 않는다. 700MB를 켤 때마다 메모리에 올리지 않기 위해서다.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::Url;

/// 웹의 지도 화면이 쓰는 정책(next.config.mjs의 mapPolicy)에서 바깥 주소를 뺀 것.
const POLICY: &str = "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data:; \
style-src 'self'; font-src 'self'; manifest-src 'self'; media-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'";

/// 서버가 답하던 주소. 준비 대본이 web/api 에 답을 파일로 써 둔다.
fn answer(path: &str) -> Option<&'static str> {
    Some(match path {
        "/" => "game-map/home.html",
        "/api/map/argos-copy" => "api/argos-copy.json",
        "/api/map/tours" | "/api/map/sights" | "/api/map/argos-course" => "api/unpublished.json",
        "/api/map/buildings/seoul/edits" => "api/building-edits.json",
        "/api/map/buildings/gwangju/edits" => "api/building-edits-gwangju.json",
        _ if path.starts_with("/api/me/") => "api/visitor.json",
        _ => return None,
    })
}

pub fn decoded(path: &str) -> Option<String> {
    let bytes = path.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        if bytes[at] == b'%' {
            let pair = bytes.get(at + 1..at + 3)?;
            if !pair.iter().all(u8::is_ascii_hexdigit) {
                return None;
            }
            out.push(u8::from_str_radix(std::str::from_utf8(pair).ok()?, 16).ok()?);
            at += 3;
        } else {
            out.push(bytes[at]);
            at += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// 주소가 가리키는 파일. 폴더 밖으로 나가는 이름은 받지 않는다.
pub fn file_for(root: &Path, path: &str) -> Option<PathBuf> {
    let path = decoded(path)?;
    let name = match answer(&path) {
        Some(name) => name,
        None => path.strip_prefix('/')?,
    };
    let safe = name.split('/').all(|part| {
        !part.is_empty() && !part.starts_with('.') && !part.contains(['\\', ':', '\0'])
    });
    safe.then(|| root.join(name))
}

fn kind(file: &Path) -> &'static str {
    match file.extension().and_then(|end| end.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript",
        "css" => "text/css",
        "json" => "application/json",
        "webmanifest" => "application/manifest+json",
        "webp" => "image/webp",
        "png" => "image/png",
        "jpg" => "image/jpeg",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        "wasm" => "application/wasm",
        "ogg" => "audio/ogg",
        "m4a" => "audio/mp4",
        "mp3" => "audio/mpeg",
        "woff2" => "font/woff2",
        _ => "application/octet-stream",
    }
}

/// `bytes=처음-끝`. 끝은 없어도 된다.
fn range(text: Option<&str>, size: u64) -> Option<(u64, u64)> {
    let (from, to) = text?.strip_prefix("bytes=")?.split_once('-')?;
    let from: u64 = from.parse().ok()?;
    let to = if to.is_empty() {
        size
    } else {
        to.parse::<u64>().ok()?.checked_add(1)?.min(size)
    };
    (from < to).then_some((from, to))
}

pub fn plain(status: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = status;
    response
}

pub fn respond(root: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path = request.uri().path();
    if request.method() == Method::POST && matches!(path, "/api/visits" | "/api/failures") {
        return plain(StatusCode::NO_CONTENT);
    }
    if request.method() != Method::GET {
        return plain(StatusCode::METHOD_NOT_ALLOWED);
    }
    match file_for(root, path) {
        Some(file) => deliver(&file, request),
        None => plain(StatusCode::NOT_FOUND),
    }
}

/// 파일 하나를 요청한 만큼 준다. 화면에는 보안 정책을 붙인다.
pub fn deliver(file: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let wanted = request
        .headers()
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok());
    match read(file, wanted) {
        Ok((bytes, part)) => {
            let mut response = Response::builder()
                .header(header::CONTENT_TYPE, kind(file))
                .header(header::CACHE_CONTROL, "no-cache")
                .header(header::ACCEPT_RANGES, "bytes")
                .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff");
            if kind(file).starts_with("text/html") {
                response = response.header(header::CONTENT_SECURITY_POLICY, POLICY);
            }
            if let Some((from, to, size)) = part {
                response = response.status(StatusCode::PARTIAL_CONTENT).header(
                    header::CONTENT_RANGE,
                    format!("bytes {from}-{}/{size}", to - 1),
                );
            }
            response
                .body(bytes)
                .unwrap_or_else(|_| plain(StatusCode::INTERNAL_SERVER_ERROR))
        }
        Err(_) => plain(StatusCode::NOT_FOUND),
    }
}

type Part = Option<(u64, u64, u64)>;

fn read(file: &Path, wanted: Option<&str>) -> std::io::Result<(Vec<u8>, Part)> {
    let mut open = File::open(file)?;
    let about = open.metadata()?;
    if !about.is_file() {
        return Err(std::io::ErrorKind::NotFound.into());
    }
    let size = about.len();
    let Some((from, to)) = range(wanted, size) else {
        let mut bytes = Vec::with_capacity(size as usize);
        open.read_to_end(&mut bytes)?;
        return Ok((bytes, None));
    };
    open.seek(SeekFrom::Start(from))?;
    let mut bytes = Vec::with_capacity((to - from) as usize);
    open.take(to - from).read_to_end(&mut bytes)?;
    Ok((bytes, Some((from, to, size))))
}

/// 앱 안 주소의 앞부분. 앞은 맥, 뒤는 윈도다.
const HOMES: [&str; 2] = ["tauri://localhost/", "http://tauri.localhost/"];

/// 첫 화면과 두 도시의 지도만 앱 안에서 연다.
pub fn allowed(url: &Url) -> bool {
    HOMES.iter().any(|home| url.as_str().starts_with(home))
        && matches!(
            url.path(),
            "/" | "/game-map/home.html" | "/game-map/index.html"
        )
        && url
            .query_pairs()
            .all(|(key, value)| key != "city" || matches!(value.as_ref(), "seoul" | "gwangju"))
}

/// 정식 앱에서는 주소로 개발·측정 창구를 열지 않는다.
pub fn regular(url: &Url) -> bool {
    !url.query_pairs()
        .any(|(key, _)| matches!(key.as_ref(), "measure" | "debug" | "cheat"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn regular_only() {
        for query in [
            "debug",
            "debug=0",
            "cheat=1",
            "city=seoul&measure=1",
            "%64ebug",
        ] {
            let url = format!("tauri://localhost/game-map/home.html?{query}")
                .parse()
                .unwrap();
            assert!(!regular(&url));
        }
        assert!(regular(
            &"tauri://localhost/game-map/index.html?city=seoul&view=3d"
                .parse()
                .unwrap()
        ));
    }

    fn ask(root: &Path, method: Method, path: &str, part: Option<&str>) -> Response<Vec<u8>> {
        let mut request = Request::builder()
            .method(method)
            .uri(format!("tauri://localhost{path}"));
        if let Some(part) = part {
            request = request.header(header::RANGE, part);
        }
        respond(root, &request.body(Vec::new()).unwrap())
    }

    fn folder(name: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("lq-web-{}-{name}", std::process::id()));
        std::fs::create_dir_all(root.join("web/game-map")).unwrap();
        std::fs::create_dir_all(root.join("web/api")).unwrap();
        std::fs::write(root.join("secret.json"), "x").unwrap();
        std::fs::write(root.join("web/game-map/home.html"), "home").unwrap();
        std::fs::write(root.join("web/game-map/a.json"), "0123456789").unwrap();
        std::fs::write(root.join("web/api/visitor.json"), "{}").unwrap();
        root
    }

    #[test]
    fn reads_only_inside_the_folder() {
        let root = folder("inside");
        let web = root.join("web");
        for path in [
            "/../secret.json",
            "/%2e%2e/secret.json",
            "/game-map/%2e%2e/%2e%2e/secret.json",
            "/..%5csecret.json",
            "/%2fsecret.json",
            "/game-map//a.json",
            "/%zz",
        ] {
            assert_eq!(
                ask(&web, Method::GET, path, None).status(),
                StatusCode::NOT_FOUND,
                "{path}"
            );
        }
        assert_eq!(ask(&web, Method::GET, "/", None).body(), b"home");
        assert!(ask(&web, Method::GET, "/", None)
            .headers()
            .contains_key(header::CONTENT_SECURITY_POLICY));
        assert_eq!(ask(&web, Method::GET, "/api/me/places", None).body(), b"{}");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn answers_parts_and_posts() {
        let root = folder("parts");
        let web = root.join("web");
        let part = ask(&web, Method::GET, "/game-map/a.json?v=1", Some("bytes=2-4"));
        assert_eq!(
            (part.status(), part.body().as_slice()),
            (StatusCode::PARTIAL_CONTENT, b"234".as_slice())
        );
        assert_eq!(part.headers()[header::CONTENT_RANGE], "bytes 2-4/10");
        assert_eq!(
            ask(&web, Method::GET, "/game-map/a.json", Some("bytes=7-")).body(),
            b"789"
        );
        assert_eq!(
            ask(&web, Method::GET, "/game-map/a.json", Some("bytes=20-")).status(),
            StatusCode::OK
        );
        assert_eq!(
            ask(&web, Method::POST, "/api/visits", None).status(),
            StatusCode::NO_CONTENT
        );
        assert_eq!(
            ask(&web, Method::POST, "/game-map/a.json", None).status(),
            StatusCode::METHOD_NOT_ALLOWED
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn opens_both_local_maps() {
        for (address, opens) in [
            ("tauri://localhost/", true),
            ("http://tauri.localhost/", true),
            ("tauri://localhost/game-map/home.html?debug&seed=2", true),
            (
                "tauri://localhost/game-map/index.html?city=seoul&view=3d",
                true,
            ),
            (
                "tauri://localhost/game-map/index.html?city=gwangju&view=3d",
                true,
            ),
            (
                "http://tauri.localhost/game-map/index.html?city=gwangju&view=2d",
                true,
            ),
            (
                "tauri://localhost/game-map/index.html?city=gwangju&view=3d&battle=1",
                true,
            ),
            (
                "tauri://localhost/game-map/index.html?city=unknown",
                false,
            ),
            (
                "https://example.com/game-map/index.html?city=gwangju&view=3d",
                false,
            ),
            ("tauri://localhost/ranking", false),
            ("tauri://localhost/admin/sights", false),
            ("http://tauri.localhost.example.com/", false),
            ("https://example.com/game-map/home.html", false),
        ] {
            assert_eq!(allowed(&address.parse().unwrap()), opens, "{address}");
        }
    }
}
