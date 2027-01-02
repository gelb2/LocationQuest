// 앱 안 주소(맥 tauri://localhost, 윈도 http://tauri.localhost)가 자원 폴더의 웹 파일을 읽어 답한다.
// 웹 파일은 실행 파일에 묶지 않는다. 700MB를 켤 때마다 메모리에 올리지 않기 위해서다.
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::Url;

/// 지도 화면(home.html, index.html)을 열 때마다 번갈아 보내 웹 프로세스를 새로 시작하게 유도한다(cloudflare/fresh-page.mjs 와 같은 전략).
static MAP_PAGE_COOP: AtomicBool = AtomicBool::new(false);
const HOME_PAGE: &str = "/game-map/home.html";

// iOS 검증판은 HTML도 해시 이름으로 보관한다. 원래 지도 주소는 요청에 남는다.
fn is_map_page(path: &str) -> bool {
    matches!(
        decoded(path).as_deref(),
        Some("/" | "/game-map/home.html" | "/game-map/index.html" | "/game-map/explore.html" | "/game-map/battle.html")
    )
}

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

const TONGUES: [&str; 4] = ["ko", "en", "ja", "de"];
const DISTRICTS: [&str; 25] = [
    "jongno",
    "jung",
    "yongsan",
    "seongdong",
    "gwangjin",
    "dongdaemun",
    "jungnang",
    "seongbuk",
    "gangbuk",
    "dobong",
    "nowon",
    "eunpyeong",
    "seodaemun",
    "mapo",
    "yangcheon",
    "gangseo",
    "guro",
    "geumcheon",
    "yeongdeungpo",
    "dongjak",
    "gwanak",
    "seocho",
    "gangnam",
    "songpa",
    "gangdong",
];

/// 서울 자치구 공개 화면 주소인지 확인한다.
fn district_page(path: &str) -> bool {
    let Some(rest) = path.strip_prefix('/') else {
        return false;
    };
    let mut parts = rest.split('/');
    let (Some(lang), Some("seoul")) = (parts.next(), parts.next()) else {
        return false;
    };
    if !TONGUES.contains(&lang) {
        return false;
    }
    match (parts.next(), parts.next()) {
        (None, None) => true,
        (Some(district), None) => DISTRICTS.contains(&district),
        _ => false,
    }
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
    let mut path = decoded(path.split(['?', '#']).next()?)?;
    if district_page(&path) {
        path.push_str(".html");
    }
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

pub fn respond(root: &Path, request: &Request<Vec<u8>>, mode: Option<&str>) -> Response<Vec<u8>> {
    let path = request.uri().path();
    if decoded(path).as_deref() == Some("/seoul-events/reader-index.json") {
        return plain(StatusCode::NOT_FOUND);
    }
    if request.method() == Method::POST && matches!(path, "/api/visits" | "/api/failures") {
        return plain(StatusCode::NO_CONTENT);
    }
    if request.method() != Method::GET {
        return plain(StatusCode::METHOD_NOT_ALLOWED);
    }
    if let Some(mode) = mode {
        let Some(decoded) = decoded(path) else {
            return plain(StatusCode::NOT_FOUND);
        };
        let extension = Path::new(&decoded).extension().and_then(|ext| ext.to_str());
        if is_map_page(path) || district_page(&decoded) || extension.is_some_and(|ext| ext.eq_ignore_ascii_case("html") || ext.eq_ignore_ascii_case("htm")) {
            if !Url::parse(&request.uri().to_string()).is_ok_and(|url| standalone_allowed(&url, mode)) {
                return plain(StatusCode::NOT_FOUND);
            }
            if path == "/" {
                // Use the real document URL so relative dependencies and mode admission agree.
                return Response::builder()
                    .status(StatusCode::TEMPORARY_REDIRECT)
                    .header(header::LOCATION, HOME_PAGE)
                    .header(header::CACHE_CONTROL, "no-cache")
                    .body(Vec::new())
                    .expect("valid standalone redirect");
            }
        }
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
                if is_map_page(request.uri().path()) {
                    let coop = if MAP_PAGE_COOP.fetch_xor(true, Ordering::Relaxed) {
                        "unsafe-none"
                    } else {
                        "same-origin"
                    };
                    response = response.header("Cross-Origin-Opener-Policy", coop);
                }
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

/// 단독 앱이 여는 주소의 앞부분. 윈도의 wry 는 화면 이동을 http://tauri.localhost 로 알리고 요청 처리기에는 tauri://localhost 를 주므로 둘 다 받는다.
const STANDALONE_HOMES: &[&str] = if cfg!(windows) { &HOMES } else { &["tauri://localhost/"] };

/// 첫 화면, 두 도시의 지도와 서울 자치구 공개 화면만 앱 안에서 연다.
pub fn allowed(url: &Url) -> bool {
    let path = url.path();
    let page =
        is_map_page(path) || district_page(path);
    HOMES.iter().any(|home| url.as_str().starts_with(home))
        && page
        && url
            .query_pairs()
            .all(|(key, value)| key != "city" || matches!(value.as_ref(), "seoul" | "gwangju"))
}

/// 정식 앱에서는 주소로 개발·측정 창구를 열지 않는다.
pub fn regular(url: &Url) -> bool {
    !url.query_pairs()
        .any(|(key, _)| matches!(key.as_ref(), "measure" | "debug" | "cheat"))
}

fn standalone_allowed(url: &Url, mode: &str) -> bool {
    if !matches!(mode, "explore" | "battle") || !STANDALONE_HOMES.iter().any(|home| url.as_str().starts_with(home)) || !regular(url) {
        return false;
    }
    let tool = |key: &str| matches!(key, "operation" | "tiles" | "argos" | "editor" | "still" | "scene" | "seed" | "tool");
    match (url.path(), mode) {
        ("/", _) => return url.query().is_none(),
        (HOME_PAGE, _) => return url.query_pairs().all(|(key, _)| {
            !tool(&key) && !matches!(key.as_ref(),
                "city" | "view" | "battle" | "region" | "at" | "spot" | "run" | "course" | "stop" | "event" | "light" | "clock" | "date")
        }),
        ("/game-map/explore.html", "explore") | ("/game-map/battle.html", "battle") => {}
        _ => return false,
    }
    let (mut city, mut view, mut battle) = (None, None, false);
    for (key, value) in url.query_pairs() {
        match key.as_ref() {
            "city" if city.is_none() && matches!(value.as_ref(), "seoul" | "gwangju") => city = Some(value),
            "view" if view.is_none() && matches!(value.as_ref(), "2d" | "3d") => view = Some(value),
            "battle" if !battle && value == "1" => battle = true,
            "city" | "view" | "battle" => return false,
            key if tool(key) => return false,
            _ => {}
        }
    }
    city.is_some() && match mode {
        "explore" => view.is_some() && !battle,
        "battle" => view.as_deref() == Some("3d") && battle,
        _ => false,
    }
}

pub fn navigation_allowed(url: &Url, mode: Option<&str>) -> bool {
    match mode {
        Some(mode) => standalone_allowed(url, mode),
        None => allowed(url) && (cfg!(feature = "validation") || regular(url)),
    }
}

pub struct OpenPageRequest {
    pub url: Url,
    pub session: Vec<(String, String)>,
    pub state: Option<serde_json::Value>,
}

pub fn is_open_page_path(path: &str) -> bool {
    let mut parts = path.split('/');
    matches!(
        (parts.next(), parts.next(), parts.next(), parts.next()),
        (Some(""), Some("__app"), Some("open-page"), None)
    )
}

pub fn parse_open_page(body: &[u8], mode: Option<&str>) -> Result<OpenPageRequest, StatusCode> {
    if body.len() > 256 * 1024 {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    let parsed: serde_json::Value =
        serde_json::from_slice(body).map_err(|_| StatusCode::BAD_REQUEST)?;
    let url_text = parsed["url"].as_str().ok_or(StatusCode::BAD_REQUEST)?;
    let url = Url::parse(url_text).map_err(|_| StatusCode::BAD_REQUEST)?;
    if !navigation_allowed(&url, mode) {
        return Err(StatusCode::FORBIDDEN);
    }
    let mut session = Vec::new();
    if let Some(map) = parsed.get("session") {
        if !map.is_null() {
            let entries = map.as_object().ok_or(StatusCode::BAD_REQUEST)?;
            for (k, v) in entries.iter().take(128) {
                if let Some(text) = v.as_str() {
                    session.push((k.clone(), text.to_owned()));
                }
            }
        }
    }
    let state = parsed.get("state").filter(|v| !v.is_null()).cloned();
    Ok(OpenPageRequest {
        url,
        session,
        state,
    })
}

pub fn same_origin(target: &Url, current: &Url) -> bool {
    target.scheme() == current.scheme()
        && target.host_str() == current.host_str()
        && target.port() == current.port()
}

pub fn handoff_script(
    seq: u64,
    session: &[(String, String)],
    state: Option<&serde_json::Value>,
) -> String {
    let entries = serde_json::to_string(session)
        .unwrap_or_else(|_| "[]".into())
        .replace('<', "\\u003c");
    let pending = state
        .and_then(|v| serde_json::to_string(v).ok())
        .unwrap_or_else(|| "null".into())
        .replace('<', "\\u003c");
    format!(
        r#"(() => {{
  const host = location.hostname;
  const ok = (location.protocol === 'tauri:' && host === 'localhost')
    || ((location.protocol === 'http:' || location.protocol === 'https:') && location.origin !== 'null' && host === 'tauri.localhost');
  if (!ok) return;
  const mark = '__lq_swapped_{seq}';
  try {{
    if (sessionStorage.getItem(mark)) return;
    sessionStorage.setItem(mark, '1');
  }} catch {{ return; }}
  const entries = {entries};
  const pending = {pending};
  for (const [k, v] of entries) {{
    if (typeof k === 'string' && k.startsWith('__lq_swapped_')) continue;
    try {{ sessionStorage.setItem(k, v); }} catch {{}}
  }}
  try {{
    const carriedState = entries.some(([key]) => typeof key === 'string' &&
      (key === 'lq:left-state' || key.endsWith(':lq:left-state')) && sessionStorage.getItem(key));
    if (pending !== null && !carriedState && !sessionStorage.getItem('lq:left-state')) {{
      sessionStorage.setItem('lq:left-state', JSON.stringify({{ href: location.href, at: Date.now(), state: pending }}));
    }}
  }} catch {{}}
}})();"#,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    static MAP_RESPONSES: Mutex<()> = Mutex::new(());

    #[test]
    fn regular_only() {
        for query in [
            "debug",
            "debug=0",
            "cheat=1",
            "city=seoul&measure=1",
            "%64ebug",
        ] {
            for base in [
                "tauri://localhost/game-map/home.html",
                "tauri://localhost/ko/seoul",
                "http://tauri.localhost/en/seoul/jongno",
            ] {
                let url = format!("{base}?{query}").parse().unwrap();
                assert!(!regular(&url), "{url}");
            }
        }
        for address in [
            "tauri://localhost/game-map/index.html?city=seoul&view=3d",
            "tauri://localhost/ko/seoul/jongno?from=map#events",
            "http://tauri.localhost/de/seoul#festivals",
        ] {
            assert!(regular(&address.parse().unwrap()), "{address}");
        }
    }

    fn ask(root: &Path, method: Method, path: &str, part: Option<&str>) -> Response<Vec<u8>> {
        let mut request = Request::builder()
            .method(method)
            .uri(format!("tauri://localhost{path}"));
        if let Some(part) = part {
            request = request.header(header::RANGE, part);
        }
        respond(root, &request.body(Vec::new()).unwrap(), None)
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
        let _responses = MAP_RESPONSES.lock().unwrap();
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
        let first_coop = ask(&web, Method::GET, "/game-map/home.html", None)
            .headers()
            .get("Cross-Origin-Opener-Policy")
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned);
        let second_coop = ask(&web, Method::GET, "/game-map/home.html", None)
            .headers()
            .get("Cross-Origin-Opener-Policy")
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned);
        assert_ne!(first_coop, second_coop);
        assert!(matches!(
            (first_coop.as_deref(), second_coop.as_deref()),
            (Some("same-origin"), Some("unsafe-none"))
                | (Some("unsafe-none"), Some("same-origin"))
        ));
        // 기기용 묶음에서 이름이 바뀌어도 두 지도 문서에만 교대 헤더를 보낸다.
        let packed = root.join("3e5e100af6c5a16236da22cc.html");
        std::fs::write(&packed, "packed").unwrap();
        let packed_page = |path: &str| {
            let request = Request::builder()
                .uri(format!("tauri://localhost{path}"))
                .body(Vec::new())
                .unwrap();
            let response = deliver(&packed, &request);
            assert_eq!(response.status(), StatusCode::OK);
            response.headers().get("Cross-Origin-Opener-Policy").cloned()
        };
        let home = packed_page("/game-map/home.html?mode=2d");
        assert!(home.is_some());
        assert!(packed_page("/unrelated/index.html").is_none());
        let index = packed_page("/game-map/index.html");
        assert!(index.is_some());
        assert_ne!(home, index);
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
            ("tauri://localhost/game-map/index.html?city=unknown", false),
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

    #[test]
    fn opens_and_serves_seoul_districts() {
        let root = folder("districts");
        let web = root.join("web");
        std::fs::create_dir_all(web.join("ko/seoul")).unwrap();
        std::fs::write(web.join("ko/seoul.html"), "seoul").unwrap();
        std::fs::write(web.join("ko/seoul/jongno.html"), "jongno").unwrap();
        std::fs::write(web.join("ko/seoul/other.html"), "other").unwrap();

        for lang in TONGUES {
            for home in HOMES {
                let index = format!("{home}{lang}/seoul");
                assert!(allowed(&index.parse().unwrap()), "{index}");
                assert_eq!(
                    file_for(&web, &format!("/{lang}/seoul")),
                    Some(web.join(format!("{lang}/seoul.html")))
                );
                for district in DISTRICTS {
                    let page = format!("{home}{lang}/seoul/{district}");
                    assert!(allowed(&page.parse().unwrap()), "{page}");
                    assert_eq!(
                        file_for(&web, &format!("/{lang}/seoul/{district}")),
                        Some(web.join(format!("{lang}/seoul/{district}.html")))
                    );
                }
            }
        }

        for (address, opens) in [
            ("tauri://localhost/ko/seoul?from=map#festivals", true),
            (
                "http://tauri.localhost/en/seoul/jongno?city=seoul#events",
                true,
            ),
            ("tauri://localhost/ko/seoul/other", false),
            ("http://tauri.localhost/ko/seoul/other", false),
            ("tauri://localhost/ko/seoul/", false),
            ("tauri://localhost/ko/seoul/jongno/", false),
            ("tauri://localhost/ko/seoul/jongno.html", false),
            ("tauri://localhost/ko/seoul/jongno/extra", false),
            ("tauri://localhost/fr/seoul", false),
            ("tauri://localhost/fr/seoul/jongno", false),
            ("tauri://localhost/KO/seoul", false),
            ("tauri://localhost/ko/seoul/Jongno", false),
            ("tauri://localhost/ko/busan", false),
            ("tauri://localhost/ko/gwangju/dong", false),
            ("tauri://localhost/ko/seoul?city=busan", false),
            ("tauri://localhost/ko/seoul/jongno?city=unknown", false),
            ("tauri://localhost/admin", false),
            ("tauri://localhost/ko/seoul/../admin", false),
            ("https://example.com/ko/seoul", false),
            ("https://example.com/ko/seoul/jongno", false),
            ("http://tauri.localhost.example.com/ko/seoul", false),
        ] {
            assert_eq!(allowed(&address.parse().unwrap()), opens, "{address}");
        }

        assert_eq!(
            file_for(&web, "/ko/seoul?city=seoul&from=map#festivals"),
            Some(web.join("ko/seoul.html"))
        );
        assert_eq!(
            file_for(&web, "/ko/seoul/jongno?v=1#events"),
            Some(web.join("ko/seoul/jongno.html"))
        );
        assert_eq!(
            file_for(&web, "/ko/seoul/other"),
            Some(web.join("ko/seoul/other"))
        );

        let index = ask(&web, Method::GET, "/ko/seoul?from=map", None);
        assert_eq!(
            (index.status(), index.body().as_slice()),
            (StatusCode::OK, b"seoul".as_slice())
        );
        assert_eq!(
            index.headers()[header::CONTENT_TYPE],
            "text/html; charset=utf-8"
        );
        assert_eq!(index.headers()[header::CONTENT_SECURITY_POLICY], POLICY);

        let jongno = ask(&web, Method::GET, "/ko/seoul/jongno?v=1", None);
        assert_eq!(
            (jongno.status(), jongno.body().as_slice()),
            (StatusCode::OK, b"jongno".as_slice())
        );
        assert_eq!(
            jongno.headers()[header::CONTENT_TYPE],
            "text/html; charset=utf-8"
        );
        assert_eq!(jongno.headers()[header::CONTENT_SECURITY_POLICY], POLICY);

        for blocked in [
            "/ko/seoul/other",
            "/fr/seoul",
            "/ko/seoul/../secret.json",
            "/ko/seoul/%2e%2e/secret.json",
        ] {
            assert_eq!(
                ask(&web, Method::GET, blocked, None).status(),
                StatusCode::NOT_FOUND,
                "{blocked}"
            );
        }

        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn parses_open_page_and_builds_one_shot_script() {
        assert!(is_open_page_path("/__app/open-page"));
        assert!(!is_open_page_path("/__app/open-page/extra"));
        assert!(!is_open_page_path("/__app/tell"));

        let ok = parse_open_page(
            serde_json::json!({
                "url": "tauri://localhost/game-map/index.html?city=gwangju&view=3d",
                "session": { "lq:entry-pass": "{\"mode\":\"explore\"}", "lq:left-state": "{}" },
                "state": { "argosCheckpoint": { "clock": 12 } }
            })
            .to_string()
            .as_bytes(),
            None,
        )
        .expect("valid open-page");
        assert_eq!(
            ok.url.as_str(),
            "tauri://localhost/game-map/index.html?city=gwangju&view=3d"
        );
        assert_eq!(ok.session.len(), 2);
        assert!(ok.state.is_some());

        let script = handoff_script(3, &ok.session, ok.state.as_ref());
        assert!(script.contains("location.protocol === 'tauri:' && host === 'localhost'"));
        assert!(script.contains("location.origin !== 'null' && host === 'tauri.localhost'"));
        assert!(!script.contains("window.name"));
        assert!(script.contains("const mark = '__lq_swapped_3';"));
        assert!(script.contains("if (sessionStorage.getItem(mark)) return;"));
        assert!(script.contains("sessionStorage.setItem(mark, '1');"));
        assert!(script.contains("lq:entry-pass"));
        assert!(script.contains("try { sessionStorage.setItem(k, v); } catch {}"));

        // Rejects cross-platform origin mismatch (tauri://localhost vs http://tauri.localhost)
        let apple_origin: Url = "tauri://localhost/game-map/home.html".parse().unwrap();
        let win_origin: Url = "http://tauri.localhost/game-map/home.html".parse().unwrap();
        assert!(same_origin(&ok.url, &apple_origin));
        assert!(!same_origin(&ok.url, &win_origin));
        assert!(!same_origin(&win_origin, &apple_origin));

        // Blocks external or disallowed URLs
        let blocked = parse_open_page(br#"{"url":"https://evil.example/game-map/home.html"}"#, None);
        assert_eq!(blocked.err(), Some(StatusCode::FORBIDDEN));

        // Regular app blocks debug/cheat/measure URLs
        let debug = parse_open_page(br#"{"url":"tauri://localhost/game-map/home.html?cheat=1"}"#, None);
        if cfg!(feature = "validation") {
            assert!(debug.is_ok());
        } else {
            assert_eq!(debug.err(), Some(StatusCode::FORBIDDEN));
        }
    }

    #[test]
    fn standalone_navigation_and_handoffs_allow_only_home_and_the_selected_mode() {
        let home = "tauri://localhost/game-map/home.html";
        let explore = "tauri://localhost/game-map/explore.html?city=seoul&view=3d";
        let battle = "tauri://localhost/game-map/battle.html?city=seoul&view=3d&battle=1";
        for (mode, entry, other) in [("explore", explore, battle), ("battle", battle, explore)] {
            let opens = |address: &str| {
                let body = serde_json::json!({ "url": address, "session": { "language": "ko" }, "state": { "clock": 12 } }).to_string();
                parse_open_page(body.as_bytes(), Some(mode)).is_ok()
            };
            assert!(opens(home));
            assert!(opens(&format!("{home}?lang=en")));
            assert!(opens("tauri://localhost/"));
            assert!(!opens("tauri://localhost/?lang=en"));
            assert!(opens(entry));
            assert!(opens(&entry.replace("seoul", "gwangju")));
            assert!(opens(&format!("{entry}&region=jongno&at=37.5,127")));
            assert!(!opens(other));
            assert!(!opens(&entry.replace("tauri://localhost", "https://example.test")));
            assert_eq!(opens(&entry.replace("tauri://localhost", "http://tauri.localhost")), cfg!(windows));
            assert!(!opens(&entry.replace("tauri://localhost", "http://tauri.localhost.example.test")));
            for path in ["game-map/index.html", "game-map/home.html", "ko/seoul/jongno"] {
                assert!(!opens(&format!("tauri://localhost/{path}?city=seoul&view=3d")));
            }
            for query in ["debug", "%6deasure=1", "cheat=1", "editor=argos", "still=1", "scene=illustration", "city=seoul", "view=3d", "operation=1", "tiles=0", "argos=1", "seed=2", "tool=1"] {
                assert!(!opens(&format!("{entry}&{query}")), "{entry} {query}");
                assert!(!opens(&format!("{home}?{query}")), "{home} {query}");
            }
            for query in ["region=jongno", "at=37.5,127", "event=1", "battle=1"] {
                assert!(!opens(&format!("{home}?{query}")), "{home} {query}");
            }
        }
        assert!(navigation_allowed(&explore.replace("3d", "2d").parse().unwrap(), Some("explore")));
        assert!(!navigation_allowed(&battle.replace("3d", "2d").parse().unwrap(), Some("battle")));
        assert!(!navigation_allowed(&format!("{explore}&battle=1").parse().unwrap(), Some("explore")));
        assert!(!navigation_allowed(&battle.replace("&battle=1", "").parse().unwrap(), Some("battle")));
    }

    #[test]
    fn standalone_root_alias_and_file_delivery_do_not_expose_other_documents() {
        let _responses = MAP_RESPONSES.lock().unwrap();
        let root = folder("standalone");
        let web = root.join("web");
        std::fs::write(web.join("game-map/other.htm"), "other html").unwrap();
        for mode in ["explore", "battle"] {
            let path = format!("/game-map/{mode}.html");
            std::fs::write(web.join(&path[1..]), mode).unwrap();
        }
        for mode in ["explore", "battle"] {
            let query = if mode == "battle" { "&battle=1" } else { "" };
            let path = format!("/game-map/{mode}.html?city=seoul&view=3d{query}");
            let get = |path: &str| {
                let request = Request::builder().uri(format!("tauri://localhost{path}")).body(Vec::new()).unwrap();
                respond(&web, &request, Some(mode))
            };
            let alias = get("/");
            assert_eq!(alias.status(), StatusCode::TEMPORARY_REDIRECT);
            assert_eq!(alias.headers()[header::LOCATION], HOME_PAGE);
            assert_eq!(get(HOME_PAGE).body(), b"home");
            assert_eq!(get(&path).body(), mode.as_bytes());
            assert_eq!(get("/game-map/a.json").body(), b"0123456789");
            for blocked in ["/?lang=en", "/game-map/home.html?city=seoul", "/game-map/home.html?debug=1", "/game-map/%68ome.html", "/game-map/index.html", "/game-map/other.htm", "/ko/seoul", "/seoul-events/reader-index.json", "/../secret.json"] {
                assert_eq!(get(blocked).status(), StatusCode::NOT_FOUND, "{blocked}");
            }
            let other = if mode == "explore" { "battle" } else { "explore" };
            assert_eq!(get(&path.replace(mode, other)).status(), StatusCode::NOT_FOUND);
        }
        std::fs::remove_dir_all(root).unwrap();
    }
}
