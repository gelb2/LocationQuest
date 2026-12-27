// ruin-gun-top.mjs의 결과 여러 개를 한 표로. node ruin-gun-top-table.mjs <기준 이름> <결과.json>…
import { readFileSync } from 'node:fs';
import { average, middle } from './page.mjs';

const [base, ...files] = process.argv.slice(2), runs = files.map(f => JSON.parse(readFileSync(f)));
const sides = [...new Set(runs.map(r => r.side))], f2 = v => v === undefined ? '-' : v.toFixed(2);
const scenes = [];
for (const town of ['멀쩡', '부숨']) for (const gun of ['고요', '주포']) for (const view of ['기본', '탑뷰']) scenes.push({ town, gun, view, name: [town === '부숨' ? '40채 부숨' : '멀쩡한 거리', gun === '주포' ? '주포와 연기' : '고요', view].join(' · ') });
/** 한 번 연 브라우저의 한 장면 값: 방향들의 평균. 주포는 5초 전체의 평균이라 연기가 가장 짙은 순간이 섞인다. */
const one = (run, scene, column, how) => average(run.rows.filter(r => r.town === scene.town && r.gun === scene.gun && r.view === scene.view).map(r => how(r.frames.map(f => f[column]))));
const kinds = { 'GPU 평균': [1, average], 'GPU 느린 5%': [1, v => middle(v, .95)], '계산 평균': [2, average], '계산 느린 1%': [2, v => middle(v, .99)], 드로우콜: [3, average], '만 삼각형': [4, v => average(v) / 1e4] };
const seen = side => runs.filter(r => r.side === side);
console.log(`브라우저를 새로 연 횟수: ${sides.map(s => `${s} ${seen(s).length}번`).join(', ')}. 화면 ${runs[0].size.join('×')}, ${runs[0].place}. 페이지 오류 ${runs.reduce((n, r) => n + r.errors.length, 0)}.`);
for (const [kind, [column, how]] of Object.entries(kinds)) {
  console.log(`\n**${kind}**\n\n| 장면 | ${sides.join(' | ')} | ${sides.filter(s => s !== base).map(s => `${s} - ${base}`).join(' | ')} |\n| --- |${' --- |'.repeat(sides.length * 2 - 1)}`);
  for (const scene of scenes) {
    const values = Object.fromEntries(sides.map(s => [s, seen(s).map(r => one(r, scene, column, how))]));
    const gap = s => { const d = average(values[s]) - average(values[base]); return (d >= 0 ? '+' : '') + d.toFixed(2); };
    console.log(`| ${scene.name} | ${sides.map(s => `${f2(average(values[s]))}${values[s].length > 1 ? ` (${values[s].map(f2).join(', ')})` : ''}`).join(' | ')} | ${sides.filter(s => s !== base).map(gap).join(' | ')} |`);
  }
}
