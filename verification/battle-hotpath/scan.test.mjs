// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectSource, probeSource } from './scan.mjs';
import { classify } from './policy.mjs';

const probe = (code, file = 'game-map/src/battle/new-weapon.js') =>
  inspectSource(file, code).filter(row => classify(row) === '위반').map(row => row.op);

test('직접 생성과 별칭·복제·그래프 연결 변경은 함수 이름에 상관없이 막는다', () => {
  const code = `
    import { Vector3 as Position } from 'three';
    import * as Model from 'three';
    const { Euler: Angle } = Model;
    const add = scene.add.bind(scene);
    export function fire() {
      new THREE.Mesh();
      new Position(); new Model['Group'](); new Angle();
      shot?.clone(); world.scene.add(shot); scene['remove'](shot);
      other.add(shot); other.remove(shot); add(shot); shot.removeFromParent();
    }
  `;
  assert.deepEqual(probe(code), ['new','new','new','new','clone','add','remove','add','remove','add','removeFromParent']);
  assert.deepEqual(probe('function init(){return () => new THREE.Group()}'), ['new']);
});

test('AS-03 불꽃은 기체 조립 때만 만들고 시점 갱신 중에는 새로 만들지 않는다', () => {
  const file = 'game-map/src/battle/as03-flame-card.js';
  const code = `
    export function makeAS03FlameCard() {
      const geometry = new THREE.BufferGeometry();
      function update() { return new THREE.BufferGeometry(); }
      function project() { return new THREE.Vector3(); }
      return { geometry, update, project };
    }
  `;
  assert.deepEqual(probe(code, file), ['new', 'new']);
});

test('커밋 검사는 초기화 안의 후속 프레임과 예약 콜백도 막는다', () => {
  const code = `function createBattle() {
    const mesh = new THREE.Mesh();
    function update() { updateScene.add(mesh); }
    requestAnimationFrame(() => new THREE.Matrix4());
    setTimeout(() => mesh.clone(), 100);
    return { tick() { mesh.removeFromParent(); } };
  }`;
  assert.deepEqual(probe(code, 'game-map/src/battle/index.js'), ['add','new','clone','removeFromParent']);
});

test('저장소에 쓰는 별칭·인덱스와 오디오 장치 생성·종료를 막는다', () => {
  const code = `function onHit() {
    const store = window.localStorage, AC = window.AudioContext || window.webkitAudioContext;
    localStorage.setItem('a', '1'); store.removeItem('b');
    sessionStorage.clear(); store['c'] = '2'; delete store.key;
    new AC(); ctx.close(); new webkitAudioContext(); indexedDB.open('shot');
  }`;
  assert.deepEqual(probe(code), ['setItem','removeItem','clear','store','store','context','close','context','reference']);
});

test('같은 파일의 등록과 전투 중 추가를 구별한다', () => {
  const code = `
    function createProjectilePool() {
      scene.add(new THREE.Group());
      return { fire() { scene.add(new THREE.Group()); }, dispose() { scene.remove(bullet); } };
    }
  `;
  assert.deepEqual(probe(code, 'game-mode/src/weapons/projectile-pool.js'), ['add','new']);
});

test('계측 코드는 중첩된 연산을 한 번씩 기록하고 원래 반환값을 보존한다', () => {
  const code = "return new THREE.Vector3().clone()";
  const hits = [];
  const run = new Function('THREE', 'globalThis', probeSource('shot.js', code));
  assert.equal(run({Vector3: class { clone() { return 7; } }}, {__lqAllocation(location, op) { hits.push(op); }}), 7);
  assert.deepEqual(hits.sort(), ['clone','new']);
});

test('탭의 진입 기록은 페이지를 열 때 한 번 쓰고 가져올 때 한 번 지운다', () => {
  const file = 'game-map/src/shared/entry-pass.js';
  const code = `
    function issue(page) { page.sessionStorage.setItem(key, value); }
    function take(page) { page.sessionStorage.removeItem(key); }
  `;
  assert.deepEqual(probe(code, file), []);
  assert.deepEqual(probe(code), ['setItem', 'removeItem']);
  assert.deepEqual(probe(code.replaceAll('sessionStorage', 'localStorage'), file), ['setItem', 'removeItem']);
  assert.deepEqual(probe(code.replace('issue', 'update').replace('take', 'frame'), file), ['setItem', 'removeItem']);
  assert.deepEqual(probe(code.replace('setItem', 'removeItem'), file), ['removeItem']);
});

test('페이지 수명 정리 Set 등록은 허용하되 같은 파일의 장면 추가는 막는다', () => {
  const file = 'game-map/src/shared/page-entry.js';
  const code = `
    export function pageLifetime() {
      const cleanups = new Set();
      cleanups.add(() => {});
      scene.add(mesh);
    }
  `;
  assert.deepEqual(probe(code, file), ['add']);
});
