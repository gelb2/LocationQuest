// 정본: design/BATTLE-CANON.md 치트 검증판
// 앱을 켜면 실행 조건을 읽어 웹 화면 하나를 연다.
import AVFoundation
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // 사용자가 듣던 음악을 끊지 않는다.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
        application.isIdleTimerDisabled = true
        UIDevice.current.isBatteryMonitoringEnabled = true
        return true
    }
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let setup = UISceneConfiguration(name: nil, sessionRole: session.role)
        setup.delegateClass = SceneDelegate.self
        return setup
    }
}

/// iOS 27 은 창을 장면(UIScene)에 붙이지 않는 앱을 켜지 않는다.
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = GameViewController(run: RunOptions(ProcessInfo.processInfo.arguments))
        window.makeKeyAndVisible()
        self.window = window
    }
}
