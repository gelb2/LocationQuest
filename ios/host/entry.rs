// 아이폰·아이패드의 복구 주소. 진입 모드 자체는 tauri/src-tauri/src/entry.rs 에 있다.
use crate::entry::{self, EntryMode};
use std::ffi::{c_char, CStr};

impl EntryMode {
    const fn recovery_address(self) -> &'static CStr {
        c"tauri://localhost/game-map/home.html"
    }

    pub fn standalone_url(self) -> Option<&'static str> {
        self.standalone_mode().map(|_| self.recovery_url())
    }

    pub fn recovery_url(self) -> &'static str {
        self.recovery_address().to_str().expect("entry URL is UTF-8")
    }
}

#[no_mangle]
extern "C" fn lq_recovery_url() -> *const c_char {
    // Keep the marker in the linked Mach-O even when Xcode strips unused data.
    entry::keep_marker();
    EntryMode::built().recovery_address().as_ptr()
}

#[cfg(all(test, not(feature = "validation")))]
use super::revive;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compiled_mode_matches_launch_and_recreated_scene() {
        let (mode, mode_name) = match (cfg!(feature = "validation"), option_env!("LQ_ENTRY_MODE")) {
            (false, Some("explore")) => (EntryMode::Explore, Some("explore")),
            (false, Some("battle")) => (EntryMode::Battle, Some("battle")),
            _ => (EntryMode::Legacy, None),
        };
        assert_eq!(EntryMode::built(), mode);
        assert_eq!(mode.standalone_mode(), mode_name);
        let url = "tauri://localhost/game-map/home.html";
        assert_eq!(mode.recovery_url(), url);
        assert_eq!(mode.standalone_url(), mode_name.map(|_| url));
        assert_eq!(lq_recovery_url(), mode.recovery_address().as_ptr());
        if let Some(entry) = mode.standalone_url() {
            assert_eq!(entry, url);
            let init = mode.initialization().unwrap();
            assert!(init.contains("window.top === window"));
            assert!(init.contains("location.protocol === 'tauri:'"));
            assert!(init.contains("Object.defineProperty(window, '__LQ_ENTRY_MODE__'"));
            assert!(init.contains(&format!("value: '{}'", mode_name.unwrap())));
            assert!(crate::web::navigation_allowed(&url.parse().unwrap(), mode_name));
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
