import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { Script } from 'node:vm';
import { pageScript } from '../../tauri/scripts/mac-app.mjs';
import { gather } from '../scripts/pack.mjs';
import { items, judgeMemory, memoryLimits } from '../../verification/test-gate/budget.mjs';
import { macVerdict, picture as macPicture } from '../../verification/test-gate/mac.mjs';
import { floorChecks, judgeRow, median } from '../../verification/test-gate/rules.mjs';
import { bench, scales, spots } from '../../verification/test-gate/scale.mjs';
import { verdictOf } from '../../verification/test-gate/verdict.mjs';
import { entryScript } from '../../verification/cheat/home-entry.mjs';
import { entryOf } from '../scripts/local.mjs';
import { watchMemory } from '../scripts/memory.mjs';
import { busyWith, conclude, dry, lit, longReportBlock, lookSpec, macRun, othersOn, packedCode, plainCode, printOf, reasons, runMemoryTrace, runTraced, stillOn, tidy, traceBundlePath, traceOfKind, withMemory } from '../scripts/round.mjs';
import { chipOf, costsOf, countsOf, covered, lapValue, mixing, ourChip, perFrame, redrawMain, redrawTook, rendererOf, samplesOf, sectionsOf, shadesOf, spanOf, weighed, windowsOf } from '../scripts/scaled.mjs';
import { command } from '../scripts/trace.mjs';

const ids = { app: 1, web: 22, gpu: 33 }, lines = text => (async function* () { yield* text.split('\n'); })();
const sample = (at, thread, process, frame) => `<row><sample-time fmt="x">${at}</sample-time><thread fmt="${thread} 0x1 (${process})"/><process fmt="${process}"/><weight fmt="1.00 ms">1000000</weight><backtrace><frame name="${frame}"/></backtrace></row>`;
const chip = (at, length, process) => `<row><start-time fmt="x">${at}</start-time><duration fmt="x">${length}</duration><gpu-channel-name fmt="Vertex">Vertex</gpu-channel-name><duration fmt="x">9999999</duration><formatted-label fmt="x"><process fmt="다른 것 (5)"/></formatted-label><process fmt="${process}"/></row>`;
const web = 'com.apple.WebKit.WebContent (22)', gl = 'com.apple.WebKit.GPU (33)';

test('Time Profiler 에서 우리 웹 메인 스레드와 WebGL 스레드만 읽고, CPU 로 그린 시간을 가린다', async () => {
  const xml = ['<node><schema/>' + sample(1e6, 'Main Thread', web, 'draw'), sample(2e6, 'Main Thread', 'com.apple.WebKit.WebContent (99)', 'draw'), sample(3e6, 'RemoteGraphicsContextGL work queue', gl, 'drawElements'), sample(4e6, 'Main Thread', gl, 'x'), '</node>'].join('\n'), out = await samplesOf(lines(xml), ids);
  assert.deepEqual(out, { main: [[1, 1]], webgl: [[3, 1]], soft: 0, gpuProcess: 2 });
  assert.equal(rendererOf(out, { list: [] }), 'gpu');
  assert.equal(rendererOf(out, undefined), 'unknown');
  const soft = await samplesOf(lines(sample(1e6, 'RemoteGraphicsContextGL work queue', gl, 'GLRendererFloat::fill')), ids);
  assert.equal(rendererOf(soft, { list: [] }), 'software');
});
test('시뮬레이터의 칩 시간은 맥의 SimMetalHost 나 MTLSimDriverHost 에서 읽고, 다른 시뮬레이터의 일이 섞이면 읽지 않는다', async () => {
  const host = 'MTLSimDriverHost (70)', read = rows => chipOf(lines(rows.join('\n')));
  const only = ourChip(await read([chip(1e6, 2e6, host), chip(2e6, 2e6, host), chip(9e6, 1e6, 'WindowServer (3)')]), ids);
  assert.equal(only.by, host); assert.equal(covered(only.list, 0, 10), 3, '겹친 구간은 한 번만 센다');
  assert.equal(ourChip(await read([chip(1e6, 2e6, host), chip(1e6, 2e6, 'MTLSimDriverHost (71)')]), ids), undefined);
  assert.equal(ourChip(await read([chip(1e6, 2e6, host), chip(1e6, 1e6, gl)]), ids).by, gl, '앱의 이름으로 적혔으면 그것을 읽는다');
  const mixed = await read([chip(1e6, 2e6, 'SimMetalHost (72)'), chip(1e6, 4e6, 'SimRenderServer (73)'), chip(6e6, 1e6, 'WindowServer (3)')]);
  assert.equal(ourChip(mixed, ids).by, 'SimMetalHost (72)'); assert.equal(mixing(mixed)(0, 10), 5);
  assert.equal(ourChip(await read([chip(1e6, 2e6, 'WindowServer (3)')]), ids), undefined);

  // iOS 27.3+ 는 한 시뮬레이터의 SimMetalHost 작업이 defau / rende 등 여러 큐로 나뉘어도 같은 기기면 하나로 합친다
  const splitPhone = await read([chip(1e6, 10e6, 'SimMetalHost (iPhone Air: defau (98112))'), chip(9e6, 4e6, 'SimMetalHost (iPhone Air: rende (98114))')]);
  const phoneChip = ourChip(splitPhone, ids);
  assert.equal(phoneChip.by, 'SimMetalHost (iPhone Air)');
  assert.equal(covered(phoneChip.list, 0, 20), 12, '겹친 큐 구간을 합집합으로 센다');

  // 실제 xctrace metal-gpu-intervals 출력은 끝 괄호가 하나만 닫히기도 한다 (예: ... defau (43833) / render (43834))
  const truncatedPhone = await read([chip(1e6, 4674e6, 'SimMetalHost (iPhone Air: defau (43833)'), chip(4000e6, 786e6, 'SimMetalHost (iPhone Air: render (43834)')]);
  const truncatedPhoneChip = ourChip(truncatedPhone, ids);
  assert.equal(truncatedPhoneChip.by, 'SimMetalHost (iPhone Air)');
  assert.equal(covered(truncatedPhoneChip.list, 0, 5000), 4785, '닫는 괄호가 하나여도 같은 시뮬레이터 큐로 합친다');

  const splitPad = await read([chip(1e6, 10e6, 'SimMetalHost (iPad Air 13-inch (M4): defau (1234))'), chip(11e6, 3e6, 'SimMetalHost (iPad Air 13-inch (M4): rende (456))')]);
  const padChip = ourChip(splitPad, ids);
  assert.equal(padChip.by, 'SimMetalHost (iPad Air 13-inch (M4))');
  assert.equal(covered(padChip.list, 0, 20), 13);

  const truncatedPad = await read([chip(1e6, 10e6, 'SimMetalHost (iPad Air 13-inch (M4): defau (1234)'), chip(11e6, 3e6, 'SimMetalHost (iPad Air 13-inch (M4): render (1235)')]);
  const truncatedPadChip = ourChip(truncatedPad, ids);
  assert.equal(truncatedPadChip.by, 'SimMetalHost (iPad Air 13-inch (M4))');
  assert.equal(covered(truncatedPadChip.list, 0, 20), 13);

  // 서로 다른 두 시뮬레이터가 동시에 돌면 여전히 거절한다 (닫는 괄호 하나/둘 모두)
  const twoSims = await read([chip(1e6, 10e6, 'SimMetalHost (iPhone Air: defau (1))'), chip(1e6, 2e6, 'SimMetalHost (iPad Air 13-inch (M4): defau (2))')]);
  assert.equal(ourChip(twoSims, ids), undefined);
  const twoTruncatedSims = await read([chip(1e6, 4674e6, 'SimMetalHost (iPhone Air: defau (43833)'), chip(1e6, 786e6, 'SimMetalHost (iPad Air 13-inch (M4): defau (1234)')]);
  assert.equal(ourChip(twoTruncatedSims, ids), undefined);

  // 수십만 개의 구간을 합쳐도 호출 스택이 넘치지 않는다 (defau ~113k + render ~20k)
  const many = (count, offset) => Array.from({ length: count }, (_, i) => [offset + i * 2, offset + i * 2 + 1]);
  const hugeOwners = new Map([
    ['SimMetalHost (iPhone Air: defau (43833)', many(120_000, 0)],
    ['SimMetalHost (iPhone Air: render (43834)', many(25_000, 1)],
  ]);
  const hugeChip = ourChip(hugeOwners, ids);
  assert.equal(hugeChip.by, 'SimMetalHost (iPhone Air)');
  assert.equal(hugeChip.list.length, 145_000);
  assert.equal(covered(hugeChip.list, 0, 300_000), 145_000);
});
const legs = [['멀리', 2], ['가까이', 3]], span = (left, off = [], cpu = 5) => ({ kind: off.length > 1 ? 'all' : off.length ? 'one' : 'base', frames: 150, off, at: left / 1000, left, phases: { 멀리: { frames: 100, cpu, calls: 9, triangles: 8 }, 가까이: { frames: 50, cpu, calls: 7, triangles: 6 } } });
test('바퀴가 떠난 시각으로 기록을 구간에 나누고, 기록이 덮지 못한 바퀴는 뺀다', () => {
  assert.deepEqual(windowsOf({ left: 1000 }, legs), [{ name: '멀리', from: 1000, to: 3000 }, { name: '가까이', from: 3000, to: 4000 }]);
  const report = { scene: { legs }, spans: [span(1000), span(5000), span(9000)] }, trace = { from: 4500, to: 11000 }, steady = Array.from({ length: 6500 }, (_, i) => [i, .5]);
  const { laps, parts } = perFrame(report, trace, weighed(steady));
  assert.deepEqual([laps, parts], [1, { 멀리: 10, 가까이: 10 }]);
  assert.deepEqual(sectionsOf(report, { parts }, { parts: {} }, 1)[0], { name: '멀리', main: 5, webgl: 10, gpu: undefined, calls: 9, triangles: 8, script: null, mean: null });
  assert.deepEqual(spanOf('<start-date>2026-12-28T02:52:13.206+09:00</start-date><duration>10.5</duration>'), { from: 1798393933206, to: 1798393943706 });
});
test('끈 바퀴에서 줄어든 ms 를 그 항목의 몫으로 읽는다', () => {
  const spans = Array.from({ length: 16 }, (_, i) => span(i * 4000, i === 15 ? ['walls', 'film'] : i % 3 === 1 ? ['walls'] : i % 3 === 2 ? ['film'] : [], 0)), took = (from, to) => { const { off } = spans[Math.floor(from / 4000)]; return (to - from) * (off.length > 1 ? .05 : off.includes('walls') ? .1 : off.includes('film') ? .15 : .2); };
  const costs = costsOf(spans, ['walls', 'film'], lapValue({ scene: { legs }, spans }, { from: 0, to: 1e6 }, took));
  assert.ok(Math.abs(costs.walls.value - 2) < .01 && Math.abs(costs.film.value - 1) < .01 && Math.abs(costs.floor.value - 1) < .01, JSON.stringify(costs));
});
test('미리 보기에서 하나라도 다르면 재지 않을 까닭을 적는다', () => {
  const fine = { machine: { chip: 'Apple M4 Pro', gpuCores: 16 }, loopMs: 120, picture: [1440, 663], meter: true, renderer: 'gpu' }, say = more => reasons('iphone', { ...fine, ...more }).join();
  assert.equal(say({}), '');
  assert.match(say({ loopMs: 3000 }), /제 속도가 아님/); assert.match(say({ picture: [1387, 1040] }), /그림 크기/); assert.match(say({ meter: undefined }), /FPS 표시/);
  assert.match(say({ renderer: 'software' }), /CPU 로 그림/); assert.match(say({ machine: { chip: 'Apple M1', gpuCores: 8 } }), /기준이 아닌 맥/);
  const desk = { machine: { chip: 'Apple M1', gpuCores: 8 }, picture: [1920, 1080] }; assert.equal(reasons('desktop', { ...fine, ...desk }).join(), '', '맥은 배수를 쓰지 않아 맥의 종류를 가리지 않는다'); assert.match(reasons('desktop', fine).join(), /그림 크기/);
  assert.equal(reasons('ipad', { ...fine, picture: [1387, 1040] }).length, 0);
});
test('돌고 있는 무거운 일과 켜진 다른 시뮬레이터를 찾는다', () => {
  const list = '  10 /usr/bin/xcodebuild -scheme A\n 11 node ios/scripts/round.mjs sim\n 12 node --test a.test.mjs\n 13 /Applications/Safari.app/Safari\n 14 /bin/zsh -c source x && node --test a.test.mjs';
  assert.deepEqual(busyWith(list, []).map(each => each.split(' ')[0]), ['10', '12']);
  assert.deepEqual(busyWith(list, [10, 12]), []);
  assert.deepEqual(othersOn({ a: [{ name: 'iPhone Air', udid: 'x', state: 'Booted' }, { name: 'iPad', udid: 'y', state: 'Booted' }, { name: 'iPhone 17', udid: 'z', state: 'Shutdown' }] }, 'x'), ['iPad']);
});
/** 빌드 폴더 여러 벌과, 그것을 pack.mjs 의 `gather` 로 한데 묶은 폴더. */
function packed(t, builds) {
  const home = mkdtempSync(join(tmpdir(), 'round-')), web = join(home, 'web'), folders = {};
  t.after(() => rmSync(home, { recursive: true }));
  mkdirSync(join(web, 'files'), { recursive: true }); mkdirSync(join(web, 'builds'));
  for (const [name, files] of Object.entries(builds)) {
    folders[name] = join(home, name);
    for (const [at, text] of Object.entries(files)) { const path = join(folders[name], at); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }
  }
  const lists = gather(folders, () => true, (at, from, file, size, text) => writeFileSync(join(web, 'files', file), text ?? readFileSync(from)));
  const tell = (name, list) => writeFileSync(join(web, 'builds', name + '.json'), JSON.stringify(list));
  for (const [name, list] of Object.entries(lists)) tell(name, list);
  writeFileSync(join(web, 'builds.json'), JSON.stringify(Object.keys(lists)));
  return { web, folders, lists, tell };
}
const code = 'game-map/assets/', older = { [code + 'main-B1.js']: 'let a = 1;', [code + 'copy-C1.js']: 'let a = 1;', [code + 'look-A1.css']: 'b{}', [code + 'wall.webp']: '그림', [code + 'deep/part.js']: '깊은 것', 'game-map/index.html': '첫 장', 'game-mode/assets/side.js': '딴 자리' };
test('한 앱에 묶은 두 판의 지문은 맥 폴더에서 낸 것과 같고, 내용이 같아 한 벌만 담은 파일도 이름마다 센다', async t => {
  const newer = { ...older, [code + 'main-B1.js']: 'let a = 2;' }, { web, folders, lists } = packed(t, { h5: older, y70: newer }), prints = {};
  assert.equal(lists.h5['/' + code + 'main-B1.js'], lists.h5['/' + code + 'copy-C1.js']);
  for (const which of ['h5', 'y70']) {
    const files = packedCode(web, which);
    assert.deepEqual(files.map(([name]) => name).sort(), ['copy-C1.js', 'look-A1.css', 'main-B1.js'], '그림, 안쪽 폴더, 다른 자리의 파일은 세지 않는다');
    prints[which] = await printOf(files);
    assert.equal(prints[which], await printOf(plainCode(folders[which])));
    assert.equal(await printOf([...files].reverse()), prints[which], '표에 적힌 차례와 관계없다');
  }
  assert.notEqual(prints.h5, prints.y70);
  const hash = text => createHash('sha256').update(text).digest('hex');
  assert.equal(prints.h5, hash(['copy-C1.js ' + hash('let a = 1;'), 'look-A1.css ' + hash('b{}'), 'main-B1.js ' + hash('let a = 1;')].map(line => line + '\n').join('')), '적는 꼴은 전과 같다');
});
test('담지 않은 판, 없는 표와 파일, 잘못된 자리, 내용이 다른 파일은 까닭을 적고 재지 않는다', async t => {
  const { web, lists, tell } = packed(t, { h5: older }), main = '/' + code + 'main-B1.js', file = lists.h5[main];
  assert.throws(() => packedCode(web, 'y70'), /담지 않은 판 y70/);
  for (const wrong of ['../../secret.js', file.replace('.js', '.css'), 'main-B1.js']) { tell('h5', { ...lists.h5, [main]: wrong }); assert.throws(() => packedCode(web, 'h5'), /잘못된 파일을 가리킴/, wrong); }
  tell('h5', { ...lists.h5, [main]: '0'.repeat(24) + '.js' }); assert.throws(() => packedCode(web, 'h5'), /파일이 묶음에 없음/);
  tell('h5', { '/game-map/index.html': lists.h5['/game-map/index.html'] }); await assert.rejects(printOf(packedCode(web, 'h5')), /하나도 없음/);
  tell('h5', lists.h5); writeFileSync(join(web, 'files', file), '바뀐 글'); await assert.rejects(printOf(packedCode(web, 'h5')), /이름과 내용이 다름/);
  rmSync(join(web, 'builds/h5.json')); assert.throws(() => packedCode(web, 'h5'), /자료가 없음.*h5\.json/);
  rmSync(join(web, 'builds.json')); assert.throws(() => packedCode(web, 'h5'), /자료가 없음.*builds\.json/);
  assert.throws(() => plainCode(web), /스크립트 폴더가 없음/);
});
test('표, 원자료의 verdict 와 pass, 종료 값이 한 판정에서 나오고, 관문이 그 원자료를 받는다', () => {
  const redraw = { main: 1, webgl: 1, gpu: 1 }, inside = Object.fromEntries(items.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length / 2, low: 0, calls: 1, triangles: 100, ...id === 'shadow' && { whole: { calls: 60, triangles: 1e5 }, share: .02 } }]))), wall = { ...inside, walls: { ...inside.walls, ms: 4, low: 3.5 } };
  const names = ['줌 미는 중', '멀리', '줌 당기는 중', '가까이', '도는 중', '메뉴를 연 중'], lapsOf = (id, change = () => ({})) => Array.from({ length: 4 }, (_, n) => names.map((name, i) => ({ name, main: 2, script: 9, webgl: 2, gpu: 1.5, mean: 12.5, calls: 300, triangles: 6e5, ...change(n, i) })));
  const slow = (n, i) => n === i ? { main: 14, script: 14, mean: 25 } : {}, crowded = () => ({ calls: 451 });
  for (const id of ['iphone', 'ipad', 'desktop']) for (const [what, laps, parts, meter, good, gate] of [
    ['정상', lapsOf(id), inside, true, true, /^$/], ['구간이 돌아가며 느림', lapsOf(id, slow), inside, true, false, /^$/],
    ['예산만 넘음', lapsOf(id, id === 'desktop' ? crowded : undefined), wall, true, false, /^$/], ['미터 빠짐', lapsOf(id), inside, false, false, /FPS 표시/],
  ]) {
    const onDesk = id === 'desktop', judged = onDesk ? macVerdict(laps) : verdictOf(id, laps, parts, { redraw }), now = { sections: laps, meter, redraw, picture: onDesk ? macPicture : scales[id].picture };
    const { final, check, sheet, raw } = conclude(id, { place: spots.city, host: bench }, now, judged), json = JSON.parse(JSON.stringify(raw)), found = [], at = id + ' ' + what;
    assert.deepEqual([final.pass, final.code, json.pass, json.verdict, /: 합격/.test(sheet), /: 불합격/.test(sheet)], [good, good ? 0 : 1, good, good ? 'pass' : 'fail', good, !good], at);
    judgeRow((_, why) => found.push(why), '', { check, verdict: json.verdict, value: median(json.runs), production: null, runs: json.runs, productionRuns: [], evidence: ['one.json'], why: good ? '' : '방어선이나 예산을 지키지 못함' }, floorChecks[check], () => ({ exists: true, inside: true, fresh: true, json }));
    assert.match(found.join(), gate, at);
  }
});
test('앞선 빌드는 합격했고 시뮬레이터까지 끈 회차 뒤에만 치운다', () => {
  assert.equal(tidy(0, true), true);
  for (const [code, returned] of [[0, false], [1, true], [3, true], [130, true]]) assert.equal(tidy(code, returned), false, code + ' ' + returned);
  const app = '/Users/a/Library/Developer/CoreSimulator/Devices/ONE/data/Containers/Bundle/Application/B/SBCheat.app/SBCheat --name=bare';
  assert.equal(stillOn('/sbin/launchd\n' + app, 'ONE'), true);
  assert.equal(stillOn('/sbin/launchd\n' + app, 'TWO'), false);
  assert.equal(stillOn('xcrun simctl shutdown ONE', 'ONE'), false);
  assert.equal(stillOn(app, undefined), false);
});
test('메모리 기록에는 Leaks 를 함께 붙인다', () => assert.match(command({ kind: 'memory', seconds: 4, out: 'a', ids }).join(' '), /--template Allocations --instrument Leaks/));
test('도심의 물만 장면에 없다고 적고, 한강 옆이거나 한 회차라도 물이 있으면 재지 않은 것으로 둔다', () => {
  const none = { rows: [{ id: 'water', absent: true, hidden: 0 }] }, some = { rows: [{ id: 'water', hidden: 3 }] };
  assert.equal(dry([none, none, none], false).water.none, true);
  assert.deepEqual([dry([none, none, none], true), dry([none, some, none], false), dry([{ rows: [] }], false)], [{}, {}, {}]);
});
test('항목의 드로우콜은 켠 바퀴에서 끈 바퀴를 뺀 수의 가운데값이고, 네 번보다 적게 껐으면 못 센 것이다', () => {
  const lap = (at, kind, off, calls) => ({ at, lap: 1, kind, off, calls, triangles: calls * 10 }), one = { spans: [lap(0, 'base', [], 100), lap(1, 'one', ['walls'], 70), lap(2, 'one', ['walls'], 72), lap(3, 'all', ['walls', 'film'], 20), lap(4, 'base', [], 104)] };
  const counts = countsOf([one, one], ['walls', 'film']);
  assert.deepEqual(counts.walls, { calls: 30.5, triangles: 305 });
  assert.deepEqual([counts.film.calls, counts.floor.calls], [undefined, undefined]);
  assert.equal(countsOf([one, one, one, one], []).floor.calls, 20);
});
test('맥 회차는 시험판의 대본을 그대로 담고 첫 화면을 연다. 옛 판으로 적은 것만 전투 주소로 연다', () => {
  const plain = readFileSync(new URL('../host/start.js', import.meta.url), 'utf8'), { given, start, path } = macRun({ scene: 'parts', rounds: 5, at: spots.river }), page = pageScript(given, start);
  new Script(page); assert.ok(page.includes(plain) && page.includes(entryScript()));
  assert.deepEqual([given.rounds, path], ['5', 'game-map/home.html?debug&seed=2']);
  const value = name => ({ before: 'h5,h6' })[name], old = macRun({ at: spots.river, ...entryOf(value, 'h5') });
  assert.match(old.path, new RegExp(`battle=1&.*at=${spots.river}&clock=14:00&seed=2$`)); assert.equal(old.given.entry, 'address');
  assert.deepEqual([entryOf(value, 'y70'), entryOf(() => undefined, 'h5')], [{}, {}]);
});
test('그림자는 장마다 센 수를 쓰고, 다시 그린 장의 몫은 초당 40장으로 셈한다', () => {
  const lap = (frames, redrawn, calls, most) => ({ shade: { frames, redrawn, calls, triangles: calls * 100, whole: most.map(each => ({ run: 1, calls: each, triangles: each * 1000 })) } }), told = shadesOf([lap(1800, 12, 30, [60, 70]), lap(300, 6, 32, [64]), lap(600, 0, 31, [])], 15);
  assert.deepEqual([told.calls, told.triangles, told.whole], [31, 3100, { calls: 67, triangles: 67000 }]);
  assert.equal(told.share, 18 / (600 + 300 + 600));
  assert.deepEqual(shadesOf([{}, lap(9, 0, 1, [])], 15), {}, '세지 않은 판은 못 센 것으로 둔다');
});
test('그림자를 다시 그린 장에 더 든 ms 를 바로 앞의 여섯 장과 견줘 읽고, 네 번보다 적게 보였으면 읽지 않는다', () => {
  const each = n => ({ run: 1, cpu: 2, before: n * 300, from: n * 300 + 60, to: n * 300 + 90 }), spans = [{ left: 1000, shade: { whole: [0, 1, 2, 3].map(each) } }], steady = Array.from({ length: 1300 }, (_, i) => [i, .5]), extra = [0, 1, 2, 3].map(n => [n * 300 + 75, 4]);
  assert.equal(redrawMain(spans), 2);
  assert.ok(Math.abs(redrawTook(spans, { from: 1000, to: 3000 }, weighed([...steady, ...extra])) - 4) < 1e-9);
  assert.equal(redrawTook(spans, { from: 1100, to: 3000 }, weighed(steady)), null, '기록이 덮지 못한 장은 뺀다');
  assert.equal(redrawMain([{ shade: { whole: [{ run: 1 }] } }]), null);
});
test('watchMemory 는 시각별 합계와 PID 교체를 기록하고, 첫 바퀴를 건너뛰어 안정 구간 평균과 증가량을 낸다', () => {
  const MB = 1048576, base = 1_700_000_000_000;
  let nowAt = base;
  const reads = [
    { 11: 90 * MB, 22: 720 * MB, 33: 510 * MB }, // [프로세스] 시작 (lap 0 전/도중 워밍업 피크)
    { 11: 90 * MB, 22: 700 * MB, 33: 480 * MB }, // [구간] 바퀴 (lap 0 워밍업)
    { 11: 80 * MB, 44: 500 * MB, 33: 400 * MB }, // [프로세스] WebContent PID 44 로 교체 (lap 1 시작)
    { 11: 80 * MB, 44: 520 * MB, 33: 400 * MB }, // lap 1 두 번째 표본
    { 11: 80 * MB, 44: 530 * MB, 33: 410 * MB }, // lap 2
    { 11: 80 * MB, 44: 540 * MB, 33: 420 * MB }, // lap 3
  ];
  const mem = watchMemory(() => reads.shift(), 1e6, () => nowAt);
  mem.hear('[프로세스] 1.0 app=11 web=22 gpu=33');
  nowAt = base + 2_000;
  mem.hear('[구간] 2.0 바퀴');
  nowAt = base + 20_000;
  mem.hear('[프로세스] 20.0 app=11 web=44 gpu=33'); // 동적 PID 갱신 시 1회 read
  mem.stop();
  // lap 1..3 구간 안으로 수동 표본 추가
  const pushAt = (ms, line) => { nowAt = base + ms; mem.hear(line); };
  pushAt(25_000, '[프로세스] 25.0 app=11 web=44 gpu=33');
  mem.stop();
  pushAt(40_000, '[프로세스] 40.0 app=11 web=44 gpu=33');
  mem.stop();
  pushAt(60_000, '[프로세스] 60.0 app=11 web=44 gpu=33');
  mem.stop();
  assert.equal(mem.samples[0].total, 1320);
  assert.equal(mem.samples[2].now.web, 500);
  const report = {
    scene: { legs: [['멀리', 15]] },
    spans: [
      { kind: 'base', left: base + 1_000 }, // lap 0 (워밍업, web=700..720 건너뜀)
      { kind: 'base', left: base + 18_000 }, // lap 1: (980 + 1000) / 2 = 990
      { kind: 'base', left: base + 36_000 }, // lap 2: 1020
      { kind: 'base', left: base + 54_000 }, // lap 3: 1040
    ],
  };
  const sum = mem.summary(report);
  assert.equal(sum.unit, 'MiB');
  assert.deepEqual(sum.runPeak, { app: 90, web: 720, gpu: 510, total: 1320 });
  assert.deepEqual(sum.runPeakDetails, {
    app: { at: base, pid: 11 }, web: { at: base, pid: 22 }, gpu: { at: base, pid: 33 },
    total: { at: base, pids: { app: 11, web: 22, gpu: 33 } },
  });
  assert.deepEqual(sum.samples[2], { at: base + 20_000, pids: { app: 11, web: 44, gpu: 33 }, now: { app: 80, web: 500, gpu: 400 }, total: 980 });
  assert.deepEqual(sum.steady, { app: 80, web: 526.7, gpu: 410, total: 1016.7 });
  assert.deepEqual(sum.growth, { app: 0, web: 30, gpu: 20, total: 50 });
  assert.deepEqual(sum.missing, []);
  assert.equal(sum.laps.length, 4);
  assert.equal(sum.laps[0].warmup, true);

  // 짧거나 빠진 보고서 처리
  const shortOnly = mem.summary({ scene: { legs: [['멀리', 15]] }, spans: [{ kind: 'base', left: base + 1_000 }] });
  assert.deepEqual(shortOnly.steady, { app: null, web: null, gpu: null, total: null });
  assert.deepEqual(shortOnly.growth, { app: null, web: null, gpu: null, total: null });
  const blind = watchMemory(() => ({ 11: 50 * MB }), 1e6, () => base);
  blind.hear('[프로세스] 1.0 app=11');
  blind.stop();
  assert.deepEqual(blind.summary().missing, ['web', 'gpu']);
  assert.equal(blind.summary().runPeakDetails.gpu, null);
});
test('버린 바퀴의 시작, 끝, 표본을 남기고 안정 구간과 메모리 판정에는 기존 기준을 쓴다', () => {
  const mem = watchMemory(), start = 1_800_000_000_000;
  const sample = (seconds, web) => ({ at: start + seconds * 1000, pids: { app: 11, web: 22, gpu: 33 }, now: { app: 80, web, gpu: 400 }, total: 480 + web });
  mem.samples.push(sample(5, 500), sample(22, 620), sample(40, 980), sample(41, 1050), sample(52, 1040), sample(53, 640), sample(70, 600), sample(88, 900));
  const report = { at: new Date(start).toISOString(), scene: { legs: [['멀리', 15]] },
    spans: [0, 18, 66].map(s => ({ kind: 'base', left: start + s * 1000 })) };
  const { excludedLaps, ...baseline } = mem.summary(report);
  assert.deepEqual(excludedLaps, []);
  const retry = { at: 38, left: start + 39_000, end: start + 52_000, faults: ['주포 미발사'], off: [], done: { main: 0 } };
  const terminal = { kind: '버림', at: 86, left: start + 87_000 };
  const round = mem.summary({ ...report, spans: [...report.spans, terminal], thrown: [retry, { at: 86, faults: ['주포 미발사'] }] });
  assert.deepEqual(round.excludedLaps, [
    { ...retry, estimated: false, samples: mem.samples.slice(2, 5) },
    { at: 86, left: terminal.left, end: terminal.left + 15_000, estimated: true, faults: ['주포 미발사'], off: undefined, done: undefined, samples: [mem.samples.at(-1)] },
  ]);
  const { excludedLaps: skipped, ...judged } = round;
  assert.deepEqual(judged, baseline);
  assert.equal(judged.runPeak.web, 1050);
  assert.equal(judged.steady.web, 610);
  assert.equal(judgeMemory('iphone', judged).ok, judgeMemory('iphone', baseline).ok);
  assert.equal(judgeMemory('iphone', judged).ok, false, '제외한 바퀴도 전체 최고값 판정에는 들어간다');
});

test('withMemory 는 오류가 나도 stop() 을 호출하고 비활성 시 감시하지 않는다', async () => {
  let stopped = 0, created = 0;
  const watch = () => { created++; return { hear() {}, stop() { stopped++; }, summary() { return {}; } }; };
  await assert.rejects(withMemory(async () => { throw new Error('실패'); }, { watch }), /실패/);
  assert.equal(stopped, 1);
  const skipped = await withMemory(async hear => { hear('[프로세스] 1.0 app=1'); return 'ok'; }, { enabled: false, watch });
  assert.deepEqual([created, skipped.result, skipped.mem], [1, 'ok', undefined]);
});
test('conclude 와 longReportBlock 은 물리 메모리 표와 원자료 필드를 덧붙이되 기존 합격 판정을 유지한다', () => {
  const names = ['줌 미는 중', '멀리', '줌 당기는 중', '가까이', '도는 중', '메뉴를 연 중'];
  const laps = Array.from({ length: 4 }, () => names.map(name => ({ name, main: 2, script: 9, webgl: 2, gpu: 1.5, mean: 12.5, calls: 300, triangles: 6e5 })));
  const inside = Object.fromEntries(items.flatMap(item => item.ids.map(id => [id, { ms: item.ms / item.ids.length / 2, low: 0, calls: 1, triangles: 100, ...id === 'shadow' && { whole: { calls: 60, triangles: 1e5 }, share: .02 } }])));
  const redraw = { main: 1, webgl: 1, gpu: 1 };
  const memory = { unit: 'MiB', runPeak: { app: 90, web: 620, gpu: 510, total: 1220 }, steady: { app: 85, web: 580, gpu: 480, total: 1145 }, growth: { app: 0, web: 12, gpu: 6, total: 18 }, laps: [], marks: [], missing: [] };
  const judged = verdictOf('iphone', laps, inside, { redraw, memory });
  const { final, sheet, raw } = conclude('iphone', { place: spots.city, host: bench }, { sections: laps, meter: true, redraw, picture: scales.iphone.picture, memory }, judged);
  assert.equal(final.code, 0);
  assert.equal(raw.memory.verdict, true);
  assert.deepEqual(raw.memory.budget, { ...memoryLimits.iphone, growthLimit: memoryLimits.iphone.growth });
  assert.match(sheet, /물리 메모리 \(MiB\): 통과/);
  assert.match(sheet, /\| 웹 프로세스 최고 \| 620 \| 750 \| 통과 \|/);

  // --long 10분 달리기 메모리 평가: 80 MiB 증가는 --long(96 MiB) 통과
  const longReport = { spans: Array.from({ length: 6 }, (_, i) => ({ kind: 'base', left: i * 15000, gaps: [16, 16, 16] })) };
  const longMem = { ...memory, growth: { app: 0, web: 50, gpu: 30, total: 80 } };
  const extra = longReportBlock('iphone', longReport, longMem);
  assert.equal(extra.longMemory.verdict, true);
  assert.equal(extra.longMemory.budget.growthLimit, 96);
  const text = extra.lines.join('\n');
  assert.match(text, /10분 달리기\(맥에서 잰 장 간격\)/);
  assert.match(text, /10분 달리기 물리 메모리 \(MiB\): 통과/);
  assert.match(text, /\| 10분 증가량 \| 80 \| 96 \| 통과 \|/);
});
test('4A-4C: 뒤늦은 프로세스 줄을 무시하고, 안정 구간 웹/GPU 누락과 부분 표본의 거짓 음수 증가량을 막는다', () => {
  const MB = 1048576, base = 1_700_000_000_000;
  let nowAt = base, seenIds = [];
  const mem = watchMemory(ids => { seenIds.push(ids); return { 11: 80 * MB, 44: 500 * MB, 33: 400 * MB }; }, 1e6, () => nowAt);
  mem.hear('[프로세스] 20.0 app=11 web=44 gpu=33');
  nowAt = base + 5_000;
  mem.hear('[프로세스] 1.0 app=11 web=22 gpu=33'); // 4A: 20.0 보다 앞선 시각이므로 무시해야 한다
  mem.stop();
  assert.deepEqual(seenIds, [[11, 44, 33]], 'stale [프로세스] 줄은 PID 22 로 되돌리지 않는다');

  // 4B: lap 0 에만 web 이 있고 steady lap 1~2 에 web 이 없으면 missing 에 web 을 적는다
  let t = base;
  const rows4b = [
    { 11: 80 * MB, 22: 500 * MB, 33: 400 * MB }, // lap 0
    { 11: 80 * MB, 33: 400 * MB }, // lap 1: web 죽음
    { 11: 80 * MB, 33: 410 * MB }, // lap 2: web 없음
  ];
  const m4b = watchMemory(() => rows4b.shift(), 1e6, () => t);
  t = base + 2_000; m4b.hear('[프로세스] 2.0 app=11 web=22 gpu=33');
  t = base + 20_000; m4b.hear('[프로세스] 20.0 app=11 web=22 gpu=33');
  t = base + 38_000; m4b.hear('[프로세스] 38.0 app=11 web=22 gpu=33');
  m4b.stop();
  const s4b = m4b.summary({ scene: { legs: [['멀리', 15]] }, spans: [{ kind: 'base', left: base + 1_000 }, { kind: 'base', left: base + 18_000 }, { kind: 'base', left: base + 36_000 }] });
  assert.equal(s4b.steady.web, null);
  assert.ok(s4b.missing.includes('web'));

  // 4C: 마지막 안정 바퀴에 web 이 빠진 부분 표본이 섞여도 완전한 표본으로 증가량을 계산한다
  t = base;
  const rows4c = [
    { 11: 90 * MB, 22: 500 * MB, 33: 400 * MB }, // lap 1: total 990
    { 11: 90 * MB, 22: 520 * MB, 33: 410 * MB }, // lap 2 완전 표본: total 1020
    { 11: 90 * MB, 33: 410 * MB },               // lap 2 부분 표본(web 빠짐): total 500
  ];
  const m4c = watchMemory(() => rows4c.shift(), 1e6, () => t);
  t = base + 20_000; m4c.hear('[프로세스] 20.0 app=11 web=22 gpu=33');
  t = base + 38_000; m4c.hear('[프로세스] 38.0 app=11 web=22 gpu=33');
  t = base + 42_000; m4c.hear('[프로세스] 42.0 app=11 web=22 gpu=33');
  m4c.stop();
  const s4c = m4c.summary({ scene: { legs: [['멀리', 15]] }, spans: [{ kind: 'base', left: base + 1_000 }, { kind: 'base', left: base + 18_000 }, { kind: 'base', left: base + 36_000 }] });
  assert.equal(s4c.growth.total, 30, '부분 표본 때문에 -230/-490 MiB 가 되지 않는다');
});
test('traceOfKind 는 맥과 시뮬레이터의 cpu 기록만 gpu 프로세스에 붙이고 gpu 기록은 전체(all)를 유지한다', () => {
  for (const name of ['mac', 'sim:iPhone Air', 'sim:iPad Air 13-inch (M4)']) {
    assert.equal(traceOfKind(name, 'cpu'), 'gpu');
    assert.equal(traceOfKind(name, 'gpu'), 'all');
    assert.equal(traceOfKind(name, 'memory'), 'web');
  }
  assert.equal(traceOfKind('iphone', 'cpu'), 'all');
  assert.equal(traceOfKind('iphone', 'gpu'), 'all');
  assert.equal(traceOfKind('iphone', 'memory'), 'web');
});
test('runTraced 는 읽기가 끝나면 .trace 폴더를 지우고, 실패해도 남은 .trace 를 치우며, --keep-traces 일 때만 남긴다', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'round-trace-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const makeTrace = label => {
    const trace = traceBundlePath(folder, 'sim:iPhone Air', label);
    mkdirSync(trace, { recursive: true });
    writeFileSync(join(trace, 'data'), 'big-trace');
    writeFileSync(trace + '.txt', 'xctrace log');
    return trace;
  };
  const keepReport = (_, label) => {
    const path = join(folder, label + '.json');
    writeFileSync(path, '{"complete":true}');
    return { complete: true };
  };

  // 기본(keepTraces=false): 읽기가 끝난 뒤 .trace 는 지우고 .trace.txt 와 .json 은 남긴다
  const cpuTrace = makeTrace('cpu');
  const out = await runTraced({
    name: 'sim:iPhone Air', kind: 'cpu', label: 'cpu', folder,
    recordTrace: async () => ({ trace: cpuTrace, ids, files: { told: 'ignored' } }),
    keepReport,
    readTime: trace => { assert.equal(existsSync(trace), true); return { from: 0, to: 1000 }; },
    readCpu: trace => { assert.equal(existsSync(trace), true); return { main: [], webgl: [] }; },
  });
  assert.deepEqual(out.time, { from: 0, to: 1000 });
  assert.equal(existsSync(cpuTrace), false, '읽기 뒤 .trace 디렉터리는 지워야 한다');
  assert.equal(existsSync(cpuTrace + '.txt'), true, '.trace.txt 로그는 남긴다');
  assert.equal(existsSync(join(folder, 'cpu.json')), true, 'JSON 보고는 남긴다');

  // record() 실패(undefined 반환)나 ENOSPC 예외 시에도 부분 생성된 .trace 디렉터리를 치운다
  const failedTrace = makeTrace('items-cpu');
  await assert.rejects(runTraced({
    name: 'sim:iPhone Air', kind: 'cpu', label: 'items-cpu', folder,
    recordTrace: async () => undefined,
    keepReport,
    readTime: () => ({}),
    readCpu: () => ({}),
  }), /기록 실패 items-cpu/);
  assert.equal(existsSync(failedTrace), false, 'record() 실패 시 남은 부분 .trace 도 치운다');
  assert.equal(existsSync(failedTrace + '.txt'), true);

  const threwTrace = makeTrace('gpu');
  await assert.rejects(runTraced({
    name: 'sim:iPhone Air', kind: 'gpu', label: 'gpu', folder,
    recordTrace: async () => { throw new Error('ENOSPC'); },
    keepReport,
    readTime: () => ({}),
    readGpu: () => new Map(),
  }), /ENOSPC/);
  assert.equal(existsSync(threwTrace), false, 'record() 예외 시 남은 부분 .trace 도 치운다');

  // --keep-traces(keepTraces=true): .trace 디렉터리를 보존한다
  const keptTrace = makeTrace('look');
  await runTraced({
    name: 'sim:iPhone Air', kind: 'gpu', label: 'look', folder, keepTraces: true,
    recordTrace: async () => ({ trace: keptTrace, ids, files: { told: 'ignored' } }),
    keepReport,
    readTime: () => ({ from: 0, to: 1000 }),
    readGpu: () => new Map([['SimMetalHost (iPhone Air: defau (1)', [[0, 10]]]]),
  });
  assert.equal(existsSync(keptTrace), true, '--keep-traces 일 때는 .trace 를 보존한다');
});
test('runMemoryTrace 는 맥과 시뮬레이터에서 Allocations+Leaks attach 가 거부돼도 까닭만 적고 이어 가며, 실기기는 오류를 던진다', async () => {
  const prev = process.exitCode;
  for (const target of ['mac', 'sim:iPhone Air', 'sim:iPad Air 13-inch (M4)']) {
    const notes = {};
    const out = await runMemoryTrace(target, async () => { process.exitCode = 1; throw new Error('기록 실패 memory'); }, notes);
    assert.equal(out, undefined);
    assert.equal(process.exitCode, undefined);
    assert.equal(notes.memory, '안 잼: 기록 실패 memory');
  }
  const okNotes = {};
  assert.deepEqual(await runMemoryTrace('sim:iPhone Air', async () => ({ report: { ok: true } }), okNotes), { report: { ok: true } });
  assert.equal(okNotes.memory, undefined);
  await assert.rejects(runMemoryTrace('My iPhone', async () => { throw new Error('기록 실패 memory'); }, {}), /기록 실패 memory/);
  process.exitCode = prev;
});
test('미리 보기 회차는 xctrace 연결 지연을 감안해 2바퀴/60초를 쓰고, 첫 바퀴가 창 밖이어도 두 번째 바퀴로 GPU 사용을 판정한다', () => {
  assert.deepEqual(lookSpec, { given: { rounds: 2, escort: 0 }, seconds: 60 });
  const lap0 = span(1000), lap1 = span(5000);
  // xctrace 가 [구간] 바퀴 이후 ~2.1초 뒤에 붙어 trace.from(3100) > lap0.left(1000) 인 상황
  const trace = { from: 3100, to: 63100 };
  const chip = { list: [[0, 60000]] };
  assert.equal(lit({ report: { scene: { legs }, spans: [lap0] }, time: trace, chip }), false, '1바퀴만 있으면 첫 바퀴가 잘려 false 가 된다');
  assert.equal(lit({ report: { scene: { legs }, spans: [lap0, lap1] }, time: trace, chip }), true, '2바퀴째가 기록 창 안에 들면 GPU 사용을 확인한다');
  // 칩 시간이 장당 0.5ms 미만이면(합성만 GPU) false 여야 한다
  const tiny = { list: [[1900, 1910], [4900, 4905]] }; // 멀리: 10ms / 100장 = 0.1ms, 가까이: 5ms / 50장 = 0.1ms
  assert.equal(lit({ report: { scene: { legs }, spans: [lap0, lap1] }, time: trace, chip: tiny }), false);
  assert.equal(lit({ report: { scene: { legs }, spans: [lap0, lap1] }, time: trace, chip: undefined }), false);
});
test('4D: longReportBlock 은 바퀴가 세 개 미만이어도 all.slice(-0) 로 전체를 중복하지 않는다', () => {
  const one = longReportBlock('iphone', { spans: [{ kind: 'base', left: 0, gaps: [16, 17] }] }).lines.join('\n');
  assert.doesNotMatch(one, /3분의 1/);
  assert.match(one, /\| 전체 \| 2 \|/);
  const two = longReportBlock('iphone', { spans: [{ kind: 'base', left: 0, gaps: [16] }, { kind: 'base', left: 15000, gaps: [40] }] }).lines.join('\n');
  assert.match(two, /\| 처음 절반 \| 1 \|/);
  assert.match(two, /\| 마지막 절반 \| 1 \|/);
  assert.match(two, /\| 전체 \| 2 \|/);
});
