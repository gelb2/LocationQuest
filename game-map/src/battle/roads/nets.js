// 정본: [지도 전투](../../../../game-mode/README.md#지도-전투)
// 탱크 둘레 조각의 길을 작업 스레드에 보내 잇고, 받은 도로망을 갖는다. 길 요청의 차례와 한도를 이 파일만 안다.
import { roadIsFootpath } from '../../mapped/road-roles.js';
import { groundUnder } from '../../mapped/way-floors.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { roadNetwork } from '../road-net.js';
import { cover } from './level.js';

// 중전차는 폭 9m, 장갑차는 6m, 민간 차량의 우회로는 5m 이상 도로로 다닌다.
const widths = { heavy: 9, light: 6, civil: 5 };
// 길 요청에 이 시간(게임 시각 초) 동안 답이 없으면 작업 스레드를 새로 연다. 목적지 길 요청의 한도(road-session.js)와 같다.
const patience = 45;

/** 다리의 외곽을 감싼 상자가 길을 잇는 범위에 드는지. 긴 다리는 전차가 그 위에 있어도 외곽의 점은 모두 멀 수 있다. */
function reaches(ring, x, z) {
  let w = Infinity, n = Infinity, e = -Infinity, s = -Infinity;
  for (const [a, b] of ring) { w = Math.min(w, a); e = Math.max(e, a); n = Math.min(n, b); s = Math.max(s, b); }
  return Math.hypot(Math.max(0, w - x, x - e), Math.max(0, n - z, z - s)) < cover + 150;
}

/** `renewed(이름들)` 은 새 도로망을 받을 때마다 부른다. */
export function roadNets(world, worker, reopen, renewed) {
  const nets = {};
  let asked = 0, waiting = false, askedAt, centre, signature = '', stale = true, gathering;
  // 전차를 다른 곳에 다시 세운 횟수와 시각, 마지막 요청과 마지막 답이 몇 번째 자리의 길인지.
  let place = 0, placedAt = field.clock ?? 0, askedPlace, answered, heard;
  const receive = ({ data: { id, out } }) => {
    waiting = false;
    if (id !== asked) return;
    for (const name in out) nets[name] = roadNetwork(out[name]);
    field.networks = nets;
    field.roadsTurn = (field.roadsTurn ?? 0) + 1;
    answered = askedPlace;
    renewed(Object.keys(out));
    heard?.();
  };
  worker.onmessage = receive;
  // 작업 스레드가 오류를 내거나 답을 잃으면 다음 요청이 영영 막힌다. 길은 지상 적만 쓰므로 공중 적만 남는다.
  function restart() {
    if (reopen) worker = reopen();
    worker.onmessage = receive;
    waiting = false; stale = true;
    field.stats.roadRestarts = (field.stats.roadRestarts ?? 0) + 1;
  }
  function* gather() {
    const { x, z } = tankRoot.position, half = world.frame.half, around = [...field.tiles.values()].filter(tile => tile.houses && Math.hypot(Math.max(0, Math.abs(tile.offset[0] - x) - half), Math.max(0, Math.abs(tile.offset[1] - z) - half)) < cover);
    const now = around.map(tile => tile.id).sort().join();
    if (waiting || !around.length || !stale && now === signature && centre && Math.hypot(centre[0] - x, centre[1] - z) < 260) return;
    signature = now; centre = [x, z]; stale = false; waiting = true; askedAt = field.clock; askedPlace = place;
    const near = ([px, pz]) => Math.hypot(px - x, pz - z) < cover + 150, send = part => worker.postMessage({ part });
    // 조각 몇 개의 길과 건물을 한 번에 넘기면 베끼는 데만 15ms 걸린다. 모은 만큼씩 넘기고, 마지막에 이으라고 한다.
    for (const tile of around) {
      // 여러 프레임에 나눠 모으는 동안 전차가 멀리 옮겨지면 조각이 내려간다. 남은 조각의 길로 답을 받고 곧바로 다시 모은다.
      if (!tile.houses) { stale = true; continue; }
      const { data, offset: [ox, oz], houses, decks } = tile;
      const roads = [], bridges = [], water = [], broken = [], strips = [];
      const move = ring => ring.map(([a, b]) => [a + ox, b + oz]);
      for (const road of data.mobility.roads) if (!roadIsFootpath(road) && road.widthM >= widths.civil && road.centerlines?.length) {
        const lines = road.centerlines.map(move).flatMap(line => { const out = [[]]; for (const p of line) if (near(p)) out.at(-1).push(p); else if (out.at(-1).length) out.push([]); return out.filter(part => part.length > 1); });
        if (lines.length) roads.push({ role: road.role, widthM: road.widthM, centerlines: lines, ...road.role === 'carriageway' && { ring: move(road.ring), holes: [] } });
      }
      send({ roads });
      yield;
      for (const deck of data.mobility.bridges) if (!deck.stones && reaches(deck.ring, x - ox, z - oz)) bridges.push({ id: deck.id, deckY: deck.deckY, ring: move(deck.ring), holes: (deck.holes ?? []).map(move), widthM: deck.widthM, ...deck.endpoints && { endpoints: move(deck.endpoints) } });
      for (const { deck, strip, spans } of decks ?? []) {
        if (deck) { for (const b of spans) if (b.state !== 'intact') broken.push(b.ring); continue; }
        if (strip.foot || strip.rail || !near([spans[0]?.x ?? Infinity, spans[0]?.z ?? 0])) continue;
        // 고가는 높이를 적은 길로 따로 잇는다. 끝이 땅에 닿은 곳만 땅의 길과 만난다.
        let line = [];
        const end = () => { if (line.length > 1) strips.push({ points: line, widthM: spans[0].d, down: [line[0], line.at(-1)].map(([px, pz, y]) => Math.abs(y - field.land(px, pz)) < 1.3) }); line = []; };
        for (const b of spans) { if (b.state !== 'intact') { end(); continue; } for (const { l, r, y } of line.length ? b.rows.slice(1) : b.rows) line.push([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, y]); }
        end();
      }
      send({ bridges, broken, strips });
      yield;
      // 상판 밑의 땅 높이가 있어야 밑의 길과 상판을 나눈다.
      const grounds = [];
      for (const deck of bridges) grounds.push(yield* groundUnder(deck, field.land));
      send({ grounds });
      yield;
      for (let from = 0; from < houses.length; from += 800) {
        const buildings = [];
        for (let i = from; i < Math.min(houses.length, from + 800); i++) { const b = houses[i]; if (b.state === 'intact' && !b.over && near([b.x, b.z])) buildings.push(b.ring); }
        if (buildings.length) send({ buildings });
        yield;
      }
      for (const item of data.surface.water) if (item.role === 'surface' || item.wide) water.push(move(item.ring));
      send({ water });
      yield;
    }
    worker.postMessage({ id: ++asked, widths });
  }
  return {
    of: kind => nets[kind],
    /** 다음 차례에 둘레의 길을 다시 모은다. */
    again() { stale = true; },
    /** 전차를 다른 곳에 다시 세웠다. 새 자리의 길이 올 때까지 `ready` 가 거짓이다. */
    moved() { place++; placedAt = field.clock; },
    /** `most` 는 이번에 할 단계 수다. 한 번에 다 모으면 프레임 하나가 30ms 넘게 밀린다. */
    step(most) {
      if (!gathering && waiting && field.clock - askedAt > patience) restart();
      gathering ??= gather();
      for (; most > 0; most--) if (gathering.next().done) { gathering = undefined; return; }
    },
    gathering: () => Boolean(gathering),
    /** 요청한 답이 올 때까지 기다린다. `most` 밀리초가 지나거나 `until` 이 끊기면 그만둔다. */
    answer: (most, until) => new Promise(done => {
      if (!waiting || until?.aborted) return done();
      heard = done; setTimeout(done, most);
      until?.addEventListener('abort', done, { once: true });
    }),
    /** 받은 길을 버리고 처음 상태로 돌린다. 아직 오지 않은 답도 받지 않는다. */
    forget() {
      asked++;
      waiting = false; stale = true; signature = ''; centre = gathering = answered = heard = undefined;
      for (const name in nets) delete nets[name];
      field.networks = field.roadsTurn = undefined;
    },
    /** 지금 자리의 길을 받았는지. 답이 끝내 오지 않아도 한도가 지나면 참이다. 지상 적은 자리가 없어 빠지고 공중 적과 웨이브는 이어진다. */
    ready: () => answered === place || field.clock - placedAt > patience,
  };
}
