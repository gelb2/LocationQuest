// 기기에서 번갈아 잰 결과(pair.mjs가 남긴 runs)를 장면마다 운영판·새판과 다시 잰 폭으로 줄인다.
// node device-table.mjs <runs 폴더> <기기> <이름> <운영판> <새판> [쓸 파일.json]     파일 이름: <기기>-<이름>-<차례>-<판>.json
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const [folder, device, label, old, fresh, out] = process.argv.slice(2), found = readdirSync(folder).map(f => new RegExp(`^${device}-${label}-(\\d+)-(${old}|${fresh})\\.json$`).exec(f)).filter(Boolean).sort((a, b) => a[1] - b[1]);
const every = found.map(([file, turn, build]) => ({ turn: +turn, build, told: JSON.parse(readFileSync(join(folder, file))), app: JSON.parse(readFileSync(join(folder, file.replace(/\.json$/, '-app.json')))) }));
// 전투가 열리지 않았거나 FPS 표시가 꺼진 판은 표에 넣지 않고 까닭만 적는다.
const runs = every.filter(r => !r.told.problem);
console.log('FPS 표시: ' + every.map(r => `${r.turn} ${r.build} ${r.told['FPS 표시'] ?? '기록 없음'}`).join(' · '));
for (const r of every.filter(r => r.told.problem)) console.log(`${r.turn} ${r.build} 재지 못함: ${r.told.problem}`);
const mean = v => v.reduce((a, b) => a + b, 0) / v.length, wide = v => Math.max(...v) - Math.min(...v), f = v => v.toFixed(1), rows = [];
for (const scene of [...new Set(runs.flatMap(r => r.told.phases.map(p => p.name)))]) {
  const of = build => runs.filter(r => r.build === build).flatMap(r => r.told.phases.filter(p => p.name === scene)), a = of(old), b = of(fresh); if (!a.length || !b.length) continue;
  const row = { scene }; for (const key of ['fps', 'work', 'draw', 'max', 'over', 'calls']) { const x = a.map(p => p[key]), y = b.map(p => p[key]); row[key] = { old: x, fresh: y, gap: mean(y) - mean(x), wide: Math.max(wide(x), wide(y)) }; }
  rows.push(row);
}
console.log(`${device}: ${runs.map(r => r.build).join(' ')}, 그림 ${runs[0]?.told.canvas}, 여는 데 ${runs.map(r => r.build + ' ' + r.told.loaded + '초').join(', ')}`);
console.log('| 장면 | 초당 운영/새판 (다시 잰 폭) | 계산 ms | 가장 긴 장 ms | 16.7ms 넘은 장 % | 드로우콜 |\n|---|---|---|---|---|---|');
const cell = (v, digits = f) => `${v.old.map(digits).join('·')} / ${v.fresh.map(digits).join('·')} (폭 ${f(v.wide)})`;
for (const r of rows) console.log(`| ${r.scene} | ${cell(r.fps)} | ${cell(r.work)} | ${r.max.old.map(f).join('·')} / ${r.max.fresh.map(f).join('·')} | ${r.over.old.map(f).join('·')} / ${r.over.fresh.map(f).join('·')} | ${f(mean(r.calls.old))} / ${f(mean(r.calls.fresh))} |`);
console.log('기기의 열', runs.map(r => r.build + ' ' + r.app.device.filter((d, i, all) => !i || d.heat !== all[i - 1].heat).map(d => `${d.heat}(${Math.round(d.at)}초)`).join('→')).join(', '));
const bad = runs.flatMap(r => [...(r.app.missing ?? []).map(m => r.build + ' 없는 파일 ' + m), ...(r.app.lines ?? []).filter(l => /^[\d.]+ (error|죽음|열기 실패) /.test(l)).map(l => r.build + ' ' + l.slice(0, 200)), ...(r.told.lost ? [r.build + ' 문맥을 잃음'] : [])]); console.log('오류와 없는 파일', bad.length, bad.slice(0, 5));
if (out) writeFileSync(out, JSON.stringify({ device, order: runs.map(r => r.build), rows, bad }, null, 1));
