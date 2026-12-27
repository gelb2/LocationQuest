// 정본: design/BATTLE-CANON.md 치트 검증판
// 기기의 열과 전원, 화면의 상한을 읽는다. 저전력 모드는 화면을 30장으로 묶는다.
import UIKit

enum DeviceState {
    static func now(at seconds: Double) -> [String: Any] {
        let info = ProcessInfo.processInfo, heat = ["보통", "조금", "높음", "위험"][info.thermalState.rawValue], device = UIDevice.current
        return ["at": (seconds * 10).rounded() / 10, "heat": heat, "lowPower": info.isLowPowerModeEnabled, "battery": (device.batteryLevel * 100).rounded(), "charging": device.batteryState != .unplugged, "front": UIApplication.shared.applicationState == .active, "maxFps": UIScreen.main.maximumFramesPerSecond]
    }
}
