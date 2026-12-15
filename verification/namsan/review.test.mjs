import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { review, views } from './review.mjs';

function example() {
  const digest = 'a'.repeat(64);
  const context = { digest, pictures: [['id', { name: '기념관', sha256: 'b'.repeat(64) }]], landmarks: ['tower'], image: x => {
    assert.ok(x);
    return x;
  } };
  const camera = [0, 1, 2, 3, 4, 5, 30];
  const row = key => ({ pass: true, camera, beforeCamera: [...camera], reference: '실물 사진', observed: '유리 외벽 열두 칸',
    before: key + '-old', after: key + '-new', plan: key + '-plan', referenceImage: key + '-source' });
  const runs = () => [0, 1, 2, 3].map(i => ({ scene: i % 2 ? digest : 'f'.repeat(64), profile: [390, 844, 3, 4],
    openMs: 3500, gzipBytes: 2900000, initialP95: 16.7, settledP95: 16.7 }));
  const proof = { scene: digest, reviewer: '검토 담당자', views: Object.fromEntries(views.map(k => [k, row(k)])),
    places: { id: { ...row('id'), picture: 'b'.repeat(64), visible: true, readable: true,
      errors: [], subject: '기념관', sourceId: 'osm/way/1' } },
    models: { tower: row('tower') }, mobile: { overview: runs(), tower: runs() } };
  return { context, proof };
}

test('같은 판본의 실물 대조와 전후 교대 측정', () => {
  const { proof, context } = example();
  review(proof, context);
});
for (const [reason, edit] of Object.entries({
  '이전 판본': p => p.scene = '0'.repeat(64),
  '장소 그림만 존재': p => delete p.places.id.observed,
  '그림 교체': p => p.places.id.picture = 'a'.repeat(64),
  '다른 장소': p => p.places.id.subject = '다른 장소',
  '촬영 오류': p => p.places.id.errors = ['WebGL'],
  '대조 이미지 재사용': p => p.models.tower.after = p.models.tower.before,
  '구도 변경': p => p.views.forest.beforeCamera[0]++,
  '도로 평면도 누락': p => delete p.views.roads.plan,
  '그림자 미달': p => p.views.shadows.pass = false,
  '누락된 건축물': p => delete p.models.tower,
  '측정 횟수 부족': p => p.mobile.tower.pop(),
  '성능 미달': p => p.mobile.overview[3].initialP95 = 16.8,
  '용량 초과': p => p.mobile.tower[1].gzipBytes++,
  '열리는 시간 초과': p => p.mobile.overview[1].openMs++,
  '잘못된 측정': p => p.mobile.tower[1].settledP95 = null,
})) test(reason + ' 차단', () => {
  const { proof, context } = example();
  edit(proof);
  assert.throws(() => review(proof, context));
});

test('운영 빌드는 검사값과 지도 저장소 판본이 모두 일치해야 한다', () => {
  const run = (edition, receipt, ...args) => spawnSync(process.execPath, ['game-map/check-production.mjs', ...args],
    { encoding: 'utf8', env: { ...process.env, VERCEL_ENV: 'production', LQ_MAP_EDITION: edition, LQ_NAMSAN_CHECK: receipt } });
  const id = 'abcdef123456';
  const receipt = run('', '', 'fingerprint', id).stdout.trim();
  assert.match(receipt, /^[a-f0-9]{64}$/);
  assert.equal(run(id, receipt).status, 0);
  assert.notEqual(run(id, '').status, 0);
  assert.notEqual(run('123456abcdef', receipt).status, 0);
});

test('남산교회입구 맞은편 정류장의 그림과 표지판을 구분한다', async () => {
  const { checkArrival } = await import('./arrivals.mjs');
  const { default: pins } = await import('./arrivals.json', { with: { type: 'json' } });
  const id = 'bus/03513';
  const [sha256, latitude, longitude, name, kind] = pins[id];
  const picture = { sha256, latitude, longitude, name, kind };
  const subject = { name: '남산교회입구', kind, number: '03513' };
  checkArrival(id, picture, subject, [subject]);
  assert.throws(() => checkArrival(id, { ...picture, sha256: pins['bus/03589'][0] }, subject, [subject]), /연결 변경/);
  assert.throws(() => checkArrival(id, picture, subject, [{ ...subject, number: '03589' }]), /촬영 기록/);
  assert.throws(() => checkArrival(id, picture, subject, [subject, subject]), /중복/);
});

test('촬영 결과에서 같은 이름의 반대편 번호와 카메라 대체 화면을 거부한다', async () => {
  const { checkCaptured } = await import('./arrivals.mjs');
  const row = { picture: 'seoul-bus-03513.webp', name: '남산교회입구 정류장', kind: '버스정류장',
    subject: { name: '남산교회입구', kind: '버스정류장', number: '03589' }, errors: [] };
  assert.throws(() => checkCaptured([row]), /촬영 대상 변경/);
  assert.throws(() => checkCaptured([{ ...row, subject: null }]), /촬영 대상 누락/);
  assert.throws(() => checkCaptured([]), /촬영 지점 변경/);
});
