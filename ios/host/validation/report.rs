// 결과를 앱의 Documents 에 적고 같은 말을 콘솔에 낸다. 기기의 파일은 ios/scripts/device.mjs 가 가져간다.
// 맥에서 iPad 앱으로 돌 때는 `--tell` 로 받은 이 맥의 루프백 주소로도 보낸다. 받는 쪽은 ios/scripts/mac.mjs 다.
use super::{options::Options, pack::Pack, state};
use serde_json::{json, Value};
use std::ffi::c_int;
use std::fs::File;
use std::io::{self, Write};
use std::mem::ManuallyDrop;
use std::net::TcpStream;
use std::os::fd::FromRawFd;
use std::path::PathBuf;
use std::sync::mpsc::{channel, Sender};
use std::sync::{Mutex, PoisonError};
use std::time::Instant;

extern "C" {
    /// 앱을 켠 맥의 터미널. 타우리가 표준 출력을 돌려놓기 전에 ios/native/main.mm 이 잡아 둔다.
    static lq_console: c_int;
}

pub fn speak(line: &str) {
    // SAFETY: main.mm 이 앱을 시작하기 전에 한 번 적고 그 뒤로 바꾸지 않는다. 닫지 않도록 ManuallyDrop 에 담는다.
    let mut out = unsafe {
        if lq_console < 0 {
            return;
        }
        ManuallyDrop::new(File::from_raw_fd(lq_console))
    };
    let _ = out.write_all(format!("{line}\n").as_bytes());
}

#[derive(Default)]
struct Kept {
    device: Vec<Value>,
    lines: Vec<String>,
    /// 마지막에 말한 프로세스 번호.
    processes: Vec<(&'static str, i64)>,
}

pub struct Report {
    name: String,
    arguments: Value,
    system: String,
    folder: PathBuf,
    began: Instant,
    kept: Mutex<Kept>,
    link: Option<Sender<(&'static str, String)>>,
}

impl Report {
    /// 메인 스레드에서 만든다.
    pub fn new(options: &Options, folder: PathBuf) -> Self {
        Self {
            name: options.name(),
            arguments: json!(options.values),
            system: state::system(),
            link: options.values.get("tell").and_then(|to| link(to)),
            folder,
            began: Instant::now(),
            kept: Mutex::default(),
        }
    }

    pub fn seconds(&self) -> f64 {
        self.began.elapsed().as_secs_f64()
    }

    fn with<T>(&self, work: impl FnOnce(&mut Kept) -> T) -> T {
        work(&mut self.kept.lock().unwrap_or_else(PoisonError::into_inner))
    }

    /// 기기의 상태를 적는다. 10초마다, 그리고 보고를 받을 때마다 메인 스레드에서 부른다.
    pub fn note(&self, pack: &Pack) {
        let now = state::now(self.seconds());
        self.with(|kept| kept.device.push(now));
        let whole = self.keep(pack);
        self.send("app", whole);
    }

    pub fn say(&self, pack: &Pack, kind: &str, text: &str) {
        let time = self.seconds();
        self.with(|kept| kept.lines.push(format!("{time:.1} {kind} {text}")));
        self.keep(pack);
        let short: String = text.chars().take(400).collect();
        self.tell(format!("[{kind}] {time:.1} {short}"));
    }

    /// 페이지가 보낸 결과. 받을 때마다 통째로 다시 적고, 끝났으면 콘솔에 `[끝]` 을 낸다.
    pub fn report(&self, pack: &Pack, text: &str) {
        self.write("", text);
        self.send("told", text.to_owned());
        self.note(pack);
        let time = self.seconds();
        self.tell(format!("[보고] {time:.1} {}자", text.chars().count()));
        let mut after = text.split("\"complete\":").skip(1);
        if after.any(|rest| rest.trim_start().starts_with("true")) {
            self.tell(format!("[끝] {time:.1}"));
        }
    }

    /// 번호가 바뀌었을 때만 말한다.
    pub fn processes(&self, pack: &Pack, now: Vec<(&'static str, i64)>) {
        if self.with(|kept| kept.processes == now) {
            return;
        }
        let all: Vec<String> = now
            .iter()
            .map(|(name, id)| format!("{name}={id}"))
            .collect();
        self.with(|kept| kept.processes = now);
        self.say(pack, "프로세스", &all.join(" "));
    }

    fn tell(&self, line: String) {
        speak(&line);
        self.send("line", line);
    }

    fn send(&self, kind: &'static str, text: String) {
        if let Some(link) = &self.link {
            let _ = link.send((kind, text));
        }
    }

    fn keep(&self, pack: &Pack) -> String {
        let mut whole = pack.told();
        self.with(|kept| {
            let ids: serde_json::Map<String, Value> = kept
                .processes
                .iter()
                .map(|(name, id)| ((*name).to_owned(), json!(id)))
                .collect();
            whole["processes"] = Value::Object(ids);
            whole["device"] = json!(kept.device);
            whole["lines"] = json!(kept.lines);
        });
        whole["name"] = json!(self.name);
        whole["arguments"] = self.arguments.clone();
        whole["system"] = json!(self.system);
        let text = whole.to_string();
        self.write("-app", &text);
        text
    }

    /// 읽어 가는 도중에 바뀌지 않도록 다 적은 파일의 이름을 바꾼다.
    fn write(&self, end: &str, text: &str) {
        let file = self.folder.join(format!("{}{end}.json", self.name));
        let temp = file.with_extension("tmp");
        let _ = std::fs::write(&temp, text).and_then(|()| std::fs::rename(&temp, &file));
    }
}

/// `http://127.0.0.1:번호/` 만 받는다. 한 스레드가 하나씩 보내 온 차례를 지킨다.
fn link(address: &str) -> Option<Sender<(&'static str, String)>> {
    let host = address
        .strip_prefix("http://")?
        .trim_end_matches('/')
        .to_owned();
    if !host.starts_with("127.0.0.1:") {
        return None;
    }
    let (give, take) = channel::<(&'static str, String)>();
    std::thread::spawn(move || {
        for (kind, text) in take {
            let _ = post(&host, kind, &text);
        }
    });
    Some(give)
}

fn post(host: &str, kind: &str, text: &str) -> io::Result<()> {
    let mut stream = TcpStream::connect(host)?;
    write!(
        stream,
        "POST /{kind} HTTP/1.1\r\nHost: {host}\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        text.len()
    )?;
    stream.write_all(text.as_bytes())?;
    io::copy(&mut stream, &mut io::sink())?;
    Ok(())
}
