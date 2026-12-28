// 화면과 소리의 설정. 타우리가 내놓지 않는 것만 이름으로 부른다. 모두 메인 스레드에서 부른다.
use objc2::msg_send;
use objc2::runtime::{AnyClass, AnyObject};
use std::ffi::CStr;
use tauri::webview::PlatformWebview;

pub type Id = *mut AnyObject;

/// 늘 있는 클래스만 부른다.
pub fn class(name: &CStr) -> &'static AnyClass {
    AnyClass::get(name).unwrap_or_else(|| panic!("{name:?} 클래스가 없습니다."))
}

/// 사용자가 듣던 음악을 끊지 않고, 게임을 켜 둔 동안 화면이 꺼지지 않게 한다.
pub fn start() {
    // SAFETY: 이름과 인자의 꼴은 AVAudioSession.h 와 UIApplication.h 에 적힌 그대로다.
    unsafe {
        let session: Id = msg_send![class(c"AVAudioSession"), sharedInstance];
        let ambient: Id = msg_send![class(c"NSString"), stringWithUTF8String: c"AVAudioSessionCategoryAmbient".as_ptr()];
        // 1 은 mixWithOthers 다.
        let _: bool = msg_send![session, setCategory: ambient, withOptions: 1usize, error: std::ptr::null_mut::<Id>()];
        let app: Id = msg_send![class(c"UIApplication"), sharedApplication];
        let () = msg_send![app, setIdleTimerDisabled: true];
    }
}

/// 창을 만든 뒤에 한 번. 가로 두 방향만 쓰고, 상태 막대와 홈 막대를 숨기고, 가장자리에서 미는 동작은 게임이 먼저 받는다.
pub fn window(view: &PlatformWebview) {
    let (host, page): (Id, Id) = (view.view_controller().cast(), view.inner().cast());
    // SAFETY: 앞의 넷은 tao 의 화면 관리자(platform_impl/ios/view.rs)가 만드는 이름이고, 나머지는 UIKit 과 WebKit 의 것이다.
    unsafe {
        let () = msg_send![host, setPrefersStatusBarHidden: true];
        let () = msg_send![host, setPrefersHomeIndicatorAutoHidden: true];
        // 가로 두 방향(1 << 3, 1 << 4)과 네 가장자리(1 + 2 + 4 + 8).
        let () = msg_send![host, setSupportedInterfaceOrientations: 24usize];
        let () = msg_send![host, setPreferredScreenEdgesDeferringSystemGestures: 15usize];
        let scroll: Id = msg_send![page, scrollView];
        let () = msg_send![scroll, setScrollEnabled: false];
        // 스크롤을 끄면 휠도 페이지에 오지 않는다. 앱이 받아 넘긴다(ios/native/Trackpad.mm).
        let () = msg_send![class(c"LQTrackpad"), attach: page];
        // 웹 화면이 외장 키보드의 키를 받지 못할 때도 앱이 받아 넘긴다(ios/native/Keyboard.mm).
        let () = msg_send![class(c"LQKeyboard"), attach: page];
        // 2 는 never 다. 카메라 구멍 옆까지 게임이 쓴다.
        let () = msg_send![scroll, setContentInsetAdjustmentBehavior: 2isize];
        let black: Id = msg_send![class(c"UIColor"), blackColor];
        let above: Id = msg_send![page, superview];
        let frame: Id = msg_send![page, window];
        for each in [page, scroll, above, frame] {
            if !each.is_null() {
                let () = msg_send![each, setBackgroundColor: black];
            }
        }
    }
}

/// 페이지를 여는 동안에는 뒤의 검은 바탕이 보이게 두고, 다 열리면 불투명하게 바꿔 화면을 겹쳐 그리는 일을 없앤다.
pub fn page(view: &PlatformWebview, ready: bool) {
    let page: Id = view.inner().cast();
    // SAFETY: with_webview 는 웹 화면이 살아 있는 동안 메인 스레드에서 부른다.
    unsafe {
        let () = msg_send![page, setOpaque: ready];
    }
}
