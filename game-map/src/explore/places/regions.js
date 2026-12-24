// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { regionViews } from '../../mapped/city.js';
import { regionList } from '../../mapped/region-list.js';

/** 지도의 제목과 구역 목록. 지금 구역과 펼칠 목록, 카메라가 보는 동네 이름을 들고 있다. 서울은 이름난 곳과 구를 따로 싣고, 지금 구역이 든 목록을 편다. */
export function regionTitle({ city, region, chrome, stage, host, heading, pick }) {
  const views = regionViews(city), home = () => views.find(view => view.regions.includes(region));
  let listed = home(), areaNow;
  function show() {
    const list = regionList(listed.regions, region.id, pick);
    if (chrome) {
      const before = chrome.picker.querySelector('.region-list');
      if (before) before.replaceWith(list);
      else chrome.picker.append(list);
      chrome.name.textContent = region.title;
    } else stage.querySelector('.stage-title h1').replaceChildren(list);
    if (!listed.regions.includes(region)) { list.call(region.title); area(region.title); }
    showViews();
    stage.setAttribute('aria-label', region.title + ' 게임 지도');
    document.title = region.title + ' 게임 지도 · LocationQuest';
    heading.textContent = region.title;
    // 배경음이 이 이름으로 물소리와 거리 소리를 고른다(sound/ambience.js).
    host.dataset.region = region.id;
  }
  /** 제목 아래에서 펼칠 목록을 고르는 단추. 누르면 그 목록이 열리고, 구역을 고르기 전에는 지도를 옮기지 않는다. */
  function showViews() {
    if (views.length < 2) return;
    const title = chrome?.picker ?? stage.querySelector('.stage-title');
    let keys = title.querySelector('.region-views');
    if (!keys) {
      keys = document.createElement('div'); keys.className = 'region-views'; keys.setAttribute('role', 'group'); keys.setAttribute('aria-label', '구역 목록');
      keys.append(...views.map(view => {
        const key = document.createElement('button');
        key.type = 'button'; key.textContent = view.title; key.dataset.view = view.id;
        key.addEventListener('click', () => {
          const name = areaNow;
          listed = view; show();
          if (name) area(name);
          const list = title.querySelector('.region-list');
          list.focus(); list.open(true);
        });
        return key;
      }));
      title.append(keys);
    }
    for (const key of keys.children) key.setAttribute('aria-pressed', String(key.dataset.view === listed.id));
  }
  /** 조각 지도에서는 제목에 카메라 아래의 동네 이름을 적는다. 목록과 장소는 지금 구역의 것이다. */
  function area(name) {
    if (chrome) { if (chrome.name.textContent !== name) chrome.name.textContent = name; return; }
    areaNow = name;
    stage.querySelector('.stage-title .region-list')?.call(name);
  }
  return {
    get region() { return region; },
    show,
    /** 카메라가 다른 동네로 넘어갔을 때만 바꾼다. */
    look(name) { if (chrome || areaNow !== name) area(name); },
    /** 지도에서 옮긴 구역. 펼친 목록은 그대로 둔다. */
    move(next) { region = next; show(); },
    /** 지도를 열기 전에 미션이 정한 구역. */
    settle(next) { region = next; listed = home(); show(); },
  };
}
