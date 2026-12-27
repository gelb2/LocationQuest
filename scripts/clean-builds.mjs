// 정본: [빌드 정리](../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 이 저장소와 모든 작업 사본에서 앞선 정식·치트 빌드를 지우고 종류마다 최신 하나를 남긴다. 찾는 자리는 clean-builds/places.mjs 의 표가 전부다.
// node scripts/clean-builds.mjs                   지울 것과 남길 것, 비는 양을 보여 준다. 아무것도 쓰거나 지우지 않는다.
// node scripts/clean-builds.mjs --apply           지운다. [--why=부른 까닭] [--after=새 빌드] 새 빌드보다 뒤에 이미 정리했으면 그대로 끝낸다.
// node scripts/clean-builds.mjs --left            지울 것을 한 줄씩 적는다. 하나라도 있으면 끝 코드 3이다.
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventory, watcher } from './clean-builds/busy.mjs';
import { choose, keepIt, removeIt, skipIt } from './clean-builds/choose.mjs';
import { find, look } from './clean-builds/find.mjs';
import { git } from './clean-builds/git.mjs';
import { keepList, keptBy, production } from './clean-builds/keep.mjs';
import { fresh, remove, tracked } from './clean-builds/remove.mjs';
import { shown, sizes } from './clean-builds/sizes.mjs';

/** 저장소 본체, 모든 작업 사본, 기록과 보존 목록을 두는 자리. */
export function repository(from) {
  const ask = (...args) => { const { status, stdout, stderr } = git(from, ...args); if (status !== 0) throw new Error('깃에 묻지 못함: ' + stderr.trim()); return stdout.trim(); };
  const common = ask('rev-parse', '--path-format=absolute', '--git-common-dir');
  const trees = ask('worktree', 'list', '--porcelain', '-z').split('\0').filter(line => line.startsWith('worktree ')).map(line => line.slice(9)).filter(look).map(path => realpathSync(path));
  return { root: realpathSync(dirname(common)), trees, folder: join(process.env.LQ_TEAM_STATE || join(common, 'team'), 'clean-builds'), home: homedir() };
}
/** 찾아서 정한다. `processes` 는 시험에서 프로그램 목록을 대신 넣을 때 쓴다. */
export function plan({ root, trees, folder, home }, { now = Date.now(), processes = inventory } = {}) {
  const { builds, notes } = find({ trees, home }), released = production(root), list = keepList(join(folder, 'keep.json'), { now: new Date(now), released: released.tag });
  const eyes = watcher(processes(), trees);
  const verdicts = choose(builds, { kept: build => keptBy(list, build), production: released.of, building: eyes.building, busy: build => fresh(build, now) ?? eyes.using(build) ?? tracked(build) });
  for (const { path, over, until } of list) if (over) notes.push({ path, why: `보존 목록의 때(${until})가 지남. 목록에서 뺄 것` }); else if (!look(path)) notes.push({ path, why: '보존 목록에 있으나 없음' });
  return { verdicts, notes, released: released.tag };
}

const clock = at => at ? new Date(at).toLocaleString('sv-SE').slice(5, 16) : '없음';
/** 터미널과 기록에 붙이는 표. */
export function sheet({ verdicts, notes, released }, root, size = new Map(), only = [removeIt, skipIt, keepIt]) {
  const short = path => { const at = relative(join(root, '.claude/worktrees'), path); return at.startsWith('..') ? relative(root, path).startsWith('..') ? path.replace(homedir(), '~') : relative(root, path) : at; };
  const rows = only.flatMap(verdict => verdicts.filter(each => each.verdict === verdict)).map(({ build, verdict, why }) => [verdict, build.kind, short(build.path), clock(build.at),
    build.commit ? build.commit.slice(0, 9) + (build.changed ? ' 고침' : '') : '모름', size.has(build.path) ? shown(size.get(build.path).frees) : '', why + (build.extra?.length ? `. 빌드가 아닌 파일은 남김: ${build.extra.join(', ')}` : '')]);
  const lines = rows.length ? ['| 판정 | 종류 | 자리 | 만든 때 | 커밋 | 비는 양 | 까닭 |', '| --- | --- | --- | --- | --- | ---: | --- |', ...rows.map(row => '| ' + row.join(' | ') + ' |')] : [];
  return [...lines, ...notes.length ? ['', ...notes.map(({ path, why }) => `- ${short(path)}: ${why}`)] : [], ...released === undefined ? [] : ['', '운영에 나가 있는 판: ' + released]].join('\n');
}
const measured = paths => { try { return sizes(paths); } catch (error) { console.error(error.message); return new Map(); } };

export function main(args) {
  const known = /^--(?:apply|left|why=.*|after=.+)$/s, odd = args.find(arg => !known.test(arg)), value = name => args.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  if (odd) { console.error('모르는 인수: ' + odd + '\n쓸 수 있는 것: --apply [--why=…] [--after=…] | --left'); return 2; }
  const place = repository(fileURLToPath(new URL('..', import.meta.url)));
  // 새 빌드가 만들어진 시각. 웹 빌드는 index.html, 앱은 실행 파일의 폴더와 앱에 넣은 웹의 목록으로 본다.
  const after = value('after') && Math.max(...['', 'game-map/index.html', 'Contents/MacOS', 'Contents/Resources/web/source.json'].map(part => look(resolve(value('after'), part))?.mtimeMs ?? 0));
  if (after) {
    let checked = 0;
    try { checked = Date.parse(JSON.parse(readFileSync(join(place.folder, 'last.json'), 'utf8')).checked); } catch { /* 아직 정리한 적이 없다 */ }
    if (checked > after) { console.log('빌드 정리: 이 빌드를 만든 뒤에 이미 했다.'); return 0; }
  }
  const planned = plan(place), doomed = planned.verdicts.filter(({ verdict }) => verdict === removeIt).map(({ build }) => build.path);
  if (args.includes('--left')) {
    for (const path of doomed) console.log(`${relative(place.root, path).startsWith('..') ? path : relative(place.root, path)}: 앞선 빌드. node scripts/clean-builds.mjs --apply`);
    return doomed.length ? 3 : 0;
  }
  const size = measured(doomed), sum = size.size < doomed.length ? '모름' : shown([...size.values()].reduce((all, { frees }) => all + frees, 0));
  if (!args.includes('--apply')) {
    console.log(sheet(planned, place.root, size) + `\n지울 것 ${doomed.length}개, 지우면 비는 양 ${sum}. 지우려면 --apply`);
    return 0;
  }
  const done = remove({ ...planned, sizes: size, ...place, why: value('why') || '직접 실행', watch: () => watcher(inventory(), place.trees) });
  const table = sheet({ verdicts: done.verdicts, notes: planned.notes }, place.root, size, [skipIt]);
  console.log(`빌드 정리: ${done.removed.length}개를 지워 ${shown(done.expected)}가 비었다(빈 공간 ${shown(done.freeBefore)} → ${shown(done.freeAfter)}). 남긴 것 ${done.kept.length}개, 건너뛴 것 ${done.skipped.length}개.`);
  for (const { path } of done.removed) console.log('지움: ' + relative(place.root, path));
  if (table) console.log(table);
  console.log('기록: ' + join(place.folder, 'last.json'));
  if (done.keptFilesChanged.length) { console.error('남긴 빌드의 파일이 달라졌다: ' + done.keptFilesChanged.join(', ')); return 1; }
  return done.skipped.some(({ why }) => why.startsWith('지우지 못함')) ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (error) { console.error('빌드 정리 실패: ' + error.message); process.exitCode = 1; }
}
