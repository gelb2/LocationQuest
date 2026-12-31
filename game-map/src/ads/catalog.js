// 정본: [광고주와 자리 나누기](../../../SKY-ADS-CANON.md#광고주와-자리-나누기)
// 광고주 넷과 자리마다 누구의 광고를 거는지 정하는 규칙. 외부 광고망은 부르지 않는다. THREE 없는 계산이다.

/** 광고주. 차례가 광고주 번호다. 일반 광고는 이 번호로 배열의 층을, 아르고스는 전용 묶음을 읽는다. `far`는 그림의 평균 색이고 멀리서 판을 대신하는 상자에 쓴다. `name`과 `url`은 그림과 함께 받은 ad.json의 값이다. */
export const advertisers = Object.freeze([
  { id: 'sass', far: '#7a494b', name: 'S∆SS Studio', url: 'https://sass.studio' },
  { id: 'dusk', far: '#8a737c', name: 'Dusk Sortie', url: 'https://sassstudio.itch.io/dusksortie' },
  { id: 'shura', far: '#595043', name: '폐법당(廢法堂) · Shura Shrine', url: 'https://shurahall.com/' },
  { id: 'argos', far: '#9f9e9f', name: 'ARGOS', url: 'https://locationquest.rainmaker8492.workers.dev' },
].map(Object.freeze));

// 일반 그림과 Gemini 그림은 파일과 규격이 다르다. 광고주 순번은 두 묶음이 함께 쓴다.
export const sheetAdvertisers = Object.freeze(advertisers.filter(ad => ad.id !== 'argos'));

/** 비행선 옆면 판(m). */
export const airshipPanel = [39, 15];
/** 견인 플래카드: 130×43피트 배너(39.6×13.2m, 3:1). 가로 화면에서 노출이 세어지는 크기다. */
export const bannerPanel = [39.6, 13.2];

/** 이 거리(m) 안의 자리끼리 같은 광고주를 피한다. 조각 한 변은 960m다. */
export const apart = 160;
const tileSpan = 960;

/**
 * 자리를 파일에 적힌 차례대로 넘기면 광고주 번호를 돌려준다. 같은 파일이면 늘 같은 답이 나온다.
 * `apart`m 안에 걸린 같은 광고주까지의 거리가 가장 먼 광고주를 고른다. 둘레에 없는 광고주가 여럿이면 그 `group`에 적게 건 쪽이다.
 * 먼저 건 자리의 가장 가까운 이웃이 될 때는 그 자리의 광고주를 뺀다. 여러 벽을 감싼 전광판의 조각은 한 광고주가 쓴다.
 */
export function adTurns(count = advertisers.length) {
  const cells = new Map(), wrapped = new Map(), used = new Map(), least = new Float64Array(count), close = [];
  return ({ tile, at: [ax, , az], source, share }, group) => {
    if (share && wrapped.has(source)) return wrapped.get(source);
    const [column, row] = tile.split('_').map(Number), x = column * tileSpan + ax, z = row * tileSpan + az, cx = Math.floor(x / apart), cz = Math.floor(z / apart);
    if (!used.has(group)) used.set(group, new Uint32Array(count));
    const hung = used.get(group), here = { x, z, who: 0, next: apart * apart };
    least.fill(Infinity);
    close.length = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const site of cells.get(`${cx + a} ${cz + b}`) ?? []) {
      const away = (site.x - x) ** 2 + (site.z - z) ** 2;
      if (away >= apart * apart) continue;
      if (away < least[site.who]) least[site.who] = away;
      if (away < here.next) here.next = away;
      if (away < site.next) { site.next = away; close.push(site); }
    }
    // 새 이웃이 된 자리와 같은 광고주는 다른 광고주가 남아 있는 한 고르지 않는다.
    for (const { who } of close) if (least[who] >= 0) least[who] = -1 / least[who];
    let best = 0;
    for (let who = 1; who < count; who++) if (least[who] > least[best] || least[who] === least[best] && hung[who] < hung[best]) best = who;
    hung[best]++;
    here.who = best;
    const key = `${cx} ${cz}`, list = cells.get(key);
    if (list) list.push(here); else cells.set(key, [here]);
    if (share) wrapped.set(source, best);
    return best;
  };
}
