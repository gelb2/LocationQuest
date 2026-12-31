// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
import { eventsForView, nearest } from './list.js';

// 24칸 격자에 선으로 그린 갈래별 그림.
export const drawings = {
  festival: 'M2.5 5c6 3.4 13 3.4 19 0M5 6.2l1.8 6.3 3.4-5M10.2 7.5 12 14l1.8-6.5M13.8 7.5l3.4 5L19 6.2',
  exhibition: 'M4 7h16v12.5H4zM8.5 7 12 3l3.5 4M7 16.5l3.4-4.2 2.7 3 1.7-1.9 2.4 3.1',
  performance: 'M9 17.5V5.2l10-2.1v12.4M9 9.2l10-2.1M9 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 15.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  event: 'M4 5.5h16v15H4zM4 10h16M8.5 3v4M15.5 3v4M8 14h3M13 14h3M8 17.2h3',
  sight: 'M2.5 10c4.2-.6 7.3-2.7 9.5-6 2.2 3.3 5.3 5.4 9.5 6M5.5 10v9.5M18.5 10v9.5M3 19.5h18M9.5 19.5v-5.7h5v5.7',
  nature: 'M12 21v-5M12 3 6.5 10.3h2.7L5 16h14l-4.2-5.7h2.7z',
  culture: 'M3.5 9 12 3.5 20.5 9zM6 9v8M10 9v8M14 9v8M18 9v8M4.5 17h15M3 20.5h18',
  market: 'M4.5 4h15l1.7 5.2H2.8zM2.8 9.2a3 3 0 0 0 6.1 0 3 3 0 0 0 6.2 0 3 3 0 0 0 6.1 0M5 12.2V20h14v-7.8M10 20v-4.8h4V20',
  luggage: 'M5.5 8h13v11.5h-13zM9.5 8V4h5v4M9.5 11.3v5M14.5 11.3v5',
};

// 행사와 가 볼 곳에 따로 두는 상한. 행사가 몰린 광화문에서도 가 볼 곳이 선다.
const most = 40, squeezed = text => text.replace(/[\s·()]/gu, '');

/** 항목이 서는 마크의 번호. 같은 자리(11m 칸)의 행사끼리, 가 볼 곳끼리 마크 하나를 같이 쓴다. */
export const markOf = entry => (entry.start ? 'event ' : 'place ') + entry.at.map(value => value.toFixed(4)).join();
/** 같은 자리의 가 볼 곳은 이름이 짧은 것이 대표다. 짐 보관은 맨 뒤다. */
const plain = (a, b) => (a.kind === 'luggage') - (b.kind === 'luggage') || a.name.ko.length - b.name.ko.length;

/** 지도에 세울 마크. 고른 것, 가까운 행사, 가까운 가 볼 곳의 차례다. 마크마다 고른 항목이 앞에 온다.
 * `middle` 은 지도의 자리, `taken` 은 이미 표식이 선 구역의 장소, `chosen` 은 고른 항목의 번호다. */
export function marksAround({ events, places, taken, middle, point, day, chosen, district }) {
  const known = new Map(taken.filter(({ point: at }) => at).map(({ title, point: at }) => [squeezed(title), at]));
  const marks = [], add = (entries, tone) => {
    const spots = new Map();
    for (const { entry, at } of nearest(entries, middle, point, chosen)) {
      const id = markOf(entry), there = tone === 'place' && entry.id !== chosen && known.get(squeezed(entry.name.ko));
      if (there && Math.hypot(there[0] - at[0], there[1] - at[1]) < 1500) continue;
      const spot = spots.get(id);
      if (spot) spot.entries.push(entry); else spots.set(id, { id, tone, at, entries: [entry], on: false });
    }
    marks.push(...[...spots.values()].filter((mark, i) => i < most || mark.entries.some(({ id }) => id === chosen)));
  };
  add(eventsForView(events, day, district), 'event'); add(places, 'place');
  for (const mark of marks) {
    if (mark.tone === 'place') mark.entries.sort(plain);
    const at = mark.entries.findIndex(({ id }) => id === chosen);
    if (at < 0) continue;
    mark.on = true; mark.entries.unshift(...mark.entries.splice(at, 1));
  }
  return marks.sort((a, b) => b.on - a.on);
}
