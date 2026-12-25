import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transitAudio } from './battle/transit-audio.js';

test('도하·무전 다섯 항목의 각 세 변형이 두 브라우저용 형식을 갖춘다', () => {
  const root = new URL('../../game-mode/public/audio/', import.meta.url);
  const { sounds } = JSON.parse(readFileSync(new URL('sounds.json', root)));
  for (const name of ['WaterEnter', 'WaterWade', 'WaterExit', 'RadioSquelch_open', 'RadioSquelch_close']) {
    const sound = sounds[name];
    assert.equal(sound.name, name);
    assert.equal(sound.files.length, 3);
    assert.deepEqual(sound.loop, name === 'WaterWade' ? { start: 0, end: 4 } : null);
    for (const [i, files] of sound.files.entries()) {
      for (const ext of ['ogg', 'm4a']) {
        assert.equal(files[ext], 'sfx/' + name + '_v' + (i + 1) + '.' + ext);
        const data = readFileSync(new URL(files[ext], root));
        assert.equal(ext === 'ogg' ? data.toString('ascii', 0, 4) : data.toString('ascii', 4, 8), ext === 'ogg' ? 'OggS' : 'ftyp');
      }
    }
  }
});

test('도하는 한 번에 한 소리만 반복하고 일시 정지·이탈·종료 때 멎는다', () => {
  const events = [];
  const sound = transitAudio({
    play(name) { events.push(name); return true; },
    loop(name) { events.push(name); return { stop: () => events.push('stop') }; },
  });
  sound.step(false); sound.step(true); sound.step(true); sound.step(true);
  sound.pause(); sound.pause(); sound.step(true); sound.step(false); sound.step(false);
  sound.step(true); sound.stop(); sound.stop(); sound.step(false);
  assert.deepEqual(events, ['WaterEnter', 'WaterWade', 'stop', 'WaterWade', 'stop', 'WaterExit', 'WaterEnter', 'WaterWade', 'stop']);
});

test('무전 시작음을 아직 못 읽었으면 같은 방송에서만 재시도한다', () => {
  let ready = false;
  const played = [];
  const sound = transitAudio({ play(name) { if (ready) played.push(name); return ready; } });
  sound.radio(true); sound.step(false); ready = true; sound.step(false); sound.step(false); sound.radio(false);
  ready = false; sound.radio(true); sound.radio(false); ready = true; sound.step(false);
  assert.deepEqual(played, ['RadioSquelch_open', 'RadioSquelch_close']);
});

test('호위전차가 물에 들고 날 때 그 자리에서 우리 전차와 같은 파일의 소리를 한 번 낸다', () => {
  const played = [], sound = transitAudio({ play(name, { at }) { played.push([name, at.x]); return true; } });
  sound.splash(true, { x: 3 }); sound.splash(false, { x: 9 });
  assert.deepEqual(played, [['WaterEnter', 3], ['WaterExit', 9]]);
});

test('거둬진 도하 반복음은 물에 있는 동안 다시 건다', () => {
  const loops = [];
  const transit = transitAudio({
    play: () => true,
    loop() { let gone = false; const handle = { stop: () => { gone = true; }, ended: () => gone }; loops.push(handle); return handle; },
  });
  transit.step(true); transit.step(true);
  assert.equal(loops.length, 1);
  loops[0].stop(); // 소리 장치를 새로 만들며 거둔 상태
  transit.step(true); transit.step(true);
  assert.equal(loops.length, 2);
});
