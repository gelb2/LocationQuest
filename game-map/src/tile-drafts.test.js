// 정본: [웹 구조](../../WEB-ARCHITECTURE-CANON.md)
// 편집기가 건물을 바꿔 그리는 동안 옛 조각이 그대로 서 있고, 다 지은 새 조각과 한 번에 바뀌는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { tileDrafts } from './world-real/tile-drafts.js';

function open({ builds = 9 } = {}) {
  const did = [], said = [];
  let made = 0;
  const tiles = new Map([['6_6', { id: '6_6', name: '옛 조각' }]]), stands = () => tiles.get('6_6');
  const slots = [{ name: '자리', tile: stands() }];
  stands().slot = slots[0];
  const drafts = tileDrafts({
    tiles, slots, newSlot: () => ({ name: '여벌', tile: null }), held: key => key === '집' ? stands() : undefined,
    build(id, slot) { if (made >= builds) return false; const tile = { id, name: '새 조각 ' + ++made, state: 'fetching', backstage: [], slot, entries: drafts.of(id), use: { list: () => [{ key: '집', name: tile.name }] } }; did.push('짓기 ' + tile.name); slot.tile = tile; return tile; },
    ready: tile => tile.state === 'whole',
    close(tile) { did.push('걷음 ' + tile.name); drafts.left(tile); tile.slot.tile = null; if (stands() === tile) tiles.delete(tile.id); },
    shown(tile) { did.push('보임 ' + tile.name); },
  });
  drafts.onDrawn((key, seq, use) => said.push([seq, use?.name ?? null]));
  return { drafts, tiles, slots, did, said, stands, half: () => drafts.making.get('6_6') };
}

test('새 조각이 다 설 때까지 옛 조각이 서 있고, 다 선 장에 한 번 바뀐다', () => {
  const { drafts, did, said, stands, half } = open();
  assert.equal(drafts.redraw('없음', {}, 1), false);
  assert.equal(drafts.redraw('집', { floors: 9 }, 2), true);
  half().state = 'built';
  drafts.step();
  assert.deepEqual([stands().name, said], ['옛 조각', []]);
  half().state = 'whole';
  drafts.step(); drafts.step();
  assert.deepEqual([did, said, drafts.making.size], [['짓기 새 조각 1', '걷음 옛 조각', '보임 새 조각 1'], [[2, '새 조각 1']], 0]);
});

test('짓는 동안 온 바꾸기는 버리지 않고 마지막 하나를 이어서 짓는다', () => {
  const { drafts, did, said, half } = open();
  for (const [floors, seq] of [[9, 1], [3, 2], [5, 3]]) assert.equal(drafts.redraw('집', { floors }, seq), true);
  half().state = 'whole'; drafts.step();
  assert.deepEqual(half().entries, { 집: { floors: 5 } });
  half().state = 'whole'; drafts.step();
  assert.deepEqual([did, said], [['짓기 새 조각 1', '걷음 옛 조각', '보임 새 조각 1', '짓기 새 조각 2', '걷음 새 조각 1', '보임 새 조각 2'], [[1, '새 조각 1'], [3, '새 조각 2']]]);
  drafts.redraw('집', null, 4);
  assert.equal(drafts.of('6_6'), undefined);
});

test('여벌 자리는 처음 바꿀 때 하나만 만들고, 세울 때마다 옛 조각의 자리와 맞바꾼다', () => {
  const { drafts, slots, half } = open();
  assert.deepEqual([slots.length, drafts.spares.length], [1, 0]);
  const names = [];
  for (let seq = 1; seq <= 3; seq++) {
    drafts.redraw('집', { floors: seq }, seq);
    half().state = 'whole'; drafts.step();
    names.push([slots, drafts.spares].map(list => list.map(({ name, tile }) => name + (tile ? ' ' + tile.name : ' 빔')).join()));
  }
  assert.deepEqual(names, [['여벌 새 조각 1', '자리 빔'], ['자리 새 조각 2', '여벌 빔'], ['여벌 새 조각 3', '자리 빔']]);
});

test('짓지 못하면 옛 조각을 두고 마지막에 온 바꾸기의 실패를 알린다', () => {
  const { drafts, did, said, stands, half } = open();
  drafts.redraw('집', { floors: 9 }, 1); drafts.redraw('집', { floors: 3 }, 2);
  half().state = 'failed'; drafts.step(); drafts.step();
  assert.deepEqual([did, said, stands().name], [['짓기 새 조각 1', '걷음 새 조각 1'], [[2, null]], '옛 조각']);
  const full = open({ builds: 0 });
  full.drafts.redraw('집', { floors: 9 }, 7);
  assert.deepEqual([full.said, full.drafts.making.size], [[[7, null]], 0]);
});

test('옛 조각이 떠나면 짓던 것도 버리고, 다시 지으라고 하면 화면 밖에서 처음부터 짓는다', () => {
  const { drafts, did, said, stands } = open();
  assert.equal(drafts.again('6_6'), false);
  drafts.redraw('집', { floors: 9 }, 1);
  assert.equal(drafts.again('6_6'), true);
  drafts.left(stands());
  assert.deepEqual([did, said, drafts.making.size], [['짓기 새 조각 1', '걷음 새 조각 1', '짓기 새 조각 2', '걷음 새 조각 2'], [[1, null]], 0]);
});

test('화면 밖 조각의 일은 자리에 선 뒤에 하고, 서 있는 조각의 일은 바로 한다', () => {
  const { drafts, did, tiles, stands, half } = open();
  assert.equal([...drafts.everyTile()].length, 1);
  drafts.redraw('집', { floors: 9 }, 1);
  assert.deepEqual([...drafts.everyTile()].map(({ name }) => name), ['옛 조각', '새 조각 1']);
  const tile = half();
  drafts.onStage(tile, () => did.push('소품 ' + tiles.get('6_6').name));
  drafts.onStage(stands(), () => did.push('바로'));
  tile.state = 'whole'; drafts.step();
  drafts.onStage(tile, () => did.push('이제 바로'));
  assert.deepEqual(did, ['짓기 새 조각 1', '바로', '걷음 옛 조각', '소품 새 조각 1', '보임 새 조각 1', '이제 바로']);
});
