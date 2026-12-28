// 기기의 열과 전원, 화면의 상한, 웹 화면의 프로세스 번호를 읽는다. 저전력 모드는 화면을 30장으로 묶는다.
use crate::platform::screen::{class, Id};
use objc2::rc::autoreleasepool;
use objc2::runtime::{AnyObject, Sel};
use objc2::{msg_send, sel};
use serde_json::{json, Value};
use std::ffi::{c_char, CStr};

fn info() -> Id {
    // SAFETY: 앱에 하나뿐인 값이고 어느 스레드에서나 읽는다.
    unsafe { msg_send![class(c"NSProcessInfo"), processInfo] }
}

/// 0 보통, 1 조금, 2 높음, 3 위험. 어느 스레드에서나 부른다.
pub fn heat() -> isize {
    autoreleasepool(|_| unsafe { msg_send![info(), thermalState] })
}

pub fn uptime() -> f64 {
    unsafe { msg_send![info(), systemUptime] }
}

fn device() -> Id {
    unsafe { msg_send![class(c"UIDevice"), currentDevice] }
}

pub fn watch_battery() {
    // SAFETY: 메인 스레드에서 앱이 켜질 때 한 번 부른다.
    unsafe {
        let () = msg_send![device(), setBatteryMonitoringEnabled: true];
    }
}

/// 메인 스레드에서 부른다. UIApplicationStateActive는 0이다.
pub fn active() -> bool {
    unsafe {
        let app: Id = msg_send![class(c"UIApplication"), sharedApplication];
        let state: isize = msg_send![app, applicationState];
        state == 0
    }
}

/// `at` 은 부르는 쪽이 재는 시계의 초다.
pub fn now(at: f64) -> Value {
    // SAFETY: 이름과 값의 꼴은 NSProcessInfo.h, UIDevice.h, UIApplication.h, UIScreen.h 에 적힌 그대로다.
    unsafe {
        let low: bool = msg_send![info(), isLowPowerModeEnabled];
        let battery: f32 = msg_send![device(), batteryLevel];
        let power: isize = msg_send![device(), batteryState];
        let screen: Id = msg_send![class(c"UIScreen"), mainScreen];
        let heat = ["보통", "조금", "높음", "위험"][heat().clamp(0, 3) as usize];
        let battery = (battery * 100.0).round() as i64;
        let most: isize = msg_send![screen, maximumFramesPerSecond];
        json!({
            "at": (at * 10.0).round() / 10.0,
            "heat": heat,
            "lowPower": low,
            "battery": battery,
            "charging": power != 1,
            "front": active(),
            "maxFps": most,
        })
    }
}

/// 메인 스레드에서 부른다.
pub fn system() -> String {
    unsafe {
        let text: Id = msg_send![device(), systemVersion];
        let bytes: *const c_char = msg_send![text, UTF8String];
        CStr::from_ptr(bytes).to_string_lossy().into_owned()
    }
}

/// app 은 이 앱, web 은 계산, gpu 는 그리기를 맡은 프로세스다. Instruments 가 어느 프로세스를 볼지 이것으로 정한다.
/// 스토어에 내지 않는 시험판이라 공개되지 않은 이름을 쓴다.
pub fn processes(page: Id) -> Vec<(&'static str, i64)> {
    let mut found = vec![("app", i64::from(std::process::id()))];
    // SAFETY: 그 이름이 있을 때만 부르고, 값은 pid_t(i32)다.
    let mut look = |name: &'static str, key: Sel| unsafe {
        let page: &AnyObject = &*page;
        if page.class().responds_to(key) {
            let id: i32 = if name == "web" {
                msg_send![page, _webProcessIdentifier]
            } else {
                msg_send![page, _gpuProcessIdentifier]
            };
            found.push((name, i64::from(id)));
        }
    };
    look("gpu", sel!(_gpuProcessIdentifier));
    look("web", sel!(_webProcessIdentifier));
    found
}
