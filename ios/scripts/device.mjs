// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 기기와 시뮬레이터에서 앱을 깔고, 조건을 주어 돌리고, 결과를 가져온다. 기기 이름은 local.json 의 devices 에 적은 iphone, ipad 이고, 시뮬레이터는 `sim:이름`, 맥에서 도는 iPad 앱은 `mac` 이다.
// node ios/scripts/device.mjs install <기기> | run <기기> --name=… [--build=판] [--scene=pair|stress|parts|open] [--seconds=60] [--fell=40] | code <기기> <판> <빌드폴더> | pull <기기> <이름> | shot <기기> <그림.png> | stop <기기> | remove <기기>
// install, open, stop, remove는 --app 또는 --product와 --channel로 앱을 고른다. open은 켜 두기만 한다.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { named } from '../../scripts/app-name.mjs';
import { edition } from './editions.mjs';
import { app, direct, local, options, over, own, run, trial } from './local.mjs';
import { launchOnMac, openOnMac, stopOnMac } from './mac.mjs';
import { built } from './xcode.mjs';

const runs = join(own, 'runs'), control = (...args) => run('xcrun', ['devicectl', ...args]), sim = (...args) => run('xcrun', ['simctl', ...args]);
/** 시뮬레이터면 그 번호, 아니면 undefined. 이름이 같은 것이 여럿이면 가장 새 iOS 를 고른다. */
export function simulator(name, list = () => JSON.parse(sim('list', 'devices', 'available', '-j')).devices) {
  if (!name.startsWith('sim:')) return undefined;
  const wanted = name.slice(4), found = Object.entries(list()).sort(([a], [b]) => b.localeCompare(a, undefined, { numeric: true })).flatMap(([, all]) => all).filter(each => each.name === wanted || each.udid === wanted);
  if (!found.length) throw new Error('없는 시뮬레이터 ' + wanted);
  return found[0].udid;
}
export const device = name => local().devices[name] ?? name;
/** 켜져 있지 않으면 창 없이 켠다. 켠 것이 이 대본이면 참이다. */
export function boot(udid) {
  if (/\(Booted\)/.test(sim('list', 'devices').split('\n').find(line => line.includes(udid)) ?? '')) return false;
  sim('boot', udid); sim('bootstatus', udid, '-b');
  return true;
}

export function install(name, edition = trial) {
  if (name === 'mac') throw new Error('build.mjs --for=mac으로 구운 뒤 device.mjs open mac으로 켜세요.');
  const udid = simulator(name);
  if (udid) { boot(udid); sim('install', udid, built('simulator', edition)); console.log('설치함', name); return; }
  console.log(control('device', 'install', 'app', '--device', device(name), built('device', edition)).split('\n').filter(line => /bundleID|rror/.test(line)).join('\n'));
}
/** 기다리는 시간의 상한(초). 기여도 분해는 두 바퀴와 더 재기까지 8분쯤 걸린다. */
const patience = ({ scene }) => scene === 'parts' ? 900 : 420;
/** 앱을 켜고 `[끝]` 이 나올 때까지 말을 받아 적는다. `hear(줄)` 은 줄마다 불린다. 결과 두 파일을 가져와 그 자리를 돌려준다. */
export async function launch(name, given, { wait = patience(given), hear = () => {}, keep = false } = {}) {
  if (name === 'mac') return launchOnMac(given, { wait, hear });
  const args = Object.entries(given).map(([key, value]) => `--${key}=${value}`), label = given.name ?? 'run', udid = simulator(name), lines = [];
  mkdirSync(runs, { recursive: true });
  const child = udid
    ? spawn('xcrun', ['simctl', 'launch', '--console-pty', '--terminate-running-process', udid, trial.id, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn('xcrun', ['devicectl', 'device', 'process', 'launch', '--console', '--terminate-existing', '--device', device(name), trial.id, '--', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise(done => {
    const end = setTimeout(() => { console.error('제한 시간을 넘김'); done(); }, wait * 1000);
    const take = chunk => { for (const line of String(chunk).split(/\r?\n/)) if (line.trim()) { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + line); hear(line); if (over(line)) { clearTimeout(end); setTimeout(done, 1500); } } };
    child.stdout.on('data', take); child.stderr.on('data', take); child.on('exit', () => { clearTimeout(end); done(); });
  });
  writeFileSync(join(runs, `${name}-${label}.log`), lines.join('\n'));
  const files = pull(name, label);
  if (!keep) { child.kill('SIGINT'); stop(name); }
  return files;
}
export function pull(name, label) {
  const udid = simulator(name), out = {};
  mkdirSync(runs, { recursive: true });
  for (const [key, file] of [['told', label + '.json'], ['app', label + '-app.json']]) {
    const to = join(runs, `${name}-${file}`);
    rmSync(to, { force: true });
    try {
      if (udid) cpSync(join(sim('get_app_container', udid, trial.id, 'data').trim(), 'Documents', file), to);
      else control('device', 'copy', 'from', '--quiet', '--device', device(name), '--domain-type', 'appDataContainer', '--domain-identifier', trial.id, '--source', 'Documents/' + file, '--destination', to);
      out[key] = to;
    } catch (error) { console.error('가져오지 못함', file, String(error.message).split('\n')[0].slice(0, 160)); }
  }
  return out;
}
/** 이 앱의 프로세스만 끈다. */
export function stop(name, edition = trial, command) {
  if (name === 'mac') return stopOnMac(edition, command);
  const { id, target } = edition;
  const udid = simulator(name);
  if (udid) { try { sim('terminate', udid, id); } catch { /* 이미 꺼졌다. */ } return; }
  const phone = device(name), folder = mkdtempSync(join(tmpdir(), 'lq-ios-stop-'));
  try {
    const query = (what, ...args) => {
      const file = join(folder, what + '.json');
      control('device', 'info', what, '--quiet', '--device', phone, '--json-output', file, ...args);
      return JSON.parse(readFileSync(file)).result;
    };
    const { apps } = query('apps', '--bundle-id', id);
    if (!apps.some(app => app.bundleIdentifier === id)) return;
    const { runningProcesses } = query('processes');
    for (const pid of appProcesses({ id, target }, apps, runningProcesses)) {
      control('device', 'process', 'terminate', '--quiet', '--device', phone, '--pid', String(pid));
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

export function appProcesses({ id, target }, apps, processes) {
  const installed = apps.find(app => app.bundleIdentifier === id);
  if (!installed) return [];
  const devicePath = path => (path.startsWith('file:') ? fileURLToPath(path) : path).replace(/^\/private(?=\/var\/)/, '');
  if (!installed.url) throw new Error(`${id} 앱의 설치 경로를 읽을 수 없습니다.`);
  const executable = join(devicePath(installed.url), target);
  return processes.filter(process => process.executable && devicePath(process.executable) === executable).map(process => process.processIdentifier);
}
// 실제 기기에서 폴더를 교체하면 같은 시험판의 다른 판·기록을 잃을 수 있다. 덮어쓸 파일만 합친다.
export function copyCode(id, source) {
  return ['device', 'copy', 'to', '--quiet', '--device', id, '--domain-type', 'appDataContainer', '--domain-identifier', trial.id,
    '--source', source, '--destination', 'Documents/web', '--remove-existing-content', 'false'];
}
/** 스크립트만 새로 넣는다. 앱을 다시 깔지 않는다. */
function code(name, build, folder) {
  if (typeof build !== 'string' || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(build)) throw new Error('판 이름을 확인하세요.');
  const from = join(own, 'code'), to = join(from, 'web', build, 'game-map'), map = join(resolve(folder), 'game-map'), udid = simulator(name);
  rmSync(from, { recursive: true, force: true }); mkdirSync(join(to, 'assets'), { recursive: true });
  const put = each => writeFileSync(join(to, each), named(each, readFileSync(join(map, each))));
  for (const each of readdirSync(map)) if (/\.(?:html|js|json|css)$/.test(each)) put(each);
  for (const each of readdirSync(join(map, 'assets'))) if (/\.(?:js|css)$/.test(each)) put(join('assets', each));
  if (udid) cpSync(join(from, 'web'), join(sim('get_app_container', udid, trial.id, 'data').trim(), 'Documents/web'), { recursive: true });
  else control(...copyCode(device(name), join(from, 'web')));
  rmSync(from, { recursive: true });
  console.log('코드를 넣음', build);
}
function shot(name, to) { const udid = simulator(name); if (udid) sim('io', udid, 'screenshot', to); else control('device', 'capture', 'screenshot', '--device', device(name), '--destination', to); console.log(existsSync(to) ? statSync(to).size : '찍지 못함'); }
function remove(name, { id } = trial) { const udid = simulator(name); if (udid) sim('uninstall', udid, id); else control('device', 'uninstall', 'app', '--device', device(name), id); console.log('지움', name); }
export async function open(name, edition = trial, command) {
  if (name === 'mac') await openOnMac(edition, command);
  else {
    const udid = simulator(name), { id } = edition;
    if (udid) { boot(udid); sim('launch', udid, id); }
    else control('device', 'process', 'launch', '--device', device(name), id);
  }
  console.log('켬', name);
}

export function deviceEdition(task, { app: formal, product, channel }) {
  const standalone = product !== undefined || channel !== undefined;
  if ((formal || standalone) && !['install', 'open', 'stop', 'remove'].includes(task)) throw new Error('앱 선택은 install, open, stop, remove에서 씁니다.');
  if (formal && standalone) throw new Error('--app은 --product 또는 --channel과 함께 쓸 수 없습니다.');
  return standalone ? edition(product, channel) : formal ? app : trial;
}

if (direct(import.meta)) {
  const [task, ...rest] = process.argv.slice(2), { all, plain: [name, ...more] } = options(rest);
  const { wait, app: formal, product, channel, ...given } = all;
  let selected;
  try { selected = deviceEdition(task, { app: formal, product, channel }); }
  catch (error) { console.error(error.message); process.exit(2); }
  const either = work => () => work(name, selected);
  const tasks = { install: either(install), open: either(open), stop: either(stop), remove: either(remove), code, shot, pull: () => console.log(pull(name, more[0])), run: async () => console.log(await launch(name, given, { wait: Number(wait ?? patience(given)), hear: line => console.log(line.slice(0, 300)) })) };
  if (!Object.hasOwn(tasks, task) || !name) { console.error('쓸 수 있는 것: ' + Object.keys(tasks).join(' ') + ' <기기>'); process.exit(2); }
  await tasks[task](name, ...more);
  process.exit();
}
