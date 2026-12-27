// 두 판을 a b b a 한 묶음씩 번갈아 재고 장면마다 판정한다. 묶음 안에서 같은 판을 다시 잰 폭이 1ms를 넘은 장면은 그 묶음을 버리고 다시 잰다(감독 지시 2026-12-27).
// node pairs.mjs <기록 폴더> <운영판 이름=주소> <새 판 이름=주소> <battle|places|night|gwangju|…> [phone|pad|desk]
// 줄 도구(gpu.sh)의 자리는 GPU_LINE으로 받는다. 이미 잰 세션의 파일이 있으면 다시 재지 않는다(REDO=1이면 다시).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const least = 2, most = 4, width = 1, half = v => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : undefined; }, spread = v => Math.max(...v) - Math.min(...v);
/** 묶음마다 네 세션. 장면·값마다 폭이 `width` 이하인 묶음만 쓴다. */
export function weigh(groups, base, side, limit = .5) {
  const scenes = [...new Set(groups.flat().flatMap(r => r.rows.map(x => x.scene)))];
  return scenes.flatMap(scene => ['gpu', 'cpu'].map(key => {
    const good = [], dropped = [];
    for (const [i, group] of groups.entries()) {
      const of = who => group.filter(r => r.side === who).flatMap(r => r.rows.filter(x => x.scene === scene).map(x => x[key])).filter(Number.isFinite), a = of(base), b = of(side);
      if (a.length < 2 || b.length < 2) dropped.push([i + 1, '값이 모자람']); else if (spread(a) > width || spread(b) > width) dropped.push([i + 1, +Math.max(spread(a), spread(b)).toFixed(2)]); else good.push({ a, b });
    }
    const a = good.flatMap(g => g.a), b = good.flatMap(g => g.b), row = { scene, key, runs: b, productionRuns: a, groups: good.length, dropped };
    if (good.length < least) return { ...row, verdict: '안 잼' };
    const gap = half(b) - half(a), wide = Math.max(spread(a), spread(b));
    return { ...row, production: half(a), value: half(b), gap, width: wide, verdict: gap > limit ? '느려짐' : Math.abs(gap) <= wide ? '가릴 수 없음' : gap < 0 ? '빨라짐' : '한계 안' };
  }));
}
export function table(rows, base, side) {
  const f = v => v === undefined ? '-' : v.toFixed(2);
  return [`| 장면 | 값 | ${base} | ${side} | 차이 | 다시 잰 폭 | 판정 |`, '|---|---|---|---|---|---|---|', ...rows.map(r => `| ${r.scene} | ${r.key === 'gpu' ? 'GPU' : '계산'} | ${f(r.production)} | ${f(r.value)} | ${r.gap > 0 ? '+' : ''}${f(r.gap)} | ${f(r.width)} | ${r.verdict}${r.dropped.length ? ` (버린 묶음 ${r.dropped.length})` : ''} |`)].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, old, now, pack, size = 'phone'] = process.argv.slice(2), [base] = old.split('='), [side] = now.split('='), groups = [], here = import.meta.dirname;
  mkdirSync(folder, { recursive: true });
  if (base === side) throw new Error('두 판의 이름이 같다. 같은 판을 견줄 때도 이름은 다르게 준다');
  for (let g = 1; g <= most; g++) {
    const group = [];
    for (const [i, who] of [old, now, now, old].entries()) {
      const file = join(folder, `${pack}-${size}-${g}${'abcd'[i]}-${who.split('=')[0]}.json`);
      if (process.env.REDO || !existsSync(file)) for (let tries = 0; tries < 2; tries++) {
        const { status } = spawnSync('zsh', [process.env.GPU_LINE, `${pack}-${size}-${g}${'abcd'[i]}`, '300', 'node', join(here, 'frames.mjs'), file, who, pack], { stdio: 'inherit', env: { ...process.env, SIZE: size, SHOTS: g === 1 && i < 2 ? '1' : '' } });
        if (existsSync(file) && status === 0) break;
      }
      if (existsSync(file)) group.push(JSON.parse(readFileSync(file, 'utf8')));
    }
    groups.push(group);
    if (g >= least && !weigh(groups, base, side).some(r => r.verdict === '안 잼')) break;
  }
  const rows = weigh(groups, base, side), errors = groups.flat().filter(r => r.errors.length || r.failed).map(r => [r.side, r.failed ?? r.errors[0]]);
  writeFileSync(join(folder, `${pack}-${size}.json`), JSON.stringify({ pack, size, base, side, errors, rows }, null, 1));
  console.log(table(rows, base, side)); if (errors.length) console.log('오류', JSON.stringify(errors.slice(0, 4)));
  process.exit(errors.length || rows.some(r => r.verdict === '느려짐' || r.verdict === '안 잼') ? 1 : 0);
}
