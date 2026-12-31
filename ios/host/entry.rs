use std::ffi::{c_char, CStr};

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

    const fn recovery_address(self) -> &'static CStr {
        match self {
            Self::Legacy => c"tauri://localhost/game-map/home.html",
            Self::Explore => c"tauri://localhost/game-map/explore.html?city=seoul&view=3d",
            Self::Battle => c"tauri://localhost/game-map/battle.html?city=seoul&view=3d&battle=1",
        }
    }

    pub fn standalone_url(self) -> Option<&'static str> {
        match self {
            Self::Legacy => None,
            _ => Some(self.recovery_url()),
        }
    }

    pub fn recovery_url(self) -> &'static str {
        self.recovery_address().to_str().expect("entry URL is UTF-8")
    }

    pub fn initialization(self) -> Option<String> {
        let mode = match self {
            Self::Legacy => return None,
            Self::Explore => "explore",
            Self::Battle => "battle",
        };
        Some(format!(
            "if (window.top === window && location.protocol === 'tauri:' && location.host === 'localhost') \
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

#[no_mangle]
extern "C" fn lq_recovery_url() -> *const c_char {
    // Keep the marker in the linked Mach-O even when Xcode strips unused data.
    if !VARIANT.is_empty() {
        std::hint::black_box(&VARIANT_MARKER);
    }
    EntryMode::built().recovery_address().as_ptr()
}

#[cfg(all(test, not(feature = "validation")))]
use super::revive;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiled_mode_matches_launch_and_recreated_scene() {
        let (mode, path) = match (cfg!(feature = "validation"), option_env!("LQ_ENTRY_MODE")) {
            (false, Some("explore")) => (EntryMode::Explore, "/game-map/explore.html?city=seoul&view=3d"),
            (false, Some("battle")) => (EntryMode::Battle, "/game-map/battle.html?city=seoul&view=3d&battle=1"),
            _ => (EntryMode::Legacy, "/game-map/home.html"),
        };
        assert_eq!(EntryMode::built(), mode);
        let url = format!("tauri://localhost{path}");
        assert_eq!(mode.recovery_url(), url);
        assert_eq!(lq_recovery_url(), mode.recovery_address().as_ptr());
        if let Some(entry) = mode.standalone_url() {
            assert_eq!(entry, url);
            let init = mode.initialization().unwrap();
            assert!(init.contains("window.top === window"));
            assert!(init.contains("location.protocol === 'tauri:'"));
            assert!(init.contains("Object.defineProperty(window, '__LQ_ENTRY_MODE__'"));
            assert!(crate::web::navigation_allowed(&url.parse().unwrap(), Some(entry)));
        } else {
            assert_eq!(mode.initialization(), None);
        }
    }

    #[test]
    #[cfg(not(feature = "validation"))]
    fn crash_policy_reloads_once_then_returns_to_the_selected_entry_in_foreground() {
        use std::time::{Duration, Instant};
        use revive::{Next, Watch};

        for mode in [EntryMode::Legacy, EntryMode::Explore, EntryMode::Battle] {
            let start = Instant::now();
            let mut watch = Watch::new();
            assert_eq!(watch.died(start), Next::Reload);
            let next = start + Duration::from_secs(10);
            assert_eq!(watch.front(false, next), Next::Nothing);
            assert_eq!(watch.died(next), Next::Nothing);
            assert_eq!(watch.front(true, next), Next::Home);
            assert_eq!(watch.front(true, next), Next::Nothing);
            assert_eq!(mode.recovery_url(), mode.standalone_url().unwrap_or("tauri://localhost/game-map/home.html"));
        }
    }
}
