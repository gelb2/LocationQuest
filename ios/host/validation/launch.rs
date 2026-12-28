// 아이콘으로 켠 시험판의 첫 메뉴까지만 살핀다. 표준 라이브러리만 써서 호스트에서도 검사한다.
use std::path::Path;
use std::time::{Duration, Instant};

#[derive(Debug, PartialEq)]
pub enum Next {
    Nothing,
    Home,
    ShowRetry,
    HideRetry,
    HideLoading,
}

#[derive(Clone, Copy, PartialEq)]
enum Page {
    Waiting,
    Drawn,
    Lost,
    Retry,
    Done,
}

pub struct Launch {
    page: Page,
    front: bool,
    since: Option<Instant>,
    tried: bool,
}

impl Launch {
    pub fn new(tapped: bool, folder: &Path) -> Self {
        if tapped {
            // 처음 설치했거나 기록을 옮기지 못해도 앱은 연다. 다음 실행 때 한 건만 교체한다.
            let _ = std::fs::rename(
                folder.join("run-app.json"),
                folder.join("run-previous-app.json"),
            );
        }
        Self::watch(tapped)
    }

    fn watch(tapped: bool) -> Self {
        Self {
            page: if tapped { Page::Waiting } else { Page::Done },
            front: false,
            since: None,
            tried: false,
        }
    }

    pub fn front(&mut self, active: bool, now: Instant) -> Next {
        if self.front != active {
            self.front = active;
            self.since = active.then_some(now);
        }
        if active && self.page == Page::Lost {
            return self.died(now);
        }
        Next::Nothing
    }

    // 문서가 열리기 전에는 새로고침할 주소가 없다. 첫 화면을 직접 연다.
    pub fn died(&mut self, now: Instant) -> Next {
        if matches!(self.page, Page::Done | Page::Retry) {
            return Next::Nothing;
        }
        if !self.front {
            self.page = Page::Lost;
            return Next::Nothing;
        }
        if self.tried {
            self.page = Page::Retry;
            return Next::ShowRetry;
        }
        self.tried = true;
        self.page = Page::Waiting;
        self.since = Some(now);
        Next::Home
    }

    pub fn waiting(&self) -> bool {
        matches!(self.page, Page::Waiting | Page::Lost)
    }

    pub fn empty(&mut self, now: Instant) -> Next {
        if self.page == Page::Waiting {
            return self.died(now);
        }
        Next::Nothing
    }

    pub fn tick(&mut self, now: Instant) -> Next {
        if self.page == Page::Waiting
            && self
                .since
                .is_some_and(|start| now.duration_since(start) >= Duration::from_secs(20))
        {
            return self.died(now);
        }
        Next::Nothing
    }

    pub fn drawn(&mut self) -> Next {
        let next = match self.page {
            Page::Retry => Next::HideRetry,
            Page::Waiting => Next::HideLoading,
            Page::Drawn | Page::Done | Page::Lost => return Next::Nothing,
        };
        self.page = Page::Drawn;
        next
    }

    pub fn ready(&mut self) -> Next {
        let next = self.drawn();
        self.page = Page::Done;
        next
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use Next::*;

    fn start() -> Launch {
        Launch::watch(true)
    }

    #[test]
    fn no_frame_gets_one_new_navigation_then_a_button() {
        let (mut launch, t) = (start(), Instant::now());
        let at = |s| t + Duration::from_secs(s);
        launch.front(true, t);
        launch.front(true, at(5));
        assert_eq!(launch.tick(at(19)), Nothing);
        assert_eq!(launch.tick(at(20)), Home);
        assert_eq!(launch.tick(at(39)), Nothing);
        assert_eq!(launch.tick(at(40)), ShowRetry);
        assert_eq!(launch.tick(at(150)), Nothing);
        assert_eq!(launch.drawn(), HideRetry);
        assert_eq!(launch.died(at(200)), ShowRetry);
    }

    #[test]
    fn preparing_a_slow_map_does_not_restart_the_page_or_restore_the_budget() {
        let (mut launch, t) = (start(), Instant::now());
        launch.front(true, t);
        launch.drawn();
        let later = t + Duration::from_secs(200);
        assert_eq!(launch.tick(later), Nothing);
        assert_eq!(launch.died(later), Home);
        launch.drawn();
        assert_eq!(launch.died(later + Duration::from_secs(100)), ShowRetry);
    }

    #[test]
    fn a_background_loss_waits_for_one_foreground_event_and_stops_at_menu() {
        let (mut launch, t) = (start(), Instant::now());
        launch.front(true, t);
        launch.front(false, t);
        let later = t + Duration::from_secs(200);
        assert_eq!(launch.tick(later), Nothing);
        assert_eq!(launch.died(later), Nothing);
        assert_eq!(launch.front(true, later), Home);
        assert_eq!(launch.front(true, later), Nothing);
        launch.drawn();
        launch.ready();
        assert_eq!(launch.died(later), Nothing);
    }

    #[test]
    fn a_late_menu_removes_the_native_button_and_stops_the_timer() {
        let (mut launch, t) = (start(), Instant::now());
        launch.front(true, t);
        assert!(launch.waiting());
        assert_eq!(launch.died(t), Home);
        assert_eq!(launch.died(t), ShowRetry);
        assert_eq!(launch.ready(), HideRetry);
        assert!(!launch.waiting());
        assert_eq!(launch.tick(t + Duration::from_secs(500)), Nothing);
    }

    #[test]
    fn empty_documents_share_one_automatic_retry_with_timeouts() {
        let (mut launch, t) = (start(), Instant::now());
        launch.front(true, t);
        assert_eq!(launch.empty(t), Home);
        assert_eq!(launch.empty(t), ShowRetry);
        assert_eq!(launch.empty(t), Nothing);
        assert_eq!(launch.drawn(), HideRetry);
        assert_eq!(launch.empty(t), Nothing);
        let mut slow = start();
        slow.front(true, t);
        assert_eq!(slow.tick(t + Duration::from_secs(21)), Home);
        assert_eq!(slow.empty(t + Duration::from_secs(22)), ShowRetry);
    }

    #[test]
    fn only_one_loading_label_is_removed_per_navigation() {
        let (mut launch, t) = (start(), Instant::now());
        launch.front(true, t);
        assert_eq!(launch.drawn(), HideLoading);
        assert_eq!(launch.drawn(), Nothing);
        assert_eq!(launch.died(t), Home);
        assert_eq!(launch.ready(), HideLoading);
        assert_eq!(launch.drawn(), Nothing);
    }

    #[test]
    fn only_taps_rotate_one_log_and_recover() {
        let dir = std::env::temp_dir().join(format!("lq-launch-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let (current, previous) = (dir.join("run-app.json"), dir.join("run-previous-app.json"));
        Launch::new(true, &dir);
        fs::write(&current, "one").unwrap();
        let mut measured = Launch::new(false, &dir);
        let t = Instant::now();
        measured.front(true, t);
        assert_eq!(measured.tick(t + Duration::from_secs(60)), Nothing);
        assert_eq!(measured.empty(t), Nothing);
        assert_eq!(measured.drawn(), Nothing);
        assert_eq!(measured.died(t), Nothing);
        assert!(!previous.exists());
        Launch::new(true, &dir);
        assert_eq!(fs::read_to_string(&previous).unwrap(), "one");
        fs::write(&current, "two").unwrap();
        Launch::new(true, &dir);
        assert_eq!(fs::read_to_string(&previous).unwrap(), "two");
        fs::remove_file(previous).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
