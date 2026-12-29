// 명령 하나로 웹 빌드 → 앱에 넣기 → 앱 만들기 → 검사를 잇는다.
// node scripts/app.mjs [cheat|measure] [--built] [--windows] [--sandbox]
//   cheat     무기를 모두 열 수 있는 치트 검증판. 이름과 저장이 정식 앱과 다르다.
//   measure   정식 웹 파일에 검사 대본만 받는 측정판.
//   --built   웹 빌드를 다시 하지 않고 있는 것을 쓴다.
//   --sandbox 맥 앱 샌드박스 권한으로 임시 서명한다.
//   --windows 윈도 설치 파일. 이 맥에서는 LQ_WINDOWS_TOOLS 가 가리키는 폴더의 cargo-xwin 과 LLVM 을 쓴다.
//             설치 파일을 풀 7-Zip은 LQ_NSIS_EXTRACTOR로 지정할 수 있다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desktop, file as main } from '../../../scripts/app-name.mjs';
import { differences, walk } from '../../../tauri/scripts/files.mjs';
import { own, root, stage, step, target, version as versionNow } from '../../../tauri/scripts/stage.mjs';
import { inspectWindowsSetup, newWindowsSetup, nsisExtractor, windowsSetups } from './windows-package.mjs';

const args = process.argv.slice(2), cheat = args.includes('cheat'), measure = args.includes('measure'), windows = args.includes('--windows') || process.platform === 'win32';
const sandbox = args.includes('--sandbox');
if (sandbox && (cheat || windows || process.platform !== 'darwin')) throw new Error('샌드박스는 맥의 정식판과 측정판에서 씁니다.');
const unknown = args.filter(arg => !['cheat', 'measure', '--built', '--windows', '--sandbox'].includes(arg));
if (cheat && measure) throw new Error('치트판과 측정판은 따로 만듭니다.');
if (unknown.length) throw new Error('모르는 인수 ' + unknown.join(' '));
const tools = process.env.LQ_WINDOWS_TOOLS, cross = windows && process.platform !== 'win32';
if (cross && !tools) throw new Error('LQ_WINDOWS_TOOLS 에 윈도 빌드 도구 폴더를 적어야 합니다.');
const extractor = windows ? nsisExtractor() : undefined;
const source = versionNow(), { version } = source;
const work = join(root, '.local-data/tauri'), web = join(work, cheat ? 'web-validation' : 'web');
const staged = stage({ web, source, cheat, built: args.includes('--built') }), { files, texts } = staged;

// 타우리 명령은 이 폴더에 깔고, 맥·윈도·아이폰이 함께 쓰는 코드가 있는 tauri/ 에서 돌린다.
const cli = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const env = { ...process.env, CARGO_TARGET_DIR: target, ...cross && { RUSTUP_HOME: join(tools, 'rustup'), CARGO_HOME: join(tools, 'cargo'), XWIN_CACHE_DIR: join(tools, 'xwin'), NSIS_PATH: join(tools, 'tools/bin'),
  PATH: [join(tools, 'tools/bin'), join(tools, 'tools/llvm/23.1.7_1/bin'), process.env.PATH].join(':') } };
const { name, title, id } = desktop({ sandbox, cheat, measure });
// 파일 이름에는 쌍점을 쓰지 못한다. 맥의 메뉴에 보이는 이름은 Info.plist 에 따로 적는다.
const shown = { CFBundleDisplayName: title, CFBundleName: title }, info = join(work, 'Info.plist');
writeFileSync(info, '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>' + Object.entries(shown).map(([key, text]) => `<key>${key}</key><string>${text}</string>`).join('') + '</dict></plist>\n');
const profile = JSON.stringify({ version, productName: name, identifier: id, bundle: { macOS: { infoPlist: info, ...sandbox && { entitlements: 'Entitlements.plist' } } } });
const release = join(target, cross ? 'x86_64-pc-windows-msvc' : '', 'release');
const previousSetups = windows ? windowsSetups(release, name, version) : undefined;
const webDigest = windows ? differences(files, texts, web).digest : undefined;
if (windows && !webDigest) throw new Error('설치 파일에 넣을 웹 폴더가 빌드와 다릅니다.');
step('앱 만들기', process.execPath, [cli, 'build', '--bundles', windows ? 'nsis' : 'app', ...cheat || measure ? ['--config', 'src-tauri/tauri.validation.conf.json', '--features', 'validation'] : [],
  ...measure ? ['--config', JSON.stringify({ bundle: { resources: { '../../.local-data/tauri/web/': 'web/', '../../.local-data/tauri/web-validation/': null } } })] : [],
  '--config', profile,
  ...cross ? ['--runner', 'cargo-xwin', '--target', 'x86_64-pc-windows-msvc', '--no-sign', '--config', '{"bundle":{"useLocalToolsDir":true}}'] : [], '--', '--locked', '-j', '4'], { cwd: own, env });

const size = path => walk(path).reduce((sum, [, file]) => sum + statSync(file).size, 0), mb = bytes => (bytes / 1e6).toFixed(1) + 'MB';
if (windows) {
  const setup = newWindowsSetup(previousSetups, windowsSetups(release, name, version));
  const { count, digest, programDigest } = inspectWindowsSetup({ setup, release, extractor, staged, webDigest, cheat, measure });
  console.log(`설치 파일 ${setup.path} ${mb(statSync(setup.path).size)}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}`);
  console.log(`웹 파일 ${count}개 SHA-256 ${digest}\n실행 파일 SHA-256 ${programDigest}`);
} else {
  const app = join(target, 'release/bundle/macos', name + '.app'), program = join(app, 'Contents/MacOS', main);
  const delivered = join(app, 'Contents/Resources/web');
  const { wrong, count, bytes, digest } = differences(files, texts, delivered);
  if (wrong.length) throw new Error('앱의 웹 파일이 빌드와 다릅니다.\n' + wrong.slice(0, 20).join('\n'));
  if (!cheat) step('앱 안 치트 검사', process.execPath, ['verification/cheat/cheat-free.mjs', delivered]);
  if (!existsSync(program)) throw new Error('실행 파일이 없습니다.');
  if (!cheat && !measure && readFileSync(program).includes('/__probe')) throw new Error('정식 앱에 검사 코드가 있습니다.');
  for (const [key, wanted] of Object.entries({ ...shown, CFBundleIdentifier: id, CFBundleShortVersionString: version })) {
    const written = execFileSync('plutil', ['-extract', key, 'raw', join(app, 'Contents/Info.plist')], { encoding: 'utf8' }).trim();
    if (written !== wanted) throw new Error(`앱의 ${key} 가 ${written} 입니다. ${wanted} 여야 합니다.`);
  }
  step('서명 확인', 'codesign', ['--verify', '--deep', '--strict', app]);
  if (sandbox) {
    const entitlements = execFileSync('codesign', ['--display', '--entitlements', '-', app], { stdio: ['ignore', 'pipe', 'ignore'] });
    const granted = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', '-'], { input: entitlements, encoding: 'utf8' }));
    const keys = ['com.apple.security.app-sandbox', 'com.apple.security.files.user-selected.read-only'];
    if (keys.some(key => granted[key] !== true) || Object.keys(granted).some(key => !keys.includes(key))) {
      throw new Error('서명에 든 앱 권한이 설정과 다릅니다.');
    }
    console.log('임시 서명 권한', keys.join(', '));
  }
  console.log(`웹 파일 이름과 내용의 SHA-256 ${digest}`);
  console.log(`앱 ${app}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}, 웹 파일 ${count}개 ${mb(bytes)}가 빌드와 같음, 앱 전체 ${mb(size(app))}`);
}
