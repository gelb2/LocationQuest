import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { Script } from 'node:vm';
import { pageScript } from '../../tauri/scripts/mac-app.mjs';
import { gather } from '../scripts/pack.mjs';
import { items } from '../../verification/test-gate/budget.mjs';
import { macVerdict, picture as macPicture } from '../../verification/test-gate/mac.mjs';
import { floorChecks, judgeRow, median } from '../../verification/test-gate/rules.mjs';
import { bench, scales, spots } from '../../verification/test-gate/scale.mjs';
import { verdictOf } from '../../verification/test-gate/verdict.mjs';
import { entryScript } from '../../verification/cheat/home-entry.mjs';
import { entryOf } from '../scripts/local.mjs';
import { busyWith, conclude, dry, macRun, othersOn, packedCode, plainCode, printOf, reasons, stillOn, tidy } from '../scripts/round.mjs';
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
