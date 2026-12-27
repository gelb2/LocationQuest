// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 묶음(pack.mjs)을 넣어 앱을 굽는다. 프로젝트와 구운 앱은 .local-data/ios 에만 생긴다.
// node ios/scripts/build.mjs [--for=device | mac | simulator | unsigned]
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ios } from '../../scripts/app-name.mjs';
import { direct, local, options, own, root, run, web } from './local.mjs';
import { buildIn, products, project } from './xcode.mjs';

/** device 는 이어 둔 아이폰과 아이패드에 깔 것, mac 은 맥에서 iPad 앱으로 켤 것이다. 둘은 서명이 들어 Xcode 앱으로 굽는다. unsigned 는 서명 없이 기기용으로 구워지는지만 본다. */
export const kinds = {
  device: { folder: products, signed: true },
  mac: { folder: products, signed: true },
  simulator: { folder: join(own, 'derived-simulator'), destination: 'generic/platform=iOS Simulator', more: ['CODE_SIGNING_ALLOWED=NO', 'ARCHS=arm64'] },
  unsigned: { folder: join(own, 'derived-unsigned'), destination: 'generic/platform=iOS', more: ['CODE_SIGNING_ALLOWED=NO'] },
};

function build(kind) {
  const { folder, signed, destination, more } = kinds[kind];
  if (!existsSync(join(web, 'builds.json'))) throw new Error('묶음이 없습니다. 먼저 pack.mjs 를 실행하세요.');
  writeFileSync(join(own, 'local.xcconfig'), signed ? `DEVELOPMENT_TEAM = ${local().team}\n` : '');
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'ios/project.yml'), '--project', own, '--project-root', own], { env: { ...process.env, LQ_IOS: join(root, 'ios'), LQ_APP_ID: ios.trial.id, LQ_APP_NAME: ios.trial.name } });
  if (signed) { if (!buildIn(kind)) process.exitCode = 1; return; }
  const log = join(own, `build-${kind}.log`), { status, stdout, stderr } = spawnSync('xcodebuild', ['-project', project, '-scheme', 'LQCheat', '-configuration', 'Release', '-destination', destination, '-derivedDataPath', folder, ...more, 'build'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  writeFileSync(log, stdout + stderr);
  console.log(stdout.split('\n').filter(line => /error[: ]|\.swift.*warning:|\*\* BUILD/.test(line)).slice(-12).join('\n'));
  if (status) { console.error('빌드 실패. 기록 ' + log); process.exitCode = 1; } else console.log(built(kind));
}
/** 그 꼴로 가장 나중에 구운 앱의 자리. device 와 mac 은 같은 자리에 구우므로 기기에 깔기 전에는 device 로 다시 굽는다. */
export function built(kind) {
  const { folder, signed } = kinds[kind], found = [];
  const look = (at, depth) => { if (depth && existsSync(at)) for (const name of readdirSync(at)) { const path = join(at, name); if (name === 'LQCheat.app') found.push(path); else if (statSync(path).isDirectory() && !/\.(?:build|noindex|app)$/.test(name)) look(path, depth - 1); } };
  look(folder, 6);
  const ready = signed ? found.filter(path => existsSync(join(path, '_CodeSignature'))) : found, made = path => statSync(signed ? join(path, '_CodeSignature') : path).mtimeMs;
  if (!ready.length) throw new Error(`${kind} 앱이 없습니다. 먼저 build.mjs --for=${kind} 를 실행하세요.`);
  return ready.sort((a, b) => made(b) - made(a))[0];
}
if (direct(import.meta)) {
  const kind = options(process.argv.slice(2)).value('for', 'device');
  if (!kinds[kind]) { console.error('쓸 수 있는 것: ' + Object.keys(kinds).join(' ')); process.exit(2); }
  build(kind);
}
