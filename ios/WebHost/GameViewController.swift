// 정본: design/BATTLE-CANON.md 치트 검증판
// 묶음에 든 판 하나를 웹 화면으로 연다. 페이지가 보낸 결과와 말을 Report 에 넘기고, 숨었다 돌아오는 일을 대신한다.
import UIKit
import WebKit

final class GameViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply {
    private let run: RunOptions, files = WebFiles(), report: ResultFiles
    private var web: WKWebView!, timer: Timer?, said = ""

    init(run: RunOptions) { self.run = run; report = ResultFiles(run: run); super.init(nibName: nil, bundle: nil) }
    required init?(coder: NSCoder) { fatalError() }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        guard let build = run.build ?? files.builds.first, files.builds.contains(build) else { report.say("열기 실패", "없는 판 \(run.build ?? "-"). 묶음의 판: \(files.builds.joined(separator: " "))"); return }
        web = WKWebView(frame: view.bounds, configuration: setup(build))
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.isOpaque = true
        web.backgroundColor = .black
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.isInspectable = true
        view.addSubview(web)
        report.more = { [weak self] in
            guard let self else { return [:] }
            return ["build": build, "asked": files.asked, "missing": files.missing, "system": UIDevice.current.systemVersion, "processes": processes]
        }
        report.note()
        timer = Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in self?.sayProcesses(); self?.sayDevice(); self?.report.note() }
        NotificationCenter.default.addObserver(self, selector: #selector(sayDevice), name: ProcessInfo.thermalStateDidChangeNotification, object: nil)
        web.load(URLRequest(url: URL(string: "\(WebFiles.scheme)://\(build)/game-map/index.html?\(run.query)")!))
    }

    private func setup(_ build: String) -> WKWebViewConfiguration {
        let setup = WKWebViewConfiguration(), controller = setup.userContentController
        setup.setURLSchemeHandler(files, forURLScheme: WebFiles.scheme)
        setup.allowsInlineMediaPlayback = true
        setup.mediaTypesRequiringUserActionForPlayback = []
        // 저장은 주소의 앞부분(판의 이름)마다 따로이고, 실행할 때마다 빈 저장에서 시작한다. 앱을 끄면 사라진다.
        setup.websiteDataStore = .nonPersistent()
        controller.add(self, name: "tell")
        controller.addScriptMessageHandler(self, contentWorld: .page, name: "hide")
        // 실행 조건, start.js, 묶음에 든 측정 대본(pair.js) 차례로 게임보다 먼저 돈다. 자바스크립트는 모두 파일에 있다.
        var texts = ["window.lqRun = \(run.json);"]
        for name in ["start.js", "web/pair.js"] {
            guard let text = try? String(contentsOf: Bundle.main.bundleURL.appendingPathComponent(name), encoding: .utf8) else { report.say("열기 실패", "앱에 \(name) 이 없습니다"); continue }
            texts.append(text)
        }
        for text in texts { controller.addUserScript(WKUserScript(source: text, injectionTime: .atDocumentStart, forMainFrameOnly: true)) }
        return setup
    }

    /// 게임이 실제로 도는 프로세스의 번호. Instruments 가 어느 프로세스를 볼지 이것으로 정한다. 스토어에 내지 않는 시험 앱이라 공개되지 않은 이름을 쓴다.
    private var processes: [String: Int] {
        var found = ["app": Int(ProcessInfo.processInfo.processIdentifier)]
        for (name, key) in [("web", "_webProcessIdentifier"), ("gpu", "_gpuProcessIdentifier")] where web.responds(to: NSSelectorFromString(key)) { found[name] = (web.value(forKey: key) as? NSNumber)?.intValue }
        return found
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let pair = message.body as? [String], pair.count == 2 else { return }
        switch pair[0] {
        case "report": report.report(pair[1])
        // 그리기 프로세스는 첫 그림이 나올 때 생긴다. 구간이 바뀔 때 번호를 먼저 살핀다.
        case "구간": sayProcesses(); report.say(pair[0], pair[1])
        default: report.say(pair[0], pair[1])
        }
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

    /// 기기의 열과 전원을 페이지에 넣는다. 10초마다, 그리고 열의 단계가 바뀔 때 부른다. 알림은 다른 스레드에서도 온다.
    @objc private func sayDevice() {
        DispatchQueue.main.async { [self] in
            guard let web, let data = try? JSONSerialization.data(withJSONObject: DeviceState.now(at: ProcessInfo.processInfo.systemUptime)) else { return }
            web.evaluateJavaScript("window.lqDevice = \(String(decoding: data, as: UTF8.self)); void 0")
        }
    }

    /// 번호가 바뀌었을 때만 말한다.
    private func sayProcesses() {
        let now = processes.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }.joined(separator: " ")
        guard now != said else { return }
        said = now
        report.say("프로세스", now)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { sayProcesses(); sayDevice() }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { report.say("죽음", "웹 화면의 프로세스가 끝났다") }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { report.say("열기 실패", "\(error)") }
}
