// 정본: [프레임 최적화의 차례](../../design/RENDERING-STRATEGY-CANON.md#프레임-최적화의-차례)
// 커밋 훅이 부른다. `node rule.mjs <커밋 글 파일>` 은 커밋할 것을, `node rule.mjs --range <앞> <뒤>` 는 올릴 커밋들을 본다.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { common, drawing, orders, owners, parts } from './parts.mjs';

/** 이 때보다 앞에 만든 커밋은 보지 않는다. */
export const since = Date.parse('2026-12-28T00:00:00+09:00');
const speed = /최적화|프레임|한 장 시간|드로우콜|draw ?call|\bgpu\b|\bfps\b|\bperf\b|optimi[sz]|빨라|빠르게|가볍게|그리는 양|셰이더 값/i;
/** 고침의 목적이 속도라고 밝히는 말. */
const aimed = /최적화|한 장 시간|드로우콜|draw ?call|\bgpu\b|\bfps\b|\bperf\b|optimi[sz]|그리는 양|셰이더 값/i;
const line = /^프레임 규칙:\s*(.+)$/m;

/** 막을 까닭. 없으면 빈 글이다. `now` 는 표에서 뽑은 지금 고칠 항목이고, `given` 은 사용자의 지시 목록이다(시험만 바꿔 준다). */
export function judge({ message, files, now, given = orders }) {
  const drawn = files.filter(drawing), said = message.match(line)?.[1].trim(), text = message.replace(line, '');
  if (!drawn.length || !said && !speed.test(text) && !drawn.some(file => owners(file).length || common.test(file))) return '';
  if (!said) return '커밋 글에 "프레임 규칙:" 줄이 없습니다. 그리는 코드를 고쳤거나 속도를 말한 커밋입니다.';
  if (/^되돌림 [0-9a-f]{7,40}$/.test(said)) return '';
  const plain = said.match(/^속도 변경 아님\((.{6,})\)$/);
  if (plain) return aimed.test(text) ? '글에는 속도를 말하면서 "속도 변경 아님"이라고 적었습니다.' : '';
  const [, order, asked] = said.match(/^지시 ([a-z-]+), 항목 ([a-z-]+)$/) ?? [], id = asked ?? said.match(/^항목 ([a-z-]+)$/)?.[1];
  if (!id) return '"프레임 규칙:" 뒤에는 "항목 <이름>", "지시 <이름>, 항목 <이름>", "되돌림 <커밋>", "속도 변경 아님(까닭)" 가운데 하나를 적습니다.';
  if (!parts.some(part => part.id === id)) return `"${id}" 라는 항목은 없습니다. 항목: ${parts.map(part => part.id).join(', ')}`;
  if (!now) return '기여도 표가 없습니다. 표를 만들기 전에는 최적화 코드를 쓰지 않습니다.';
  if (order && !given[order]?.open) return `"${order}" 라는 열린 지시가 없습니다.`;
  if (order && !given[order].items.includes(id)) return `"${id}" 는 "${order}" 지시에 든 항목이 아닙니다.`;
  const only = order && given[order].files, outside = only ? drawn.filter(file => !only.includes(file)) : [];
  if (outside.length) return `"${order}" 지시가 허용한 파일은 ${only.join(', ')} 뿐입니다. 밖의 파일: ${outside.join(', ')}`;
  if (!order && now.id !== id) return `지금 고칠 항목은 표의 1위 "${now.name}"(${now.id}, ${now.ms}ms)입니다. "${id}" 는 차례가 아닙니다.`;
  const other = drawn.filter(file => owners(file).length && !owners(file).includes(id));
  return other.length ? `한 번에 한 항목만 고칩니다. "${id}" 밖의 파일: ${other.join(', ')}` : '';
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const rows = text => text.split('\0').filter(Boolean);
export const home = () => join(git('rev-parse', '--path-format=absolute', '--git-common-dir').trim(), 'team/frame-parts');
function current() {
  const file = join(home(), 'now.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : undefined;
}
const how = `
차례: ① 고정 장면에서 항목을 끄고 켜며 재고 회귀로 항목마다의 ms를 구한다 ② node verification/frame-parts/next.mjs <표.json> 이 1위를 정한다 ③ 그 항목 하나만 고친다 ④ 다시 재서 빨라지고 모습이 같으면 남긴다.
적는 법: "프레임 규칙: 항목 shadow" / "프레임 규칙: 되돌림 1a2b3c4d" / "프레임 규칙: 속도 변경 아님(물의 색을 고침)"`;

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [first, from, to] = process.argv.slice(2), faults = [];
  if (first === '--range') {
    // 훅을 건너뛴 커밋도 올릴 때 잡는다. 합친 커밋은 앞의 커밋에서 이미 보았다.
    for (const id of git('rev-list', '--no-merges', to, ...from ? ['^' + from] : [], '--not', '--remotes=origin').split('\n').filter(Boolean)) {
      if (Number(git('show', '-s', '--format=%ct', id)) * 1000 < since) continue;
      const fault = judge({ message: git('show', '-s', '--format=%B', id), files: rows(git('show', '--format=', '--name-only', '-z', id)), now: current() });
      if (fault) faults.push(id.slice(0, 9) + ' ' + fault);
    }
  } else if (!existsSync(join(git('rev-parse', '--path-format=absolute', '--git-dir').trim(), 'MERGE_HEAD'))) {
    const message = readFileSync(first, 'utf8').split('\n').filter(text => !text.startsWith('#')).join('\n');
    const fault = judge({ message, files: rows(git('diff', '--cached', '--name-only', '-z')), now: current() });
    if (fault) faults.push(fault);
  }
  if (faults.length) { console.error('[프레임 최적화의 차례] ' + faults.join('\n') + how); process.exitCode = 1; }
}
