// 정본: [문서와 코드의 연결 검사](../CANONICAL.md#문서와-코드의-연결-검사)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { argosPlans } from '../game-map/src/battle/argos-plans.js';
import { operationClock } from '../game-map/src/battle/operation-plan.js';
import { drawLimit } from '../game-map/src/world-real/draw-ratio.js';
import { kinds, liveLimit, waveLevel } from '../game-map/src/battle/waves.js';
import { flightClock } from '../game-map/src/mapped/flight-clock.js';
import { flightPeriod } from '../game-map/src/world-real/flyover.js';
import { MAX_EFFECT_SOURCES } from '../game-mode/src/audio/polyphony.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
function value(source, pattern, name) {
  const match = source.match(pattern);
  assert.ok(match, name + '을 문서 또는 코드에서 찾지 못했습니다.');
  return match.slice(1);
}

const battle = read('../design/BATTLE-CANON.md');
const lighting = read('../design/LIGHTING-EFFECTS-CANON.md');
const ui = read('../design/UI-CANON.md');
const rendering = read('../design/RENDERING-STRATEGY-CANON.md');
const [day, hour, minute] = value(lighting, /기본값인 연중 (\d+)일째 (\d+):(\d+)/u, '지도 시작 시각').map(Number);
assert.deepEqual({ day, minute: hour * 60 + minute }, flightClock, '지도 시작 시각');
const [flight] = value(ui, /8자 경로를 약 (\d+)초/u, '첫 비행 주기').map(Number);
assert.equal(flight, flightPeriod, '첫 비행 주기');

const waves = value(battle, /^## 웨이브\n([\s\S]*?)(?=^## )/mu, '웨이브')[0];
const [limit] = value(waves, /합쳐 (\d+)기가 넘으면/u, '동시 생존 수 상한').map(Number);
assert.equal(limit, liveLimit, '동시 생존 수 상한');
const rows = [...waves.matchAll(/^\| (\d+)( 이후)? \| ([^\n]+)$/gmu)];
assert.ok(rows.length, '웨이브 편성표');
const ratio = text => {
  const [numerator, denominator = 1] = text.split('/').map(Number);
  return numerator / denominator;
};
for (const [index, [, number, last, cells]] of rows.entries()) {
  const [tank, carrier, heli, jet, total, slots, delays, spread] = cells.split('|').map(cell => cell.trim());
  const level = waveLevel(index + 1);
  const all = level.groups.flat();
  const interval = delays.includes('~') ? delays.split('~') : [delays, delays];
  assert.equal(Number(number), level.difficulty, '웨이브 난이도');
  assert.deepEqual([tank, carrier, heli, jet].map(Number), kinds.map(kind => all.filter(unit => unit === kind).length), '웨이브 편성 ' + number);
  assert.equal(Number(total), all.length, '웨이브 편성 합계 ' + number);
  assert.equal(Number(slots), level.slots, '웨이브 동시 주공격 ' + number);
  assert.deepEqual(interval.map(ratio), level.interval, '웨이브 주공격 간격 ' + number);
  assert.ok(Math.abs(ratio(spread) - level.spread) < 1e-12, '웨이브 산포 ' + number);
  assert.equal(Boolean(last), index === rows.length - 1, '난이도 고정 행');
}
assert.equal(rows.length, waveLevel(Infinity).difficulty, '최대 난이도');

const limits = value(rendering, /긴 변 ([\d,]+)화소와 짧은 변 ([\d,]+)화소에, 데스크톱은 긴 변 ([\d,]+)화소와 짧은 변 ([\d,]+)화소/u, '해상도 상한').map(text => Number(text.replaceAll(',', '')));
assert.deepEqual(limits, [...drawLimit.touch, ...drawLimit.desktop], '해상도 상한');

const [short, middle, long] = value(battle, /짧은 길은 (\d+)곳, 중간 길은 (\d+)곳, 긴 길은 (\d+)곳/u, '서울 정류장 수').map(Number);
assert.deepEqual([short, middle, long], argosPlans({ point: (x, z) => [x, z] }).plans.map(plan => plan.stops.length), '서울 정류장 수');
const [countdown] = value(battle, /작전 지도는 (\d+)초를 센다/u, '자동 투입 대기').map(Number);
const clock = operationClock(0);
assert.equal(clock.read(0), countdown, '작전 대기 시작');
assert.equal(clock.read(countdown * 1000 - 1), 1, '자동 출발 직전');
assert.equal(clock.read(countdown * 1000), 0, '자동 출발 시각');
const prd = read('../PRD.md');
assert.equal(Number(value(prd, /(\d+)초간 입력이 없으면 을지로3가/u, 'PRD 자동 출발')[0]), countdown);
const models = readdirSync(new URL('../game-mode/src/enemies/units/', import.meta.url)).filter(p => p.endsWith('.json'));
assert.equal(Number(value(prd, /(\d+)종 모형의 거리별/u, 'PRD 모형 수')[0]), models.length);
assert.equal(Number(value(battle, /(\d+)종 전체의 그림과 지오메트리/u, '시작 전 모형 수')[0]), models.length);
const library = read('../game-mode/src/audio/library.js');
const sounds = Object.values(JSON.parse(read('../game-mode/public/audio/sounds.json')).sounds);
const effects = sounds.filter(item => item.name !== 'LoFiBGM');
const [types, variants] = value(battle, /효과음 (\d+)종과 변주 (\d+)개/u, '효과음 준비 수').map(Number);
assert.equal(types, effects.length, '효과음 종류');
assert.equal(variants, new Set(effects.flatMap(item => item.files)).size, '효과음 변주 파일');
const [idle] = value(library, /const MAX_IDLE_CONTROLS = (\d+);/u, '대기 노드 수').map(Number);
assert.equal(Number(value(battle, /짧은 효과음은 동시에 (\d+)개/u, '효과음 상한')[0]), MAX_EFFECT_SOURCES);
assert.equal(Number(value(battle, /교체된 소리는 최대 (\d+)개/u, '감쇠 상한')[0]), MAX_EFFECT_SOURCES);
assert.equal(Number(value(battle, /조절 노드를 각각 (\d+)개/u, '재사용 노드 상한')[0]), idle);

const blastPercent = source => value(source, /포성 버스에서 평소의 (\d+)%/u, '음악 중 포성 음량').map(Number)[0];
const percent = blastPercent(battle);
assert.equal(blastPercent(read('../game-mode/README.md')), percent, '게임 모드 안내의 포성 음량');
const audio = read('../game-mode/src/audio/index.js');
const [gain] = value(audio, /^const BLAST_UNDER_MUSIC = ([\d.]+);$/mu, '포성 코드 음량').map(Number);
assert.equal(percent / 100, gain, '포성 음량');
console.log('시각·비행 주기·웨이브·배율·정류장·출발 시각·모형과 효과음 수·재생 상한·포성 음량을 대조했습니다.');
