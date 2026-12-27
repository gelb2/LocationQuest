// 웹 화면의 프로세스가 메모리 때문에 꺼진 뒤에 할 일을 정한다. 타우리의 기본은 꺼지자마자 다시 읽는 것이다.
// 뒤에 있는 동안에는 메모리를 다시 차지하지 않도록 앞으로 돌아온 뒤에 읽고, 1분 안에 또 꺼지면 첫 화면을 연다.
// 표준 라이브러리만 쓴다. ios/tests/host.test.mjs 가 맥에서 이 파일의 시험을 돌린다.
use std::time::{Duration, Instant};

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Next {
    Nothing,
    Reload,
    Home,
}

pub struct Watch {
    front: bool,
    waiting: bool,
    last: Option<Instant>,
}

impl Watch {
    pub const fn new() -> Self {
        Self {
            front: true,
            waiting: false,
            last: None,
        }
    }

    pub fn died(&mut self, now: Instant) -> Next {
        if !self.front {
            self.waiting = true;
            return Next::Nothing;
        }
        let last = self.last.replace(now);
        if last.is_some_and(|last| now.duration_since(last) < Duration::from_secs(60)) {
            Next::Home
        } else {
            Next::Reload
        }
    }

    /// 앱이 앞으로 오거나 뒤로 갔다.
    pub fn front(&mut self, front: bool, now: Instant) -> Next {
        self.front = front;
        if front && std::mem::take(&mut self.waiting) {
            return self.died(now);
        }
        Next::Nothing
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const fn seconds(n: u64) -> Duration {
        Duration::from_secs(n)
    }

    #[test]
    fn a_page_that_dies_in_front_is_read_again_at_once() {
        let (mut watch, began) = (Watch::new(), Instant::now());
        assert_eq!(watch.died(began), Next::Reload);
        assert_eq!(watch.died(began + seconds(61)), Next::Reload);
    }

    #[test]
    fn a_page_that_dies_twice_in_a_minute_goes_back_to_the_first_screen() {
        let (mut watch, began) = (Watch::new(), Instant::now());
        assert_eq!(watch.died(began), Next::Reload);
        assert_eq!(watch.died(began + seconds(20)), Next::Home);
    }

    #[test]
    fn a_page_that_dies_behind_waits_for_the_app_to_come_back() {
        let (mut watch, began) = (Watch::new(), Instant::now());
        assert_eq!(watch.front(false, began), Next::Nothing);
        assert_eq!(watch.died(began), Next::Nothing);
        assert_eq!(watch.front(true, began + seconds(300)), Next::Reload);
        // 앞으로 온 알림은 두 번 온다(다시 보임, 다시 활성). 두 번째에는 할 일이 없다.
        assert_eq!(watch.front(true, began + seconds(300)), Next::Nothing);
    }

    #[test]
    fn coming_back_without_a_death_does_nothing() {
        let (mut watch, began) = (Watch::new(), Instant::now());
        assert_eq!(watch.front(false, began), Next::Nothing);
        assert_eq!(watch.front(true, began + seconds(5)), Next::Nothing);
    }
}
