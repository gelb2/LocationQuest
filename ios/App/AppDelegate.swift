// 정본: design/BATTLE-CANON.md 치트 검증판
// 앱을 켜면 실행 조건을 읽어 웹 화면 하나를 연다.
import AVFoundation
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // 사용자가 듣던 음악을 끊지 않는다.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
        application.isIdleTimerDisabled = true
        UIDevice.current.isBatteryMonitoringEnabled = true
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = GameViewController(run: RunOptions(ProcessInfo.processInfo.arguments))
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}
