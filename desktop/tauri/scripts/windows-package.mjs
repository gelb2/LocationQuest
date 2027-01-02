// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// node desktop/tauri/scripts/windows-package.mjs <전달 폴더> <정식 web 폴더> <정식 exe>
import { execFileSync } from 'node:child_process';
import { accessSync, constants, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { file as main } from '../../../scripts/app-name.mjs';
import { differences, sha, walk } from '../../../tauri/scripts/files.mjs';
import { outputs, tainted } from '../../../verification/cheat/cheat-free.mjs';
import { standaloneBundle } from '../../../verification/standalone-bundle.mjs';

const program = main + '.exe';
const machines = new Map([[0x8664, 'x64'], [0x014c, 'x86'], [0xaa64, 'arm64']]);

/** 같은 판 번호의 지난 설치 파일은 날짜와 파일 식별값으로 이번 파일과 구분한다. */
export function windowsSetups(release, name, version) {
  const folder = join(release, 'bundle', 'nsis'), prefix = name + '_' + version + '_';
  const found = new Map();
  for (const file of existsSync(folder) ? readdirSync(folder) : []) {
    if (!file.startsWith(prefix)) continue;
    const arch = /^(x64|x86|arm64)-setup\.exe$/.exec(file.slice(prefix.length))?.[1];
    if (!arch) continue;
    const path = join(folder, file), stats = lstatSync(path, { bigint: true });
    if (!stats.isFile()) throw new Error('윈도 설치 파일을 읽을 수 없습니다. ' + path);
    const stamp = [stats.dev, stats.ino, stats.size, stats.mtimeNs, stats.ctimeNs].join('/');
    found.set(path, { path, arch, stamp });
  }
  return found;
}

export function newWindowsSetup(before, after) {
  const made = [...after.values()].filter(item => before.get(item.path)?.stamp !== item.stamp);
  if (made.length !== 1) throw new Error(`이번 빌드의 윈도 설치 파일이 하나여야 합니다. 찾은 파일 ${made.length}개.`);
  return made[0];
}

/** 검사기는 명시한 경로, 로컬 교차 빌드 도구, PATH 순서로 찾는다. */
export function nsisExtractor(env = process.env) {
  const { LQ_NSIS_EXTRACTOR: requested, LQ_WINDOWS_TOOLS: tools } = env;
  const names = process.platform === 'win32' ? ['7zz.exe', '7z.exe'] : ['7zz', '7z'];
  const search = (env.PATH ?? '').split(delimiter).filter(Boolean);
  const local = tools && process.platform === 'darwin' ? resolve(tools, 'tools/sevenzip/26.06_1/libexec/7zz') : undefined;
  const candidates = requested ? [resolve(requested)] : [
    ...(local ? [local] : []),
    ...search.flatMap(dir => names.map(name => resolve(dir.replace(/^"|"$/g, ''), name))),
  ];
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK);
      if (lstatSync(candidate).isDirectory()) continue;
      return candidate;
    } catch {}
  }
  throw new Error('NSIS를 풀 7-Zip이 없습니다. LQ_NSIS_EXTRACTOR에 실행 파일 경로를 적거나 PATH에 7zz 또는 7z를 두세요.');
}

function windowsProgram(path, marker) {
  if (!lstatSync(path).isFile()) throw new Error('윈도 실행 파일을 읽을 수 없습니다. ' + path);
  const bytes = readFileSync(path);
  const pe = bytes.length >= 64 ? bytes.readUInt32LE(0x3c) : 0;
  const arch = pe >= 64 && pe + 6 <= bytes.length && bytes.readUInt16LE(0) === 0x5a4d && bytes.readUInt32LE(pe) === 0x4550
    ? machines.get(bytes.readUInt16LE(pe + 4)) : undefined;
  if (!arch) throw new Error('윈도 실행 파일의 PE 아키텍처를 확인하지 못했습니다. ' + path);
  return { arch, digest: sha(bytes), validation: bytes.includes('/__probe'), marked: !marker || bytes.includes(`\0${marker}\0`) };
}

function checkProgram(value, { arch, digest, validation }) {
  if (!value.marked) throw new Error('윈도 실행 파일에 제품 표식이 없습니다.');
  if (value.arch !== arch) throw new Error(`윈도 실행 파일은 ${value.arch}입니다. ${arch}여야 합니다.`);
  if (value.validation !== validation) {
    throw new Error(validation ? '윈도 시험판 실행 파일에 검사 기능이 없습니다.' : '윈도 정식 실행 파일에 검사 기능이 있습니다.');
  }
  if (value.digest !== digest) throw new Error('윈도 실행 파일이 이번 빌드의 실행 파일과 다릅니다.');
}

export function stagedWindowsWebDigest({ files, texts }, web) {
  const { wrong, digest } = differences(files, texts, web);
  if (wrong.length) throw new Error('설치 파일에 넣을 웹 폴더가 빌드와 다릅니다.\n' + wrong.slice(0, 20).join('\n'));
  if (!digest) throw new Error('설치 파일을 만들기 전 웹 파일의 해시를 확인하지 못했습니다.');
  return digest;
}

function checkWeb(folder, { files, texts, cheat = false, mode }) {
  const web = join(folder, 'web');
  // 독립 앱에는 index.html 을 넣지 않는다.
  if (!existsSync(join(web, 'source.json')) || !existsSync(join(web, 'game-map', mode ? 'home.html' : 'index.html'))) {
    throw new Error('윈도 묶음에 웹 파일이나 빌드 정보가 없습니다.');
  }
  if (mode) standaloneBundle(mode, walk(web).map(([name]) => name));
  const result = differences(files, texts, web);
  if (result.wrong.length) throw new Error('윈도 묶음의 웹 파일이 빌드와 다릅니다.\n' + result.wrong.slice(0, 20).join('\n'));
  const marked = tainted(outputs(web));
  if (cheat !== Boolean(marked.length)) {
    throw new Error(cheat ? '윈도 치트판에 치트 코드가 없습니다.' : '윈도 묶음에 치트 코드가 있습니다. ' + marked.slice(0, 20).join(', '));
  }
  return result;
}

function checkNames(folder, allowed) {
  if (!lstatSync(folder).isDirectory()) throw new Error('윈도 설치 폴더가 없습니다. ' + folder);
  const extra = readdirSync(folder).filter(name => !allowed.includes(name));
  if (extra.length) throw new Error('윈도 묶음에 예상하지 않은 파일이 있습니다. ' + extra.slice(0, 20).join(', '));
}

// 설치 위치에 없는 NSIS 자체 항목은 풀기 도구에 따라 설치 파일과 나란히 보인다.
const installerFiles = ['$PLUGINSDIR', '$TEMP', '[NSIS].nsi', 'uninstall.exe'];
const unpackNsis = (extractor, file, folder) => execFileSync(extractor, ['x', '-tNsis', '-y', '-bso0', '-bsp0', '-o' + folder, file]);

/** `name`, `mode`, `marker` 는 독립 앱의 실행 파일 이름, 진입 모드, 실행 파일의 표식이다. 적지 않으면 통합 앱이다. */
export function inspectWindowsSetup({ setup, release, extractor, staged, webDigest, cheat = false, measure = false, name, mode, marker }, unpack = unpackNsis) {
  if (typeof webDigest !== 'string' || !/^[0-9a-f]{64}$/.test(webDigest)) throw new Error('설치 파일을 만들기 전 웹 해시가 필요합니다.');
  const exe = name ? name + '.exe' : program;
  const reference = windowsProgram(join(release, exe), marker), validation = cheat || measure;
  // 풀기 전에 Rust 후보의 아키텍처와 판을 먼저 확인한다.
  const expected = { arch: setup.arch, digest: reference.digest, validation };
  checkProgram(reference, expected);
  const temp = mkdtempSync(join(tmpdir(), 'lq-nsis-'));
  try {
    unpack(extractor, resolve(setup.path), temp);
    const wrapped = join(temp, '$INSTDIR'), nested = existsSync(wrapped);
    const folder = nested ? wrapped : temp;
    if (nested) checkNames(temp, ['$INSTDIR', ...installerFiles]);
    checkNames(folder, [exe, 'web', ...installerFiles]);
    checkProgram(windowsProgram(join(folder, exe), marker), expected);
    const result = checkWeb(folder, { ...staged, cheat, mode });
    if (result.digest !== webDigest) throw new Error('윈도 설치 파일을 만드는 동안 웹 빌드가 바뀌었습니다.');
    return { ...result, programDigest: reference.digest };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** 전달 폴더를 검증한 정식 앱의 실행 파일과 스테이징한 웹 폴더에 견준다. */
export function inspectWindowsDelivery(folder, expectedWeb, expectedProgram) {
  checkNames(folder, [program, 'web']);
  const reference = windowsProgram(expectedProgram), validation = false;
  checkProgram(reference, { ...reference, validation });
  checkProgram(windowsProgram(join(folder, program)), { ...reference, validation });
  const result = checkWeb(folder, { files: new Map(walk(expectedWeb)), texts: new Map() });
  return { ...result, programDigest: reference.digest };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.length !== 3) throw new Error('전달 폴더·정식 web 폴더·정식 exe 경로를 차례로 적으세요.');
  const { count, digest, programDigest } = inspectWindowsDelivery(...args);
  console.log(`웹 파일 ${count}개 SHA-256 ${digest}\n실행 파일 SHA-256 ${programDigest}`);
}
