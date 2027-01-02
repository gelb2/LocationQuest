// 앱을 구울 때 정한 진입 모드. 아이폰·아이패드(ios/host)와 맥·윈도(desktop/tauri/src)가 함께 쓴다.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum EntryMode {
    Legacy,
    Explore,
    Battle,
}

impl EntryMode {
    pub const fn built() -> Self {
        if cfg!(feature = "validation") {
            return Self::Legacy;
        }
        match option_env!("LQ_ENTRY_MODE") {
            None => Self::Legacy,
            Some(mode) => match mode.as_bytes() {
                b"explore" => Self::Explore,
                b"battle" => Self::Battle,
                _ => panic!("LQ_ENTRY_MODE must be explore or battle"),
            },
        }
    }

    pub fn standalone_mode(self) -> Option<&'static str> {
        match self {
            Self::Legacy => None,
            Self::Explore => Some("explore"),
            Self::Battle => Some("battle"),
        }
    }

    /// 첫 화면보다 먼저 넣는 대본. 앱 안 주소의 맨 위 페이지에만 모드를 심는다. 윈도의 앱 안 주소는 http://tauri.localhost 다.
    pub fn initialization(self) -> Option<String> {
        let mode = self.standalone_mode()?;
        let origin = if cfg!(windows) {
            "location.protocol === 'http:' && location.host === 'tauri.localhost'"
        } else {
            "location.protocol === 'tauri:' && location.host === 'localhost'"
        };
        Some(format!(
            "if (window.top === window && {origin}) \
             Object.defineProperty(window, '__LQ_ENTRY_MODE__', {{ value: '{mode}' }});"
        ))
    }
}

const VARIANT: &str = match (EntryMode::built(), option_env!("LQ_VARIANT_MARKER")) {
    (EntryMode::Explore | EntryMode::Battle, Some(marker)) => marker,
    _ => "",
};

#[used]
static VARIANT_MARKER: [u8; VARIANT.len() + 2] = {
    let mut bytes = [0; VARIANT.len() + 2];
    let mut i = 0;
    while i < VARIANT.len() {
        bytes[i + 1] = VARIANT.as_bytes()[i];
        i += 1;
    }
    bytes
};

/// 링커가 쓰지 않는 자료를 버려도 실행 파일에 표식이 남게 한다.
pub fn keep_marker() {
    if !VARIANT.is_empty() {
        std::hint::black_box(&VARIANT_MARKER);
    }
}
