// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더)
// 타우리 공용 코드(tauri/)와 ios/host 를 라이브러리 하나로 굽는다. Xcode 프로젝트가 그것을 앱에 넣는다.
// 타우리의 명령(tauri ios)을 쓰지 않는 까닭은 ios/README.md 의 굽는 방식에 있다.
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { own as shared, step, target } from '../../tauri/scripts/stage.mjs';
import { borrow, placed } from './borrow.mjs';
import { root, run } from './local.mjs';

const home = process.env.CARGO_HOME ?? join(homedir(), '.cargo'), pins = join(root, 'ios/native/Package.resolved');
/** 못 박은 Swift 꾸러미의 주소와 커밋. */
export const pinned = text => JSON.parse(text).pins.map(({ location, state }) => `${location} ${state.revision}`).sort().join('\n');

/** 타우리가 제 Swift 코드를 굽는 폴더. Cargo.lock 에 적힌 판의 원본이다. */
function swiftFolder() {
  const version = /\nname = "tauri"\nversion = "([^"]+)"/.exec(readFileSync(join(shared, 'src-tauri/Cargo.lock'), 'utf8'))[1], from = join(home, 'registry/src');
  const found = (existsSync(from) ? readdirSync(from) : []).map(name => join(from, name, `tauri-${version}`, 'mobile/ios-api')).find(existsSync);
  if (!found) throw new Error(`타우리 ${version} 의 원본이 없습니다. tauri/src-tauri 에서 cargo fetch --locked --target aarch64-apple-ios 를 먼저 하세요.`);
  return found;
}

/** `place` 에 맞는 라이브러리를 구워 `edition.work` 에 놓는다. 시험판이면 재는 기능(validation)을 함께 넣는다. */
export function library(edition, { simulator, validation, version }) {
  const triple = 'aarch64-apple-ios' + (simulator ? '-sim' : ''), place = join(edition.work, 'rust', simulator ? 'iphonesimulator' : 'iphoneos');
  // 타우리의 Swift 코드는 꾸러미 하나(swift-rs)를 GitHub 에서 받는다. 받을 커밋을 타우리의 폴더에 적어 두고 굽는다.
  // 그 폴더는 다른 저장소의 타우리 앱도 쓰므로 끝나면, 실패하거나 끊겨도, 원래대로 돌려놓는다. 적는 글은 작업 사본이 함께 쓰는 .git 에 둔다.
  const folder = swiftFolder(), text = readFileSync(pins, 'utf8'), git = run('git', ['-C', root, 'rev-parse', '--path-format=absolute', '--git-common-dir']).trim();
  const giveBack = borrow(folder, text, join(git, 'lq-swift-package.json'));
  process.once('exit', giveBack);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => process.exit(130));
  try {
    step('러스트 ' + triple, join(home, 'bin/cargo'), ['rustc', '--manifest-path', 'src-tauri/Cargo.toml', '--lib', '--release', '--locked', '-j', '4', '--target', triple, '--crate-type', 'staticlib',
      '--features', ['tauri/custom-protocol', ...validation ? ['validation'] : []].join(',')], {
      cwd: shared,
      env: { ...process.env, PATH: join(home, 'bin') + ':' + process.env.PATH, CARGO_TARGET_DIR: target, IPHONEOS_DEPLOYMENT_TARGET: '17.0',
        // 함수 이름은 Xcode 가 앱으로 이은 뒤에 지운다.
        CARGO_PROFILE_RELEASE_STRIP: 'false', TAURI_CONFIG: JSON.stringify({ identifier: edition.id, version }) },
    });
    const used = pinned(readFileSync(join(folder, placed), 'utf8'));
    if (used !== pinned(text)) throw new Error('못 박은 것과 다른 Swift 꾸러미가 쓰였습니다: ' + used);
  } finally { giveBack(); }
  mkdirSync(place, { recursive: true });
  copyFileSync(join(target, triple, 'release/libargos_lib.a'), join(place, 'libapp.a'), constants.COPYFILE_FICLONE);
}
