#!/usr/bin/env node
// node game-map/tools/factory/baseline/cli.mjs build [--no-pictures]
// node game-map/tools/factory/baseline/cli.mjs compare --zone <구역> [--tiles a,b] [--out <폴더>] [--browser] [--pictures]
// node game-map/tools/factory/baseline/cli.mjs selftest
import { buildBaseline, fillBaseline, rebuildKinds, reshootKinds, renumber } from './build.mjs';
import { compareZone, selftest } from './compare.mjs';
import { parseArgs } from 'node:util';

const { values, positionals: [command] } = parseArgs({ allowPositionals: true, options: { zone: { type: 'string' }, tiles: { type: 'string' }, out: { type: 'string' }, run: { type: 'string' }, browser: { type: 'boolean' }, pictures: { type: 'boolean' }, 'no-pictures': { type: 'boolean' }, drop: { type: 'string' }, crossings: { type: 'string' }, area: { type: 'string' }, settings: { type: 'boolean' }, public: { type: 'string' } } });
if (command === 'build') {
  const b = await buildBaseline({ pictures: !values['no-pictures'] });
  console.log('기준판', b.tiles.join(','), '그림', b.pictures.length, '해시', b.hash);
} else if (command === 'kinds') {
  const b = await rebuildKinds(values.tiles?.split(','));
  console.log('종류 그림', b.pictures.filter(p => p.kind).length, '빈 그림', b.pictures.filter(p => p.failed).length);
} else if (command === 'kinds-near') {
  await reshootKinds(['near']);
} else if (command === 'numbers') {
  const b = renumber();
  console.log('숫자를 다시 셈', Object.keys(b.parts).length, '묶음');
} else if (command === 'fill') {
  const b = await fillBaseline();
  console.log('빈 그림', b.pictures.filter(p => p.failed).length);
} else if (command === 'compare') {
  const result = await compareZone(values.zone, { tiles: values.tiles?.split(','), out: values.out, browser: values.browser || values.pictures, pictures: values.pictures, drop: values.drop?.split(',') ?? [], crossings: values.crossings ? Number(values.crossings) : undefined, area: values.area, settings: values.settings, publicDir: values.public });
  process.exit(Object.values(result.checks).some(check => check.ok === false) ? 1 : 0);
} else if (command === 'report') {
  const { gwangjuSheet, seoulSheet } = await import('./report.mjs'), { F } = await import('./compare.mjs');
  const out = values.out ?? F + 'baseline/report/';
  console.log(values.zone ? await seoulSheet(values.zone, out + values.zone + '-day.jpg') : await gwangjuSheet(out + 'gwangju-day.jpg'));
} else if (command === 'table') {
  const { F } = await import('./compare.mjs'), { readFileSync, readdirSync } = await import('node:fs');
  const dir = (values.out ?? F + 'baseline/'), rows = readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(dir + f, 'utf8')));
  const cell = c => c.ok === true ? '합격' : c.ok === false ? `미달 ${c.items.length}` : '대기';
  console.log('| 구역 | B1 층별 자료량 | B2 건물 항목 | B3 지점·그림 | B4 부품 | B5 명소 | B6 같은 구도 | 문턱 |\n| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.zone} | ${['B1', 'B2', 'B3', 'B4', 'B5', 'B6'].map(k => cell(r.checks[k])).join(' | ')} | ${r.checks.thresholds.ok ? '유지' : '느슨해짐'} |`);
} else if (command === 'thresholds') {
  const { checkAgainst } = await import('./thresholds.mjs');
  const r = checkAgainst(values.run ?? 'HEAD');
  console.log(r.found ? `${r.rev}보다 느슨해진 값 ${r.looser.length}개` : `${r.rev}에 문턱 파일 없음`, ...r.looser.map(l => `${l.key} ${JSON.stringify(l.before)} → ${JSON.stringify(l.after)} (${l.why})`));
  process.exit(r.looser.length ? 1 : 0);
} else if (command === 'selftest') {
  process.exit(await selftest() ? 0 : 1);
} else { console.log('build | compare --zone <구역> | thresholds [--run <커밋>] | selftest'); process.exit(2); }
