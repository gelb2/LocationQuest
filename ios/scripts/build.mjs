// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더) · [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 웹 파일과 러스트 라이브러리를 앱으로 묶는다. SB 치트의 웹 파일은 pack.mjs가 준비한다.
// node ios/scripts/build.mjs [--for=device | mac | archive | simulator | unsigned] [--register] [--app [--built]]
// node ios/scripts/build.mjs --product=atlas|breach --channel=dev|prod --for=<대상> [--built] [--register]
// --app은 기존 통합 앱을 만든다. --built는 만들어 둔 웹 빌드를 쓴다. --register는 device와 mac에만 쓴다.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { differences } from '../../tauri/scripts/files.mjs';
import { stage, stageMode, step, version as versionNow } from '../../tauri/scripts/stage.mjs';
import { app, direct, local, options, root, run, trial, web } from './local.mjs';
import { edition as standaloneEdition } from './editions.mjs';
import { generateWorkspace, withWorkspaceLock } from './workspace.mjs';
import { executableIssues, readInfo, stagedManifestPath, strange, verifyVariant } from './verify-variant.mjs';
import { library } from './rust.mjs';
import { archived, built, bundle, derived, kinds } from './xcode.mjs';

export { built, strange };

function inspect(path, kind, edition, version, staged) {
  const wrong = strange(readInfo(path), edition, version), delivered = join(path, 'assets/web');
  wrong.push(...executableIssues(join(path, edition.target), { validation: edition === trial }));
  if (staged) wrong.push(...differences(staged.files, staged.texts, delivered).wrong.slice(0, 20));
  else if (!existsSync(join(delivered, 'builds.json'))) wrong.push('웹 파일이 없습니다.');
  if (wrong.length) throw new Error('앱이 정한 것과 다릅니다.\n' + wrong.join('\n'));
  if (staged) step('앱 안 치트 검사', process.execPath, ['verification/cheat/cheat-free.mjs', delivered]);
  if (kinds[kind].signed) step('서명 확인', 'codesign', ['--verify', '--deep', '--strict', path]);
}

async function build(kind, edition, { ready, register }) {
  const { signed, simulator } = kinds[kind], { work, target, id, name } = edition, source = versionNow(), { version } = source;
  const staged = edition === app ? stage({ web: web(app), source, built: ready }) : undefined;
  if (!staged && !existsSync(join(web(trial), 'builds.json'))) throw new Error('묶음이 없습니다. 먼저 pack.mjs 를 실행하세요.');
  library(edition, { simulator, validation: edition === trial, version });

  writeFileSync(join(work, 'local.xcconfig'), signed ? `DEVELOPMENT_TEAM = ${local().team}\n` : '');
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'ios/native/project.yml'), '--project', work, '--project-root', work], { env: { ...process.env, LQ_IOS: join(root, 'ios'), LQ_TARGET: target, LQ_APP_ID: id, LQ_APP_NAME: name, LQ_VERSION: version } });
  // Xcode 는 라이브러리나 웹 파일만 바뀐 것을 알아채지 못한다. 앞서 구운 것을 지워 처음부터 묶게 한다. Xcode는 main.mm과 공용 Swift 패키지를 굽는다.
  for (const old of [derived(kind, edition), ...kind === 'archive' ? [archived(edition)] : []]) rmSync(old, { recursive: true, force: true });
  if (!await bundle(kind, edition, register)) { process.exitCode = 1; return; }
  // 묶음을 만들며 쓴 자리에는 앱이 한 벌 더 남는다.
  if (kind === 'archive') rmSync(derived(kind, edition), { recursive: true, force: true });
  const path = built(kind, edition);
  inspect(path, kind, edition, version, staged);
  console.log(`${kind === 'archive' ? archived(edition) : path}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}`);
}

async function buildStandalone(kind, edition, { ready, register }) {
  const { signed, simulator } = kinds[kind], source = versionNow(), { version } = source;
  const team = signingTeam(kind);
  const { hashes } = stageMode({ web: edition.staged, source, mode: edition.mode, appTitle: edition.name, built: ready });
  writeFileSync(stagedManifestPath(edition), JSON.stringify({ files: hashes }) + '\n');
  library(edition, { simulator, validation: edition.validation, version });
  generateWorkspace({ version, team, signingEdition: signed ? edition : undefined });
  const output = derived(kind, edition);
  rmSync(output, { recursive: true, force: true });
  if (kind === 'archive') rmSync(archived(edition), { recursive: true, force: true });
  if (!await bundle(kind, edition, register, team)) { process.exitCode = 1; return; }
  const path = built(kind, edition);
  verifyVariant(path, edition, kind);
  if (kind === 'archive') rmSync(output, { recursive: true, force: true });
  console.log(`${kind === 'archive' ? archived(edition) : path}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}`);
}

export function signingTeam(kind, settings = local) {
  if (!kinds[kind].signed) return undefined;
  const { team } = settings();
  if (!team) throw new Error('서명에 쓸 팀을 .local-data/ios/local.json에 지정하세요.');
  return team;
}

export function buildOptions(args) {
  const { all, plain } = options(args);
  const { app: legacy, built: ready, register, product, channel } = all;
  const standalone = product !== undefined || channel !== undefined;
  const kind = all.for ?? (standalone ? undefined : 'device');
  if (plain.length || Object.keys(all).some(name => !['for', 'register', 'app', 'built', 'product', 'channel'].includes(name))) throw new Error('알 수 없는 빌드 옵션입니다.');
  if (!Object.hasOwn(kinds, kind)) throw new Error(standalone ? '독립 앱은 --for=simulator|unsigned|device|mac|archive를 지정하세요.' : '지원하지 않는 --for 값입니다.');
  if (register && !kinds[kind].signed) throw new Error('--register는 device와 mac에서만 씁니다.');
  if (standalone && legacy) throw new Error('--app은 --product 또는 --channel과 함께 쓸 수 없습니다.');
  if (!standalone && !legacy && (ready || kind === 'archive')) throw new Error('--built와 archive는 제품이나 --app을 지정하세요.');
  const edition = standalone ? standaloneEdition(product, channel) : legacy ? app : trial;
  return { kind, edition, ready: Boolean(ready), register: Boolean(register) };
}

if (direct(import.meta)) {
  let selection;
  try {
    selection = buildOptions(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const { kind, edition } = selection;
  if (edition.product) await withWorkspaceLock(() => buildStandalone(kind, edition, selection));
  else await build(kind, edition, selection);
}
