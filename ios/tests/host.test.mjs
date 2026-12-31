import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { homeAddress, oldAddress } from '../../verification/cheat/home-entry.mjs';

const rustc = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'bin/rustc'), at = path => fileURLToPath(new URL('../../' + path, import.meta.url));
const hostSources = 'packages/LQSharedHost/Sources/LQSharedHost';

// 아이폰용 러스트 가운데 표준 라이브러리만 쓰는 파일의 시험을 맥에서 돌린다. 나머지는 앱을 구워 켜 보아야 안다.
for (const file of ['ios/host/revive.rs', 'ios/host/validation/launch.rs', 'ios/host/validation/options.rs']) {
  test(`${file} 의 러스트 시험이 통과한다`, { skip: !existsSync(rustc) && '러스트가 깔려 있지 않습니다' }, () => {
    const folder = mkdtempSync(join(tmpdir(), 'lq-host-')), program = join(folder, 'test');
    try {
      const made = spawnSync(rustc, ['--test', '--edition', '2021', '-A', 'dead_code', '-o', program, at(file)], { cwd: at('tauri'), encoding: 'utf8' });
      assert.equal(made.status, 0, made.stderr);
      const ran = spawnSync(program, { encoding: 'utf8' });
      assert.equal(ran.status, 0, ran.stdout);
      assert.match(ran.stdout, /test result: ok\. [1-9]\d* passed/);
    } finally { rmSync(folder, { recursive: true }); }
  });
}

test('시험판이 여는 두 주소는 맥과 안드로이드가 쓰는 것과 같고, 입장 대본은 start.js 보다 먼저 돈다', () => {
  const options = readFileSync(at('ios/host/validation/options.rs'), 'utf8'), host = readFileSync(at('ios/host/validation.rs'), 'utf8');
  for (const address of [homeAddress(), oldAddress()]) assert.ok(options.includes(`"${address}"`), address);
  assert.match(host, /packed\("entry\.js"\)/);
  assert.match(host, /initialization_script\(entry\)\s*\.initialization_script\(include_str!\("start\.js"\)\)\s*\.initialization_script\(pair\)/);
});

test('웹 화면의 스크롤을 끈 앱은 트랙패드와 마우스의 휠을 받아 페이지에 넘긴다', () => {
  const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const screen = read('host/screen.rs'), native = read(hostSources + '/Trackpad.mm');
  assert.match(screen, /setScrollEnabled: false/);
  assert.match(screen, /class\(c"LQTrackpad"\), attach: page/);
  assert.match(read('native/project.yml'), /package: LQSharedHost/);
  for (const kind of ['UIScrollTypeMaskAll', 'UIEventTypeScroll', 'UIEventTypeTransform']) assert.ok(native.includes(kind), kind);
});

test('앱은 외장 키보드의 정해 둔 키와 누름·뗌·취소만 페이지에 넘긴다', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const native = read('../' + hostSources + '/Keyboard.mm'), project = read('../native/project.yml'), web = read('../../game-mode/src/input/hardware-keys.js');
  assert.match(read('../host/screen.rs'), /class\(c"LQKeyboard"\), attach: page/);
  assert.match(read('../packages/LQSharedHost/Package.swift'), /cxxSettings:.*"-fobjc-arc"/);
  assert.match(project, /sdk: GameController\.framework/);
  for (const kind of ['GCKeyboardDidConnectNotification', 'GCKeyboardDidDisconnectNotification', 'UIApplicationWillResignActiveNotification', '__weak WKWebView', '{cancel:true}']) assert.ok(native.includes(kind), kind);
  // 알림을 받는 함수는 알림 하나를 인자로 받고, 다시 이을 때 앞 처리기와 그것이 대기열에 남긴 키를 버린다.
  const heardBy = [...native.matchAll(/addObserver:self selector:@selector\((\w+:?)\)/g)].map(([, name]) => name);
  assert.equal(heardBy.length, 3);
  for (const name of heardBy) assert.ok(native.includes(`- (void)${name}(NSNotification *)`), name);
  assert.match(native, /_input\.keyChangedHandler = nil;[\s\S]*turn = \+\+_turn;[\s\S]*own->_turn == turn/);
  // 앱이 보내는 이름과 웹이 받는 이름이 같다.
  const sent = [...native.matchAll(/@\(GCKeyCode\w+\): @"(\w+)"/g)].map(([, code]) => code).sort();
  const heard = [...web.match(/const names = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): '/g)].map(([, code]) => code).sort();
  assert.ok(sent.length > 0);
  assert.deepEqual(sent, heard);
  for (const [i, name] of ['One', 'Two', 'Three', 'Four', 'Five'].entries()) {
    assert.ok(native.includes(`@(GCKeyCode${name}): @"Digit${i + 1}"`), `전략 타격 ${i + 1}번`);
  }
});

test('직접 켠 첫 창의 웹 화면 위에 글자가 잘 보이게 띄우고, 재시도 단추를 보이기 전에 걷는다', () => {
  const host = readFileSync(at('ios/host/validation.rs'), 'utf8'), native = readFileSync(at(`ios/${hostSources}/Retry.mm`), 'utf8');
  const opened = host.slice(host.indexOf('pub fn opened('), host.indexOf('pub fn loaded('));
  assert.match(opened, /options\.values\.is_empty\(\)[\s\S]*\.waiting\(\)[\s\S]*lq_loading\(page\.cast\(\), true\)/);
  assert.match(host, /Next::HideLoading => \{\s*with_page.*lq_loading\(page\.cast\(\), false\)/);
  assert.match(host, /text == "빈 문서"[\s\S]*watch\.empty\(Instant::now\(\)\)/);
  for (const part of ['label.text = @"NOW LOADING"', 'label.text = @"첫 화면 다시 여는 중"', 'label.textColor = UIColor.whiteColor',
    'loading.backgroundColor = [UIColor colorWithRed:', 'loading.userInteractionEnabled = NO', '[loading removeFromSuperview]',
    '[host insertSubview:item aboveSubview:page]', '[host bringSubviewToFront:item]', 'placeAbove(page, loading)', 'style.baseBackgroundColor']) assert.ok(native.includes(part), part);
  assert.match(native, /lq_show_retry\([\s\S]*lq_loading\(page, false\);[\s\S]*placeAbove\(page, button\)/);
  assert.match(native, /lq_open_home\([\s\S]*stringWithUTF8String:lq_recovery_url\(\)[\s\S]*loadRequest/);
  assert.doesNotMatch(native, /tauri:\/\/localhost/);
});

test('시험판은 nonPersistentDataStore 대신 분리된 지속 저장소 ID를 쓰고 사이트 저장만 비워 Metal 셰이더 캐시를 보존한다', () => {
  const host = readFileSync(at('ios/host/validation.rs'), 'utf8');
  const mod = readFileSync(at('ios/host/mod.rs'), 'utf8');
  const reader = readFileSync(at('tauri/apple/SourceReader.mm'), 'utf8');
  const desktopMod = readFileSync(at('desktop/tauri/src/mod.rs'), 'utf8');
  assert.doesNotMatch(host, /\.incognito\(/);
  assert.match(host, /\.data_store_identifier\(DATA_STORE_ID\)/);
  assert.match(host, /clear_site_data\(&DATA_STORE_ID,/);
  assert.doesNotMatch(host, /get_webview_window\("main"\)/);
  assert.doesNotMatch(mod, /get_webview_window\("main"\)/);
  assert.match(mod, /is_active_window\(app,\s*page\.label\(\)\)/);
  assert.match(mod, /RunEvent::SceneRequested[\s\S]*active_window\(app\)\.is_none\(\)/);
  assert.match(desktopMod, /data_store_identifier\(validation::DATA_STORE_ID\)/);
  assert.match(reader, /lq_clear_site_data/);
  assert.match(reader, /dispatch_async\(dispatch_get_main_queue\(\)/);
  assert.doesNotMatch(reader, /runMode:NSDefaultRunLoopMode/);
  assert.match(reader, /WKWebsiteDataTypeLocalStorage/);
  assert.doesNotMatch(reader, /WKWebsiteDataTypeDiskCache/);
});

test('lq_teardown_webview 는 InnerWebView::drop 이 늦거나(iOS 미발행) 호출 전이면 WKWebView/WKUserContentController 를 과다 해제하지 않는다', { skip: process.platform !== 'darwin' && 'macOS 에서만 Objective-C++ 검증을 실행합니다' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-teardown-')), src = join(folder, 'probe.mm'), bin = join(folder, 'probe');
  try {
    const mm = `
#import <Foundation/Foundation.h>
#import <WebKit/WebKit.h>
#import <AppKit/AppKit.h>
#import <objc/runtime.h>
extern "C" void lq_teardown_webview(void *view);
@interface LQProbeTracker : NSObject
@property(nonatomic, copy) void (^onDealloc)();
@end
@implementation LQProbeTracker
- (void)dealloc { if (self.onDealloc) self.onDealloc(); }
@end
int main() {
    [NSApplication sharedApplication];
    CFTypeRef rustWebview = NULL, rustMgr = NULL;
    __weak id weakWv = nil, weakMgr = nil;
    __block int wvDeallocs = 0, mgrDeallocs = 0;
    @autoreleasepool {
        WKWebViewConfiguration *cfg = [[WKWebViewConfiguration alloc] init];
        WKWebView *wv = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 100, 100) configuration:cfg];
        WKUserContentController *mgr = cfg.userContentController;
        LQProbeTracker *t1 = [[LQProbeTracker alloc] init]; t1.onDealloc = ^{ wvDeallocs++; };
        LQProbeTracker *t2 = [[LQProbeTracker alloc] init]; t2.onDealloc = ^{ mgrDeallocs++; };
        objc_setAssociatedObject(wv, "t", t1, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        objc_setAssociatedObject(mgr, "t", t2, OBJC_ASSOCIATION_RETAIN_NONATOMIC);
        weakWv = wv; weakMgr = mgr;
        rustWebview = CFBridgingRetain(wv);
        rustMgr = CFBridgingRetain(mgr);
    }
    lq_teardown_webview((void *)rustWebview);
    for (int i = 0; i < 3; i++) {
        @autoreleasepool { [[NSRunLoop mainRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.1]]; }
    }
    if (weakWv == nil || wvDeallocs > 0 || weakMgr == nil || mgrDeallocs > 0) {
        fprintf(stderr, "premature dealloc before InnerWebView::drop: weakWv=%p wvDeallocs=%d weakMgr=%p mgrDeallocs=%d\\n", weakWv, wvDeallocs, weakMgr, mgrDeallocs);
        return 1;
    }
    return 0;
}
`;
    writeFileSync(src, mm);
    const built = spawnSync('clang++', ['-std=c++17', '-fobjc-arc', '-framework', 'Foundation', '-framework', 'WebKit', '-framework', 'AppKit', at('tauri/apple/SourceReader.mm'), src, '-o', bin], { encoding: 'utf8' });
    assert.equal(built.status, 0, built.stderr);
    const ran = spawnSync(bin, { encoding: 'utf8', env: { ...process.env, NSZombieEnabled: 'YES' } });
    assert.equal(ran.status, 0, ran.stderr + ran.stdout);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
