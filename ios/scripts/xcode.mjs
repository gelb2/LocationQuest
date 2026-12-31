// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더)
// xcodebuild 로 앱을 묶는다. 서명이 드는 것은 로그인한 화면의 세션에서 돌린다(tauri/scripts/aqua.mjs). Xcode 앱은 쓰지 않는다.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inAqua } from '../../tauri/scripts/aqua.mjs';
import { app, local, run, trial } from './local.mjs';
import { workspace } from './workspace.mjs';

/** device 는 등록된 아이폰과 아이패드에 깔 것, mac 은 맥에서 iPad 앱으로 켤 것, archive 는 Xcode 의 보관용 묶음(.xcarchive)이다. unsigned 는 기기용으로 구워지는지만 본다.
 * archive 에는 서명하지 않는다. 서명하면 정식 앱의 번들 ID 가 개발자 계정에 등록되고, 이것은 되돌리기 어렵다. */
export const kinds = {
  device: { signed: true, destination: 'generic/platform=iOS' },
  mac: { signed: true, destination: 'platform=macOS,arch=arm64,variant=Designed for iPad' },
  archive: { destination: 'generic/platform=iOS' },
  simulator: { destination: 'generic/platform=iOS Simulator', simulator: true },
  unsigned: { destination: 'generic/platform=iOS' },
};
const project = ({ work, target }) => join(work, target + '.xcodeproj');
export const derived = (kind, { work }) => join(work, 'derived-' + kind), archived = ({ work, target }) => join(work, target + '.xcarchive');

export function built(kind, edition = trial) {
  const config = edition.configuration ?? 'Release';
  const sdk = kinds[kind].simulator ? 'iphonesimulator' : 'iphoneos';
  const folder = kind === 'archive' ? join(archived(edition), 'Products/Applications') : join(derived(kind, edition), 'Build/Products', `${config}-${sdk}`);
  const path = join(folder, edition.target + '.app');
  const selectors = edition.product ? ` --product=${edition.product} --channel=${edition.channel}` : edition === app ? ' --app' : '';
  if (!existsSync(join(path, kinds[kind].signed ? '_CodeSignature' : 'Info.plist'))) throw new Error(`${kind} 앱이 없습니다. 먼저 build.mjs --for=${kind}${selectors} 를 실행하세요.`);
  return path;
}

/** `register` 는 `destination` 의 기기를 개발자 계정에 등록하게 한다. */
export const command = (kind, edition, { destination = kinds[kind].destination, register = false } = {}) => [
  '-project', project(edition), '-scheme', edition.target, '-configuration', 'Release', '-destination', destination, '-derivedDataPath', derived(kind, edition),
  ...kinds[kind].signed ? ['-allowProvisioningUpdates'] : ['CODE_SIGNING_ALLOWED=NO'], ...register ? ['-allowProvisioningDeviceRegistration'] : [],
  ...kind === 'archive' ? ['-archivePath', archived(edition), 'archive'] : ['build'],
];

const workspaceSelection = (kind, edition) => [
  '-workspace', workspace, '-scheme', edition.scheme, '-configuration', edition.configuration, '-derivedDataPath', derived(kind, edition),
];

export function workspaceCommand(kind, edition, { destination = kinds[kind].destination, register = false } = {}) {
  const { signed } = kinds[kind];
  if (register && !signed) throw new Error('--register requires --for=device or --for=mac.');
  return [
    ...workspaceSelection(kind, edition), '-destination', destination,
    ...signed ? ['-allowProvisioningUpdates'] : ['CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'CODE_SIGN_IDENTITY='],
    ...register ? ['-allowProvisioningDeviceRegistration'] : [],
    ...kind === 'archive' ? ['-archivePath', archived(edition), 'archive'] : ['build'],
  ];
}
/** `-showdestinations` 의 글에서 지금 쓸 수 있는 아이폰과 아이패드를 고른다. */
export const connected = text => [...text.matchAll(/\{ platform:iOS, (?:arch:[^,]+, )?id:([^,]+), name:([^\n]+?) \}/g)].map(([, id, name]) => ({ id, name })).filter(({ id, name }) => !id.includes('placeholder') && !name.includes(', error:'));

/** 앱을 묶고 성공했는지 준다. 기록은 `edition.work` 의 build-<꼴>.log 에 있다. 팀과 인증서, 기기의 이름은 적지 않는다. */
export async function bundle(kind, edition, register = false, team) {
  const { signed } = kinds[kind], log = join(edition.work, `build-${kind}.log`);
  const selection = edition.product ? workspaceSelection(kind, edition) : ['-project', project(edition), '-scheme', edition.target, '-derivedDataPath', derived(kind, edition)];
  const devices = register && kind === 'device' ? connected(run('xcodebuild', [...selection, '-showdestinations'], { stdio: ['ignore', 'pipe', 'ignore'] })) : [];
  if (register && kind === 'device' && !devices.length) throw new Error('이어 둔 아이폰이나 아이패드가 없습니다. 등록할 기기를 잇고 잠금을 푼 뒤에 다시 하세요.');
  const hidden = signed ? [team ?? local().team, ...devices.flatMap(({ id, name }) => [id, name])] : [], texts = [];
  for (const destination of devices.length ? devices.map(({ id }) => 'id=' + id) : [undefined]) {
    const makeCommand = edition.product ? workspaceCommand : command;
    const args = makeCommand(kind, edition, { destination, register });
    console.log(`▸ 앱 묶기 ${kind}` + (texts.length ? ` (${texts.length + 1}번째 기기)` : ''));
    const { code, text } = signed ? await inAqua('/usr/bin/xcodebuild', args, { cwd: edition.work, hidden }) : unsigned(args);
    texts.push(text);
    writeFileSync(log, texts.join('\n'));
    console.log(text.split('\n').filter(line => /error[: ]|\*\* (?:BUILD|ARCHIVE)|Undefined symbol/.test(line)).slice(-12).join('\n'));
    if (!code) continue;
    if (!register && /isn't registered|no devices|doesn't include the currently selected device/i.test(text)) console.error('이 기기가 개발자 계정에 없습니다. --register 를 붙이면 등록합니다.');
    console.error('빌드 실패. 기록 ' + log);
    return false;
  }
  return true;
}
function unsigned(args) {
  const { status, stdout, stderr, error } = spawnSync('xcodebuild', args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (error) throw error;
  return { code: status ?? 1, text: stdout + stderr };
}
