// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 플레이어를 펴고 접는 일과 곡 목록을 펴고 접는 일. 영상은 보이는 동안에만 튼다.
import { boxOf, screenHeight } from '../../landscape.js';
import { keep } from './keep.js';
import { OPEN } from './values.js';

/** 휴대전화에서 영상 칸(200px)이 들어가는 화면 높이와 상자 너비, 곡 목록 두 줄까지 함께 들어가는 화면 높이. */
const VIDEO_TALL = 344, VIDEO_WIDE = 204, LIST_TALL = 357;

/** `filming` 은 지금 곡에 영상 칸이 있는지 답한다. */
export function playerFold({ dock, key, space, list, title }, { inBattle, filming, shelf, player, place, signal }) {
  function unfold(on) {
    list.hidden = !on; title.setAttribute('aria-expanded', String(on));
    // 전투와 낮은 화면에는 목록과 영상 칸이 함께 들어가지 않는다. 목록을 펴는 동안에는 영상을 멈춘다.
    if (on && filming() && (inBattle() || screenHeight() < LIST_TALL)) { player.stop(); dock.dataset.covered = ''; }
    else { delete dock.dataset.covered; if (!on) player.showVideo(); }
    place.settle();
    // 낮은 화면에서는 목록이 다 펴지지 않는다.
    if (on) shelf.reveal();
  }
  const open = on => {
    if (!on && filming() && (player.wants || dock.dataset.playing === 'true')) player.stop();
    dock.hidden = !on; key.setAttribute('aria-expanded', String(on));
    // 전투의 자리 상자는 편 동안에만 있다.
    space?.toggleAttribute('data-open', on);
    if (on) { place.placed(); player.showVideo(); if (player.resuming || matchMedia('(pointer: coarse)').matches) player.prepare(); }
  };
  /** 휴대전화 전투에 영상 칸이 들어갈 자리가 없는가. */
  const cramped = () => filming() && document.body.dataset?.device === 'phone'
    && (screenHeight() < VIDEO_TALL || (inBattle() && boxOf(space).width < VIDEO_WIDE));
  key.addEventListener('click', () => { open(dock.hidden); keep.set(OPEN, dock.hidden ? '0' : '1'); });
  addEventListener('resize', () => { if (!dock.hidden) place.placed(); }, { signal });
  return {
    open, unfold,
    /** 처음 모습: 지난번에 고른 대로, 고른 적이 없으면 넓은 화면에서만 편다. */
    begin(collapsed) { const saved = keep.get(OPEN); open(!collapsed && !cramped() && (saved ? saved === '1' : matchMedia('(min-width: 768px) and (pointer: fine)').matches)); },
    /** 전투를 시작하면 재생기를 전투 화면에 맞춘다. */
    follow(moved) {
      if (!space) return;
      const changed = new MutationObserver(() => {
        moved(); place.unplace(); if (dock.hidden) return; if (cramped()) return open(false); place.placed();
      });
      changed.observe(document.body, { attributes: true, attributeFilter: ['data-battle'] });
      signal?.addEventListener('abort', () => changed.disconnect(), { once: true });
    },
  };
}
