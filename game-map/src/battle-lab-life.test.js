// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import test from 'node:test';
import { loadGame } from './battle-game.fixture.mjs';

const { mode, done, closeEnemySession } = await loadGame('?battle&seed=7');
test.after(closeEnemySession);

const frames = new Set();
let asked = 0;
globalThis.requestAnimationFrame = () => { frames.add(++asked); return asked; };
globalThis.cancelAnimationFrame = id => { frames.delete(id); };
const { openLab, toggleLab } = await mode('ui/lab.js');
const { late } = await mode('late.js');
const { audio } = await mode('audio/index.js');
const { mixChanges } = await mode('audio/mix.js');
done();
audio.lib.ensureAll = async () => {};

test('시험실은 불러오기만 해서는 아무것도 돌리지 않고, 닫거나 거두면 프레임과 알림을 남기지 않는다', t => {
  assert.equal(asked, 0);
  assert.equal(late.closeLab, undefined);

  const signals = [], removed = [], appended = [], create = document.createElement;
  const listen = window.addEventListener, mixListen = mixChanges.addEventListener;
  window.addEventListener = (type, run, options) => { if (type === 'keydown') signals.push(options?.signal); };
  mixChanges.addEventListener = (type, run, options) => { signals.push(options?.signal); };
  document.createElement = tag => {
    const made = create(tag), classes = new Set();
    made.classList = {
      contains: name => classes.has(name),
      toggle: (name, on = !classes.has(name)) => { if (on) classes.add(name); else classes.delete(name); return on; },
    };
    made.remove = () => removed.push(made);
    appended.push(made);
    return made;
  };
  t.after(() => { document.createElement = create; window.addEventListener = listen; mixChanges.addEventListener = mixListen; });

  for (let round = 1; round <= 2; round++) {
    signals.length = removed.length = 0;
    const before = asked, teardown = openLab();
    const lab = appended.findLast(element => element.id === 'lab');
    assert.equal(asked, before, '창을 열기 전에는 프레임을 예약하지 않는다');

    toggleLab(true);
    assert.equal(frames.size, 1);
    toggleLab(true);
    assert.equal(frames.size, 1, '다시 열어도 반복은 하나다');
    late.closeLab();
    assert.equal(lab.classList.contains('open'), false);
    assert.equal(frames.size, 0);

    toggleLab(true);
    teardown();
    assert.equal(frames.size, 0);
    assert.equal(signals.length, 3, '키 하나와 음량 두 개');
    assert.ok(signals.every(signal => signal?.aborted));
    assert.equal(removed.length, 2, '시험실 창과 여는 단추');
    assert.equal(late.closeLab, undefined);
  }
});
