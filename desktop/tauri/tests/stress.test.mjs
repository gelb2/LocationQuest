import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { gate, measured } from '../scripts/stress-report.mjs';

const window = {};
const script = readFileSync(new URL('../probe/stress.js', import.meta.url), 'utf8');
runInNewContext(script, { window });
const { summary, verdict } = window.__lqStress;

test('웹은 앱의 ask나 공통 대본 없이도 같은 시험을 부를 수 있다', () => {
  assert.equal(typeof window.__lqStress, 'function');
  assert.doesNotMatch(script, /(?:field|late|stats|unit|__battle)\.[\w.]+\s*=(?!=)/);
});

test('멈춘 장, 엮은 장, 그리지 않은 장도 전체 시간과 가장 긴 장의 조작 기록에 남는다', () => {
  const rows = [16, 16.7, 17, 34, 34.1, 50, 51, 1700].map((gap, i) =>
    ({ gap, calls: i === 7 ? 0 : 61, task: i === 7 ? '창 최소화' : '전투', links: i === 0 ? 1 : 0 }));
  const all = summary(rows);
  assert.equal(all.drawn, 7);
  assert.equal(all.frames, 8);
  assert.equal(all.over34, 4);
  assert.equal(all.over50, 2);
  assert.equal(all.over16_7, 6);
  assert.equal(all.linked, 1);
  assert.equal(all.max, 1700);
  assert.equal(all.worst.task, '창 최소화');
  assert.equal(all.p95, 1700);
  assert.equal(all.median, 34);
  assert.equal(all.sixty, false);
  assert.equal(summary([{ gap: 16.66, calls: 1, links: 0 }]).sixty, true);
  assert.equal(summary([{ gap: 16.68, calls: 1, links: 0 }]).sixty, false);
});

const guns = ['main', 'pod', 'a', 'b', 'c', 'd', 'e'];
const strikes = ['escortDeploy', 'iffSpoof', 'cruiseSalvo', 'rodsFromGod'];
const controls = ['hero', 'aerial', 'gunner', 'spin', 'near', 'far', 'high', 'low', 'combined', 'mapOpen', 'mapClose', 'pause', 'resume', 'gunOpen', 'gunClose', 'restored'];
const ones = names => Object.fromEntries(names.map(name => [name, 1]));
function demo() {
  return { label: 'city', mounted: guns.slice(2), fire: ones(guns), controls: ones(controls),
    stats: { sent: 4, lostEscort: 0, kills: 12, buildings: 3, played: 44, ...ones(strikes) },
    cameras: controls.slice(0, 3), minutes: [{ sixty: true }, { sixty: true }], total: { frames: 7200, drawn: 7200, seconds: 120, calls: 200, sixty: true },
    active: { sixty: true }, watch: { maxEscorts: 4, maxWave: 6, fullFrames: 250 }, errors: [], vanished: [], contextLost: 0,
    saving: [{ sync: true, status: 204, ms: 3, gap: 17 }], wave: [], photos: [{ finished: 555.5 }] };
}
const check = run => verdict('mix', [run], { strikes }, { minimize: true, capture: true, files: true });
test('실제 발사와 타격, 시점, 멈춤과 복귀가 하나라도 빠지면 실패한다', () => {
  assert.equal(check(demo()).length, 0);
  for (const [area, keys] of [['controls', controls], ['stats', strikes], ['fire', guns]]) for (const name of keys) {
    const row = demo();
    row[area][name] = 0;
    assert.ok(check(row).length > 0, name);
  }
});
test('호위 손실 뒤 재투입, 유닛 표시, 60fps, 프레임과 동기 저장도 판정한다', () => {
  for (const lose of [
    d => d.stats.lostEscort++, d => d.watch.maxEscorts--, d => d.watch.fullFrames = 0, d => d.watch.maxWave--,
    d => d.vanished.push(3), d => d.contextLost++, d => d.errors.push('실패'), d => d.photos.pop(),
    d => d.saving.pop(), d => d.saving[0].status = 500, d => d.saving[0].sync = false, d => d.minutes.pop(),
    d => d.minutes[1].sixty = false, d => d.active.sixty = false, d => d.total.sixty = false, d => d.total.frames = 0, d => d.mounted.pop(),
  ]) {
    const row = demo();
    lose(row);
    assert.ok(check(row).length > 0, String(lose));
  }
});
test('같은 앱의 표본에서 1분씩 메모리와 차이를 가르고 웨이브 저장과 일반 저장을 나눈다', () => {
  const data = demo();
  Object.assign(data.minutes[0], { fps: 60, p95: 17 });
  Object.assign(data.minutes[1], { fps: 40, p95: 25 });
  data.wave = [{ stop: true, gap: 32, saves: [] }, { stop: false, gap: 18 }];
  const read = measured(data, { events: [{ event: 'stress-start', label: 'city', seconds: 20 }],
    series: [[0, 8000], [21, 2200], [55, 2500], [69, 2350], [100, 2600], [139, 2500], [147, 3700]].map(([s, all]) => ({ s, all })) });
  assert.equal(read.memoryMiB.peak, 2600);
  assert.equal(read.minutes[0].memoryMiB.peak, 2500);
  assert.equal(read.difference.memoryMiB, 150);
  assert.equal(read.difference.p95, 8);
  assert.equal(read.difference.fps, -20);
  assert.equal(read.writes.count, 1);
  assert.equal(read.writes.atWave[0].saves.length, 0);
  assert.equal(read.writes.slow, 1);
});

test('실행 파일이 없거나 중단된 판정은 통과하지 못한다', () => {
  const report = gate({});
  assert.equal(report.passed, false);
  for (const name of ['reference', 'arsenal', 'mix', 'river', '육교', '다리', '주행']) assert.ok(report.reasons.some(text => text.includes(name)), name);
});

test('개별 구간에서도 장착만 하고 발사하지 않은 문, 안 쓴 타격과 시점은 빠진 것으로 센다', () => {
  for (const [label, area, name] of [['guns-a', 'fire', 'c'], ['camera', 'controls', 'aerial'], ['skill', 'stats', 'cruiseSalvo'], ['escort', 'stats', 'sent']]) {
    const run = { ...demo(), label };
    assert.equal(verdict('reference', [run], { strikes }, {}).length, 0);
    run[area][name] = 0;
    assert.ok(verdict('reference', [run], { strikes }, {}).length);
  }
});

function completed(scenario, labels) {
  const shot = 'busy';
  const events = [
    { event: 'started', pid: 99 }, { event: 'battle', gameStress: false },
    { event: 'snapshot', name: shot, bytes: 888, pixels: [3200, 1800] },
    { event: 'window-return', minimized: true, restored: true },
    { event: 'item', id: 'main', verdict: '통과', calls: { most: 99 } },
    { event: 'arsenal', complete: true, passed: true, missing: [], unheard: 0 },
  ];
  for (const label of labels) {
    events.push({ event: 'stress-start', label, seconds: 0 });
    events.push({ event: 'stress-fight', ...demo(), label, photos: [{ name: shot, finished: 45 }], broken: [],
      crossed: { river: 4, bridge: 0 }, wave: [{ stop: true, gap: 24, saves: [{ ms: 3 }] }] });
  }
  events.push({ event: 'stress-end', scenario, catalog: { weapons: guns }, resortie: { origin: 'demo' }, faults: [] });
  events.push({ event: 'done', seconds: 180 });
  return { engine: 'app', events, code: 0, closed: true, errors: [], lost: 0, missing: [], failed: [],
    series: [{ s: 20, all: 100 }, { s: 90, all: 110 }] };
}

test('건물과 고가만 부순 기록은 다리와 육교로 세지 않는다. 웹 시험은 해당 판에만 더한다', () => {
  const results = {
    reference: completed('reference', ['wave', 'camera', 'guns-a', 'guns-b', 'skill', 'escort']),
    arsenal: completed('arsenal', []), mix: completed('mix', ['city']), river: completed('river', ['river', 'again']),
  };
  const run = results.mix.events.find(e => e.event === 'stress-fight');
  run.broken = [{ type: 'viaduct' }];
  assert.deepEqual(gate(results).reasons, ['육교 파괴 0회', '다리 파괴 0회']);
  run.broken.push({ type: 'bridge' }, { type: 'foot' });
  assert.equal(gate(results).passed, true);
  results.reference.events.find(e => e.event === 'battle').gameStress = true;
  assert.deepEqual(gate(results).reasons, ['shared 결과 없음']);
  results.shared = completed('shared', ['shared']);
  const shared = results.shared.events.find(e => e.event === 'stress-fight');
  shared.official = { decks: [{ kind: '육교', down: true }, { kind: '다리', down: true }] };
  run.broken.length = 0;
  assert.equal(gate(results).passed, true);
  shared.official.decks[1].down = false;
  assert.deepEqual(gate(results).reasons, ['다리 파괴 0회']);
  run.wave[0].saves.length = 0;
  assert.ok(gate(results).reasons.includes('mix 웨이브 종료 저장 구간 미측정'));
  results.mix.code = 1;
  results.mix.failed = ['Error: city 60fps 유지 실패\nstack'];
  results.mix.events.find(e => e.event === 'stress-end').faults = ['city 60fps 유지 실패'];
  assert.ok(!gate(results).reasons.includes('mix 실행 종료 확인 필요'));
  assert.ok(gate(results).reasons.includes('city 60fps 유지 실패'));
  results.mix.closed = false;
  assert.ok(gate(results).reasons.includes('mix 실행 종료 확인 필요'));
});
