// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 아이폰·아이패드용 치트 앱을 묶고 굽고 설치하고 돌린다. 기기 번호와 팀 값은 .local-data/ios/local.json 에만 둔다.
// node verification/cheat/ios/app.mjs pack [--files=files.json,…] [--around=2] | build | install <기기> | code <기기> | run <기기> --name=… [--seconds=…] | pull <기기> <이름> | shot <기기> <그림.png> | stop <기기> | remove <기기>
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { constants, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { built, visitorAnswer } from '../serve.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url)), own = join(root, '.local-data/ios'), web = join(own, 'web'), app = 'com.gelb2.locationquest.cheat';
const [command, ...rest] = process.argv.slice(2), value = name => rest.find(arg => arg.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const run = (tool, args, options = {}) => execFileSync(tool, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, ...options });
/** { team, devices: { iphone: UDID, ipad: UDID } } */
const local = () => JSON.parse(readFileSync(join(own, 'local.json')));
const device = name => local().devices[name] ?? name, control = (...args) => run('xcrun', ['devicectl', ...args]);

const walk = (folder, tell) => { for (const entry of readdirSync(folder, { withFileTypes: true })) { const path = join(folder, entry.name); if (entry.isDirectory()) walk(path, tell); else tell(path); } };
const tileOf = path => /(?:^|\/)(-?\d+_-?\d+)(?=[/.-])/.exec(path)?.[1];

/** 시험에 드는 파일만 묶는다. 조각은 앞서 잰 판이 부른 것과 그 둘레 `around` 칸까지 넣는다. */
function pack() {
  const lists = (value('files') ?? '').split(',').filter(Boolean).flatMap(path => JSON.parse(readFileSync(path))), around = Number(value('around') ?? 2), map = join(built, 'game-map');
  const tiles = new Set();
  for (const path of lists) { const id = /\/cities\/seoul\/tiles\//.test(path) && tileOf(path); if (id) { const [x, z] = id.split('_').map(Number); for (let i = -around; i <= around; i++) for (let k = -around; k <= around; k++) tiles.add((x + i) + '_' + (z + k)); } }
  const asked = new Set(lists), folders = new Set(lists.map(path => dirname(path)));
  rmSync(web, { recursive: true, force: true });
  let count = 0, bytes = 0;
  const sizes = {}, put = (from, to) => { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to, { mode: constants.COPYFILE_FICLONE }); const { size } = statSync(from); count++; bytes += size; const key = to.slice(web.length + 1).split('/').slice(0, 4).join('/'); sizes[key] = (sizes[key] ?? 0) + size; };
  walk(map, path => {
    const at = '/game-map' + path.slice(map.length), inSeoul = at.startsWith('/game-map/cities/seoul/'), id = inSeoul && tileOf(at);
    // 조각의 것은 둘레에 드는 조각만, 나머지는 앞서 부른 폴더의 것을 모두 넣는다. 스크립트와 첫 파일은 늘 넣는다.
    const wanted = asked.has(at) || /^\/game-map\/(?:assets\/[^/]+\.(?:js|css)|[^/]+)$/.test(at) || (id ? tiles.has(id) : !tileOf(at) && folders.has(dirname(at)) && !/\/models$/.test(dirname(at)));
    if (wanted) put(path, join(web, at));
  });
  const sound = join(root, 'game-mode/public');
  walk(sound, path => { const at = '/game-mode' + path.slice(sound.length); if (asked.has(at) || !lists.length) put(path, join(web, at)); });
  for (const at of asked) if (!at.startsWith('/game-map/') && !at.startsWith('/game-mode/') && existsSync(join(root, 'public', at)) && statSync(join(root, 'public', at)).isFile()) put(join(root, 'public', at), join(web, at));
  const answers = Object.fromEntries(['/api/visits', '/seoul-events/map.json', '/api/map/argos-copy', '/api/map/tours', '/api/map/argos-course', '/api/map/buildings/seoul/edits'].map(path => [path, visitorAnswer(path)]));
  writeFileSync(join(web, 'api.json'), JSON.stringify(answers));
  console.log(`묶은 파일 ${count}개 ${(bytes / 1048576).toFixed(0)}MB, 조각 ${tiles.size}개`);
  for (const [key, size] of Object.entries(sizes).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log((size / 1048576).toFixed(1).padStart(8) + 'MB ' + key);
}

function build() {
  const { team } = local(), xcconfig = join(own, 'local.xcconfig'), project = join(own, 'LQCheat.xcodeproj');
  writeFileSync(xcconfig, `DEVELOPMENT_TEAM = ${team}\n`);
  mkdirSync(web, { recursive: true });
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'verification/cheat/ios/project.yml'), '--project', own, '--project-root', own], { env: { ...process.env, LQ_IOS_SOURCES: join(root, 'verification/cheat/ios/Sources'), LQ_IOS_WEB: web, LQ_IOS_LOCAL: xcconfig } });
  // 서명이 막히면 어느 단계에서 막혔는지 기록에 남는다.
  const log = join(own, 'xcodebuild.log'), { status, stdout, stderr } = spawnSync('xcodebuild', ['-project', project, '-scheme', 'LQCheat', '-configuration', 'Release', '-destination', 'generic/platform=iOS', '-derivedDataPath', join(own, 'derived'), '-allowProvisioningUpdates', 'build'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  writeFileSync(log, stdout + stderr);
  console.log(stdout.split('\n').filter(line => /error[: ]|errSec|BUILD|CodeSign /.test(line)).slice(-12).join('\n'));
  if (status && /errSecInternalComponent/.test(stdout)) buildInXcode(project);
  else if (status) { console.error('빌드 실패. 기록 ' + log); process.exitCode = 1; }
}
/** 명령줄의 서명이 키체인에서 막히면 같은 프로젝트를 Xcode 앱으로 굽는다(HeavyMach docs/wireless-device-workflow.md). 이 대본이 켠 Xcode만 끈다. */
function buildInXcode(project) {
  const was = spawnSync('pgrep', ['-x', 'Xcode'], { encoding: 'utf8' }).stdout.trim();
  // 구운 앱을 이 폴더에 둔다. 기본 자리에 두면 사본이 쌓인다.
  const settings = join(project, 'project.xcworkspace/xcuserdata', process.env.USER + '.xcuserdatad');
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
        repeat with each in run destinations of opened
          if name of each contains "Any iOS Device" then set active run destination of opened to each
        end repeat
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
/** 두 길 가운데 나중에 구운 앱. */
function packed() {
  const found = [], look = (folder, depth) => { if (depth && existsSync(folder)) for (const name of readdirSync(folder)) { const path = join(folder, name); if (name === 'LQCheat.app') { if (existsSync(join(path, '_CodeSignature'))) found.push(path); } else if (statSync(path).isDirectory() && !/\.(?:build|noindex|app)$/.test(name)) look(path, depth - 1); } };
  look(join(own, 'xcode'), 6); look(join(own, 'derived/Build'), 4);
  if (!found.length) throw new Error('서명한 앱이 없습니다. 먼저 build 를 실행하세요.');
  return found.sort((a, b) => statSync(join(b, '_CodeSignature')).mtimeMs - statSync(join(a, '_CodeSignature')).mtimeMs)[0];
}

function launch(name) {
  const args = rest.slice(1).filter(arg => arg.startsWith('--') && !arg.startsWith('--wait=')), label = value('name') ?? 'run', folder = join(own, 'runs');
  mkdirSync(folder, { recursive: true });
  const child = spawn('xcrun', ['devicectl', 'device', 'process', 'launch', '--console', '--terminate-existing', '--device', device(name), app, '--', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  const lines = [], end = setTimeout(() => { console.error('제한 시간을 넘김'); child.kill('SIGINT'); }, (Number(value('wait')) || 420) * 1000);
  const hear = chunk => { for (const line of String(chunk).split('\n')) if (line.trim()) { lines.push(line); console.log(new Date().toTimeString().slice(0, 8), line.slice(0, 300)); if (/^\[끝\]/.test(line)) { clearTimeout(end); setTimeout(() => child.kill('SIGINT'), 1500); } } };
  child.stdout.on('data', hear); child.stderr.on('data', hear);
  child.on('exit', () => { clearTimeout(end); writeFileSync(join(folder, `${name}-${label}.log`), lines.join('\n')); pull(name, label); });
}
function pull(name, label) {
  const folder = join(own, 'runs');
  mkdirSync(folder, { recursive: true });
  for (const file of [label + '.json', label + '-app.json']) {
    const to = join(folder, `${name}-${file}`);
    try { control('device', 'copy', 'from', '--quiet', '--device', device(name), '--domain-type', 'appDataContainer', '--domain-identifier', app, '--source', 'Documents/' + file, '--destination', to); console.log('가져옴', to, statSync(to).size); } catch (error) { console.error('가져오지 못함', file, String(error.message).split('\n')[0].slice(0, 120)); }
  }
}
/** 이 앱의 프로세스만 번호로 끈다. */
function stop(name) {
  const file = join(own, 'processes.json');
  control('device', 'info', 'processes', '--quiet', '--device', device(name), '--json-output', file);
  const mine = JSON.parse(readFileSync(file)).result.runningProcesses.filter(each => each.executable?.endsWith('/LQCheat.app/LQCheat'));
  rmSync(file);
  for (const { processIdentifier } of mine) control('device', 'process', 'terminate', '--quiet', '--device', device(name), '--pid', String(processIdentifier));
  console.log('끈 프로세스', mine.length);
}
const tasks = {
  pack, build, pull: () => pull(rest[0], rest[1]), stop: () => stop(rest[0]), run: () => launch(rest[0]),
  install: () => console.log(control('device', 'install', 'app', '--device', device(rest[0]), packed()).split('\n').filter(line => /bundleID|installationURL|rror/.test(line)).join('\n')),
  /** 스크립트만 새로 넣는다. 앱을 다시 깔지 않는다. */
  code() {
    const from = join(own, 'code/web/game-map'), map = join(built, 'game-map');
    rmSync(join(own, 'code'), { recursive: true, force: true }); mkdirSync(join(from, 'assets'), { recursive: true });
    for (const name of readdirSync(map)) if (/\.(?:html|js|json|css)$/.test(name)) cpSync(join(map, name), join(from, name));
    for (const name of readdirSync(join(map, 'assets'))) if (/\.(?:js|css)$/.test(name)) cpSync(join(map, 'assets', name), join(from, 'assets', name));
    control('device', 'copy', 'to', '--quiet', '--device', device(rest[0]), '--domain-type', 'appDataContainer', '--domain-identifier', app, '--source', join(own, 'code/web'), '--destination', 'Documents/web', '--remove-existing-content', 'true');
    console.log('코드를 넣음');
  },
  shot: () => console.log(control('device', 'capture', 'screenshot', '--device', device(rest[0]), '--destination', rest[1])),
  remove: () => console.log(control('device', 'uninstall', 'app', '--device', device(rest[0]), app)),
};
if (!tasks[command]) { console.error('모르는 일 ' + command + '. 쓸 수 있는 것: ' + Object.keys(tasks).join(' ')); process.exit(2); }
await tasks[command]();
