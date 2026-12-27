// 정본: design/BATTLE-CANON.md 치트 검증판
// 묶음에 든 치트 빌드를 웹 화면 하나로 열고, 극단시험의 결과를 앱의 Documents 에 적는다.
import AVFoundation
import UIKit
import WebKit

@main
final class App: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // 사용자가 듣던 음악을 끊지 않는다.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers)
        application.isIdleTimerDisabled = true
        UIDevice.current.isBatteryMonitoringEnabled = true
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = Game(run: Run(ProcessInfo.processInfo.arguments))
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

/// 실행 인자로 받은 조건. `--이름=값` 꼴이다.
struct Run {
    var values: [String: String] = [:]
    init(_ arguments: [String]) {
        for each in arguments.dropFirst() where each.hasPrefix("--") {
            let parts = each.dropFirst(2).split(separator: "=", maxSplits: 1).map(String.init)
            values[parts[0]] = parts.count > 1 ? parts[1] : "1"
        }
    }
    func text(_ name: String, _ plain: String) -> String { values[name] ?? plain }
    func number(_ name: String, _ plain: Double) -> Double { values[name].flatMap(Double.init) ?? plain }
    var name: String { text("name", "run") }
}

final class Game: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    private let run: Run, files = WebFiles(), began = Date()
    private var web: WKWebView!, device: [[String: Any]] = [], lines: [String] = [], timer: Timer?

    init(run: Run) { self.run = run; super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError() }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(files, forURLScheme: WebFiles.scheme)
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        // 실행할 때마다 빈 저장에서 시작한다. 앱을 끄면 사라진다.
        setup.websiteDataStore = .nonPersistent()
        setup.userContentController.add(self, name: "tell")
        setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "hide")
        setup.userContentController.addUserScript(WKUserScript(source: startScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: view.bounds, configuration: setup)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.isOpaque = true
        web.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.isInspectable = true
        view.addSubview(web)
        note()
        timer = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in self?.note(); self?.keepFiles() }
        let clock = run.text("clock", "14:00"), at = run.text("at", "37.566344,126.990997")
        web.load(URLRequest(url: URL(string: "\(WebFiles.scheme)://app/game-map/index.html?city=seoul&view=3d&battle=1&region=yongsan&at=\(at)&clock=\(clock)&seed=\(run.text("seed", "2"))")!))
    }

    /// 게임보다 먼저 도는 글. 시험 조건을 넘기고, 소리는 셈만 하고 내보내지 않으며, 계산 속도를 잰다.
    private func startScript() -> String {
        let parts = run.text("parts", "").split(separator: ",").map { "'\($0)'" }.joined(separator: ",")
        return """
        (() => {
          const tell = (kind, value) => webkit.messageHandlers.tell.postMessage([kind, typeof value === 'string' ? value : JSON.stringify(value)]);
          window.lqStress = { seconds: \(run.number("seconds", 60)), view: '\(run.text("view", "극단"))', parts: [\(parts)], each: \(run.number("each", 25)), partView: '\(run.text("partView", "탑뷰"))', hide: \(run.number("hide", 1) > 0) };
          window.lqStressTell = text => tell('report', text);
          window.lqStressHide = seconds => webkit.messageHandlers.hide.postMessage(seconds);
          for (const kind of ['log', 'warn', 'error']) { const plain = console[kind]; console[kind] = (...all) => { tell(kind, all.map(each => each?.stack ?? String(each)).join(' ').slice(0, 1500)); plain.apply(console, all); }; }
          addEventListener('error', event => tell('error', String(event.error?.stack ?? event.message).slice(0, 1500)));
          addEventListener('unhandledrejection', event => tell('error', String(event.reason?.stack ?? event.reason).slice(0, 1500)));
          const ratio = \(run.number("ratio", 0)); if (ratio) Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio });
          if (\(run.number("mute", 1) > 0)) {
            const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination').get, quiet = new WeakMap();
            Object.defineProperty(BaseAudioContext.prototype, 'destination', { configurable: true, get() { if (this instanceof OfflineAudioContext) return real.call(this); let gain = quiet.get(this); if (!gain) { quiet.set(this, gain = this.createGain()); gain.gain.value = 0; gain.connect(real.call(this)); } return gain; } });
          }
          // 제 속도로 도는지: 같은 셈을 두 번 하고 뒤의 시간을 적는다. 가속이 꺼지면 수십 배가 된다.
          const sum = () => { let a = 1.1; const from = performance.now(); for (let i = 1; i < 2e7; i++) a = Math.fround(a * 1.0000001 + (i & 7) * .5) % 1e6; return [performance.now() - from, a]; };
          sum(); tell('speed', { loopMs: +sum()[0].toFixed(1), secure: isSecureContext, crypto: Boolean(crypto.subtle), origin: location.origin, agent: navigator.userAgent, screen: [screen.width, screen.height, devicePixelRatio] });
        })();
        """
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let pair = message.body as? [String], pair.count == 2 else { return }
        let time = String(format: "%.1f", Date().timeIntervalSince(began))
        if pair[0] == "report" { note(); write("\(run.name).json", pair[1]); keepFiles(); print("[보고] \(time)초 \(pair[1].count)자"); if pair[1].range(of: "\"complete\":\\s*true", options: .regularExpression) != nil { print("[끝] \(time)초") } }
        else { lines.append("\(time) \(pair[0]) \(pair[1])"); print("[\(pair[0])] \(time) \(pair[1].prefix(400))"); keepFiles() }
        fflush(stdout)
    }

    /// 웹 화면을 떼었다가 붙인다. 페이지는 숨었다가 돌아온 것으로 안다.
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        let seconds = (message.body as? NSNumber)?.doubleValue ?? 3
        web.removeFromSuperview()
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { [self] in
            web.frame = view.bounds
            view.addSubview(web)
            replyHandler(true, nil)
        }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { lines.append("\(Date().timeIntervalSince(began)) 죽음 웹 화면의 프로세스가 끝났다"); print("[죽음] 웹 화면의 프로세스가 끝났다"); fflush(stdout); keepFiles() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { lines.append("열기 실패 \(error)"); print("[열기 실패] \(error)"); fflush(stdout); keepFiles() }

    /// 기기의 열과 전원. 저전력 모드는 화면을 30장으로 묶는다.
    private func note() {
        let info = ProcessInfo.processInfo, heat = ["보통", "조금", "높음", "위험"][info.thermalState.rawValue]
        device.append(["at": (Date().timeIntervalSince(began) * 10).rounded() / 10, "heat": heat, "lowPower": info.isLowPowerModeEnabled, "battery": (UIDevice.current.batteryLevel * 100).rounded(), "charging": UIDevice.current.batteryState != .unplugged, "freeMB": Int(os_proc_available_memory() / 1_048_576), "front": UIApplication.shared.applicationState == .active, "maxFps": UIScreen.main.maximumFramesPerSecond])
    }
    private func keepFiles() {
        let whole: [String: Any] = ["name": run.name, "arguments": run.values, "device": device, "lines": lines, "asked": files.asked, "missing": files.missing, "system": UIDevice.current.systemVersion]
        if let data = try? JSONSerialization.data(withJSONObject: whole, options: [.sortedKeys]) { write("\(run.name)-app.json", String(decoding: data, as: UTF8.self)) }
    }
    private func write(_ name: String, _ text: String) {
        let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        try? text.write(to: folder.appendingPathComponent(name), atomically: true, encoding: .utf8)
    }
}
