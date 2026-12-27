// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 서명이 드는 일은 Xcode 앱에 시킨다. 명령줄의 서명은 키체인에서 막힌다(HeavyMach docs/wireless-device-workflow.md).
// 이 대본이 켠 Xcode만 끈다. 켜져 있던 Xcode에서는 우리 프로젝트만 닫는다.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { own, run } from './local.mjs';

export const project = join(own, 'LQCheat.xcodeproj'), products = join(own, 'xcode');
const opened = 'workspace document "LQCheat.xcodeproj"';
let open = false, started = false;

/** 구운 앱을 `products` 에 둔다. 기본 자리에 두면 사본이 쌓인다. */
function settle() {
  const settings = join(project, 'project.xcworkspace/xcuserdata', process.env.USER + '.xcuserdatad');
  mkdirSync(settings, { recursive: true });
  writeFileSync(join(settings, 'WorkspaceSettings.xcsettings'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>BuildLocationStyle</key><string>UseAppPreferences</string><key>CustomBuildLocationType</key><string>RelativeToDerivedData</string><key>DerivedDataCustomLocation</key><string>${products}</string><key>DerivedDataLocationStyle</key><string>AbsolutePath</string></dict></plist>`);
}
function close() {
  spawnSync('osascript', ['-e', `tell application "Xcode" to close ${opened}`]);
  if (started) spawnSync('osascript', ['-e', 'tell application "Xcode" to quit']);
}
function start() {
  if (open) return;
  started = !spawnSync('pgrep', ['-x', 'Xcode'], { encoding: 'utf8' }).stdout.trim();
  settle();
  run('open', ['-g', '-a', 'Xcode', project]);
  open = true;
  process.once('exit', close);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(130));
}
const text = value => '"' + String(value).replace(/[\\"]/g, '\\$&') + '"';

/** 프로젝트가 다 열리기를 기다려 실행할 자리를 고르고 `work` 를 한다. `spots` 에 고른 자리의 차례가 들어 있다. 기기의 이름은 내보내지 않는다. */
export const script = (place, work) => `
with timeout of 900 seconds
  tell application "Xcode"
    repeat 60 times
      if (exists ${opened}) then
        if (loaded of ${opened}) then exit repeat
      end if
      delay 1
    end repeat
    set opened to ${opened}
    delay 4
    set spots to {}
    repeat with i from 1 to count of run destinations of opened
      set p to ""
      try
        set p to (platform of (run destination i of opened)) as text
      end try
      set n to (name of (run destination i of opened)) as text
      if ${place === 'mac' ? 'n contains "My Mac"' : 'p is "iphoneos" and n does not contain "My Mac" and n does not contain "Any iOS"'} then set end of spots to i
    end repeat
    if spots is {} then return "자리가 없습니다"
    ${work}
  end tell
end timeout`;
/** 보이는 자리마다 한 번씩 굽는다. 기기는 골라서 구워야 개발자 계정에 등록되므로 이어 둔 기기를 모두 돈다. 모두 성공했으면 참이다. */
export function buildIn(place) {
  start();
  const said = run('osascript', ['-e', script(place, `set told to ""
    repeat with k from 1 to count of spots
      set active run destination of opened to run destination (item k of spots) of opened
      delay 3
      set done to build opened
      repeat until completed of done
        delay 1
      end repeat
      set told to told & (status of done as text) & linefeed
      repeat with each in build errors of done
        set told to told & (message of each) & linefeed
      end repeat
    end repeat
    return told`)]).trim();
  console.log(place === 'mac' ? 'Xcode 앱 빌드(맥)' : 'Xcode 앱 빌드(이어 둔 기기마다 한 줄)', said);
  return said.split('\n').every(state => state === 'succeeded');
}
/** 맥에서 iPad 앱으로 켠다. 끝나기를 기다리지 않는다. */
export function runOnMac(args) {
  start();
  const said = run('osascript', ['-e', script('mac', `set active run destination of opened to run destination (item 1 of spots) of opened
    delay 3
    run opened with command line arguments {${args.map(text).join(', ')}}
    return "켬"`)]).trim();
  if (said !== '켬') throw new Error('맥에서 켜지 못함: ' + said);
}
/** 마지막에 시킨 일의 상태와 오류. */
export function lastState() {
  return spawnSync('osascript', ['-e', `tell application "Xcode"
    set done to last scheme action result of ${opened}
    set told to (status of done) as text
    repeat with each in build errors of done
      set told to told & linefeed & (message of each)
    end repeat
    return told
  end tell`], { encoding: 'utf8' }).stdout.trim();
}
export function stopOnMac() { if (open) spawnSync('osascript', ['-e', `tell application "Xcode" to stop ${opened}`]); }
