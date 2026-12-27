// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 묶음(pack.mjs)을 넣어 앱을 굽는다. 프로젝트와 구운 앱은 .local-data/ios 에만 생긴다.
// node ios/scripts/build.mjs [--for=device | unsigned | simulator]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { direct, local, options, own, root, run, web } from './local.mjs';

/** device 는 서명한 기기용, unsigned 는 서명 없이 기기용으로 구워지는지 보는 것, simulator 는 시뮬레이터용이다. */
export const kinds = {
  device: { destination: 'generic/platform=iOS', folder: 'derived', more: ['-allowProvisioningUpdates'] },
  unsigned: { destination: 'generic/platform=iOS', folder: 'derived-unsigned', more: ['CODE_SIGNING_ALLOWED=NO'] },
  simulator: { destination: 'generic/platform=iOS Simulator', folder: 'derived-simulator', more: ['CODE_SIGNING_ALLOWED=NO', 'ARCHS=arm64'] },
};
const project = join(own, 'LQCheat.xcodeproj');

function build(kind) {
  const { destination, folder, more } = kinds[kind], xcconfig = join(own, 'local.xcconfig');
  if (!existsSync(join(web, 'builds.json'))) throw new Error('묶음이 없습니다. 먼저 pack.mjs 를 실행하세요.');
  writeFileSync(xcconfig, kind === 'device' ? `DEVELOPMENT_TEAM = ${local().team}\n` : '');
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'ios/project.yml'), '--project', own, '--project-root', own], { env: { ...process.env, LQ_IOS: join(root, 'ios') } });
  if (kind === 'device') return buildInXcode();
  const log = join(own, `build-${kind}.log`), { status, stdout, stderr } = spawnSync('xcodebuild', ['-project', project, '-scheme', 'LQCheat', '-configuration', 'Release', '-destination', destination, '-derivedDataPath', join(own, folder), ...more, 'build'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  writeFileSync(log, stdout + stderr);
  console.log(stdout.split('\n').filter(line => /error[: ]|warning: .*swift|\*\* BUILD/.test(line)).slice(-12).join('\n'));
  if (status) { console.error('빌드 실패. 기록 ' + log); process.exitCode = 1; } else console.log(built(kind));
}
/** 명령줄의 서명은 키체인에서 막히므로 Xcode 앱으로 굽는다(HeavyMach docs/wireless-device-workflow.md). 이름에 "My Mac"과 "Any iOS"가 없는 실제 기기를 골라야 그 기기가 등록된다. 이 대본이 켠 Xcode만 끈다. */
function buildInXcode() {
  const was = spawnSync('pgrep', ['-x', 'Xcode'], { encoding: 'utf8' }).stdout.trim(), settings = join(project, 'project.xcworkspace/xcuserdata', process.env.USER + '.xcuserdatad');
  // 구운 앱을 이 폴더에 둔다. 기본 자리에 두면 사본이 쌓인다.
  mkdirSync(settings, { recursive: true });
  writeFileSync(join(settings, 'WorkspaceSettings.xcsettings'), `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>BuildLocationStyle</key><string>UseAppPreferences</string><key>CustomBuildLocationType</key><string>RelativeToDerivedData</string><key>DerivedDataCustomLocation</key><string>${join(own, 'xcode')}</string><key>DerivedDataLocationStyle</key><string>AbsolutePath</string></dict></plist>`);
  run('open', ['-g', '-a', 'Xcode', project]);
  const say = run('osascript', ['-e', `
    with timeout of 900 seconds
      tell application "Xcode"
        repeat 60 times
          if (exists workspace document "LQCheat.xcodeproj") and (loaded of workspace document "LQCheat.xcodeproj") then exit repeat
          delay 1
        end repeat
        set opened to workspace document "LQCheat.xcodeproj"
        set chosen to false
        repeat with each in run destinations of opened
          set called to name of each
          if not chosen and called does not contain "My Mac" and called does not contain "Any iOS" and called does not contain "Simulator" and (platform of each is "iphoneos") then
            set active run destination of opened to each
            set chosen to true
          end if
        end repeat
        if not chosen then return "실제 기기가 보이지 않습니다"
        set result_ to build opened
        repeat until completed of result_
          delay 1
        end repeat
        set told to (status of result_ as text)
        repeat with each in build errors of result_
          set told to told & linefeed & (message of each)
        end repeat
        close opened
        return told
      end tell
    end timeout`]);
  console.log('Xcode 앱 빌드', say.trim());
  if (!was) run('osascript', ['-e', 'tell application "Xcode" to quit']);
  if (!/succeeded/.test(say)) process.exitCode = 1;
}
/** 그 꼴로 가장 나중에 구운 앱의 자리. */
export function built(kind) {
  const found = [], look = (folder, depth) => { if (depth && existsSync(folder)) for (const name of readdirSync(folder)) { const path = join(folder, name); if (name === 'LQCheat.app') found.push(path); else if (statSync(path).isDirectory() && !/\.(?:build|noindex|app)$/.test(name)) look(path, depth - 1); } };
  look(join(own, kind === 'device' ? 'xcode' : kinds[kind].folder), 6);
  const ready = kind === 'device' ? found.filter(path => existsSync(join(path, '_CodeSignature'))) : found;
  if (!ready.length) throw new Error(`${kind} 앱이 없습니다. 먼저 build.mjs --for=${kind} 를 실행하세요.`);
  return ready.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}
if (direct(import.meta)) build(options(process.argv.slice(2)).value('for', 'device'));
