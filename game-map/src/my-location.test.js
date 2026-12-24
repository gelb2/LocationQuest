// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면)
import assert from 'node:assert/strict';
import test from 'node:test';
import { myLocation } from './mapped/my-location.js';

function stand() {
  const calls = [], watches = new Map();
  let next = 1;
  const geolocation = {
    watchPosition(found, failed) { watches.set(next, { found, failed }); return next++; },
    clearWatch(id) { calls.push('clear ' + id); watches.delete(id); },
  };
  const place = myLocation({
    geolocation,
    found: (coords, first) => { calls.push(['found', coords.latitude, first]); return true; },
    off: () => calls.push('off'), press: on => calls.push('press ' + on), tell: text => calls.push(text),
  });
  return { calls, watches, place, take: () => calls.splice(0), now: () => [...watches.values()][0] };
}

test('켜진 내 위치를 다시 누르면 위치 받기를 멈추고 표시를 지운다', () => {
  const { place, take, now, watches } = stand();
  place.toggle();
  assert.deepEqual(take(), ['press true', '내 위치를 찾는 중입니다.']);
  now().found({ coords: { latitude: 37.5 } });
  now().found({ coords: { latitude: 37.6 } });
  assert.deepEqual(take(), [['found', 37.5, true], ['found', 37.6, false]]);
  const late = now();
  place.toggle();
  assert.deepEqual(take(), ['clear 1', 'press false', 'off', '내 위치 표시를 껐습니다.']);
  assert.equal(watches.size, 0);
  late.found({ coords: { latitude: 37.7 } });
  late.failed({ code: 3 });
  assert.deepEqual(take(), [], '끈 뒤에 늦게 온 위치는 쓰지 않는다');
  place.toggle();
  now().found({ coords: { latitude: 37.8 } });
  assert.deepEqual(take(), ['press true', '내 위치를 찾는 중입니다.', ['found', 37.8, true]]);
});

test('권한을 막은 것과 신호를 받지 못한 것을 다르게 알린다', () => {
  const { place, take, now } = stand();
  place.toggle(); take();
  now().failed({ code: 1 });
  assert.deepEqual(take(), ['clear 1', 'press false', 'off', '위치 권한이 꺼져 있습니다. 브라우저 설정에서 이 사이트의 위치를 허용하고 다시 누르세요.']);
  for (const code of [2, 3]) {
    place.toggle(); take();
    now().failed({ code });
    now().failed({ code });
    assert.deepEqual(take(), ['위치 신호를 받지 못했습니다. 신호가 잡히면 표시합니다.'], '한 번만 알리고 계속 찾는다');
    now().found({ coords: { latitude: 37.5 } });
    now().failed({ code });
    assert.deepEqual(take(), [['found', 37.5, true]], '자리를 표시한 뒤의 끊김은 알리지 않는다');
    place.toggle(); take();
  }
});

test('위치 기능이 없는 브라우저에서는 켜지 않는다', () => {
  const calls = [];
  myLocation({ geolocation: undefined, press: on => calls.push(on), tell: text => calls.push(text) }).toggle();
  assert.deepEqual(calls, ['이 브라우저에서는 위치를 볼 수 없습니다.']);
});

test('내 위치 문구는 네 언어에 있다', async () => {
  const { messages } = await import('./mapped/my-location.js');
  for (const tongue of ['en', 'ja', 'de']) {
    const { ui } = await import(`./battle/copy/${tongue}.js`);
    for (const text of messages) assert.ok(ui[text] && ui[text] !== text, tongue + ' ' + text);
  }
});
