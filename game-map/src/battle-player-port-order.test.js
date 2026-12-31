// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 번들러가 청크를 나누며 player-start 보다 hull·modules·guns 를 먼저 평가해도 장면 연결과 상태 등록이 빠지지 않는다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { configurePlayerScene, onPlayerSceneReady, playerScene } from '../../game-mode/src/tank/scene-port.js';
import { configurePlayerState, define, publish } from '../../game-mode/src/tank/state-port.js';

test('장면·상태 포트가 나중에 연결돼도 앞선 등록을 순서대로 반영한다', () => {
  const attached = [], ready = [], published = {}, defined = {};
  const tank = { name: 'tank' }, pad = { name: 'pad' };
  playerScene.attach(tank);
  playerScene.attach(pad);
  onPlayerSceneReady(scene => ready.push(scene.tag));
  publish('steeringPolicy', 'policy');
  define('hatchAngle', { get: () => 1, enumerable: true });

  configurePlayerScene({ tag: 'live', attach: object => attached.push(object), detach() {}, panelEnabled: () => false });
  configurePlayerState({
    motion: {}, view: {}, controls: {}, targeting: {}, timing: {},
    publish(key, value) { published[key] = value; },
    define(key, descriptor) { Object.defineProperty(defined, key, descriptor); },
  });

  assert.deepEqual(attached, [tank, pad]);
  assert.deepEqual(ready, ['live']);
  assert.equal(published.steeringPolicy, 'policy');
  assert.equal(defined.hatchAngle, 1);
});
