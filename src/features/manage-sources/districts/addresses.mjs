// 정본: [장소의 자리](../../../../SOURCE-PIPELINE-CANON.md#장소의-자리)
// 관광 자료에는 좌표가 없다. address_book.py가 만든 주소록에서 주소와 이름으로 자리를 찾는다.
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/** 주소만으로 자리를 정할 수 있는 필지의 넓이(㎡). 이보다 넓으면 필지 안 어디인지 몰라 이름까지 맞아야 한다. */
const widest = 30_000;
/** 주소로는 못 찾고 지도에 다른 이름으로 적힌 곳. */
const called = { 도봉산: '도봉산자운봉', '서울 석촌동 고분군': '석촌동고분군', '용마산 스카이워크 전망대': '용마산스카이워크', '백악(북악)산 (서울 한양도성)': '북악산', '매헌시민의 숲': '양재시민의숲', 배봉산근린공원: '배봉산', '초안산근린공원 맨발 황톳길': '초안산근린공원', '망우산 사색의 길': '망우산',
  '마포대교 바람의 길 & 서울색공원': '서울색공원', '월드컵공원 반려견놀이터': '반려견놀이터', 김포공항관광정보센터: '김포국제공항국제선청사', '한강플플': '자벌레', 한강이야기전시관: '자벌레', 골든블루마리나: '세빛섬', '세빛섬 튜브스터': '세빛섬', '홍대입구역 물품보관소': '홍대입구역5번출구', '용왕산 스카이워크': '용왕산',
  잠실대교: '잠실대교', '성균관 명륜당': '명륜당', '광화문역 물품보관소': '광화문광장', '광화문광장 해치마당 (Haechi Madang)': '광화문광장', '삼성역 물품보관소': '삼성역', 관악산: '관악산' };
const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111_000, (a.lon - b.lon) * 88_000);
export const bare = name => name.replace(/\([^)]*\)|[^0-9A-Za-z가-힣]/gu, '').toLowerCase();

/** 도로명 주소와 지번 주소에서 구, 길과 번호, 동과 번지를 읽는다. */
export function partsOf(...said) {
  const text = said.filter(Boolean).join(' / ').replace(/\s+/gu, ' '), gu = /(?:^|\s)([가-힣]{1,4}구)(?=\s)/u.exec(text)?.[1];
  const roads = [...text.matchAll(/(?<=^|\s)([가-힣\d]+(?:로|길))\s*(?:지하\s*)?(\d+)(?:-(\d+))?(?![\d가-힣])/gu)].map(([, road, main, sub]) => ({ road, main: Number(main), sub: Number(sub ?? 0) }));
  const lots = [...text.matchAll(/(?<=^|[\s(])([가-힣]+\d*(?:동|가)|[가-힣]+로(?:\d가)?)\s*(산)?\s*(\d+)(?:-(\d+))?/gu)].map(([, dong, hill, main, sub]) => ({ dong, tail: (hill ? '2' : '1') + main.padStart(4, '0') + (sub ?? '0').padStart(4, '0') }));
  return { gu, roads, lots, dongs: [...text.matchAll(/[가-힣]+\d*(?:동|가|로)(?=[\s,)/]|$)/gu)].map(([dong]) => dong), buildings: [...text.matchAll(/\(([^)]*)\)/gu)].flatMap(([, inside]) => inside.split(',')).map(name => name.trim()).filter(name => name && !/^\d+(?:,\d+)*호선$|(?:동|가|로)\d*가?$|^\d/u.test(name)) };
}

/** 주소록이 없으면 undefined. 그때는 앞서 찾은 자리만 쓴다. */
export function openBook(file) {
  if (!existsSync(file)) return undefined;
  const db = new DatabaseSync(file, { readOnly: true }), q = {
    parcel: db.prepare('SELECT lat, lon, area FROM parcels WHERE pnu = ?'), dong: db.prepare('SELECT code, lat, lon FROM dongs WHERE gu = ? AND dong = ?'),
    road: db.prepare('SELECT pnu FROM roads WHERE gu = ? AND road = ? AND main = ? AND sub = ?'), name: db.prepare('SELECT lat, lon, span, kind FROM names WHERE name = ? ORDER BY span DESC'),
    like: db.prepare(`SELECT name, lat, lon, span, kind FROM names WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ? AND instr(name, ?) AND substr(name, 1, 1) <> '@' ORDER BY length(name), span DESC`) };
  const wild = new Set(['natural', 'tourism', 'historic', 'leisure', 'waterway']), side = /(?:앞|옆|점|로|길|출구|거리|교차로|병원|의원|아파트|식당|김밥|역)$/u;
  const dongOf = (gu, dong) => q.dong.get(gu, dong) ?? q.dong.get(gu, dong.replace(/동(?=\d가$)/u, ''));
  /** 이름, 도로명 주소, 지번 주소로 찾은 자리. 확실하지 않으면 undefined. */
  function find(name, street, lot) {
    const { gu, roads, lots, dongs, buildings } = partsOf(street, lot);
    if (!gu) return undefined;
    name = name.trim();
    const byRoad = roads.flatMap(({ road, main, sub }) => q.road.get(gu, road, main, sub)?.pnu ?? []), byLot = lots.flatMap(({ dong, tail }) => { const found = dongOf(gu, dong); return found ? found.code + tail : []; });
    const [road, lotted] = [byRoad, byLot].map(list => list.map(pnu => q.parcel.get(pnu)).find(Boolean)), parcel = road ?? lotted, dong = dongs.map(one => dongOf(gu, one)).find(found => found?.lat);
    const centre = parcel ?? dong;
    if (!centre) {
      const [first, ...rest] = called[name] ? q.name.all(bare(called[name])) : [];
      return first && rest.every(spot => metres(spot, first) < 1000) ? { at: [first.lat, first.lon], by: 'name' } : undefined;
    }
    // 필지의 크기만큼 떨어질 수 있다. 번지가 없는 산과 길은 동의 가운데에서 3km까지 본다.
    const reach = parcel && !called[name] ? 150 + Math.sqrt(parcel.area) : 5000;
    const wanted = [called[name] ?? name, name.replace(/\s*(?:물품\s*보관[소함]|일대|주변|야경|캠퍼스)\s*$/u, ''), ...buildings].map(bare).filter(one => one.length > 1);
    for (const one of new Set(wanted)) {
      const near = q.name.all(one).filter(spot => (parcel || called[name] || spot.span > 100 || wild.has(spot.kind)) && metres(spot, centre) < reach + spot.span / 2);
      if (near.length) return { at: [near[0].lat, near[0].lon], by: 'name' };
    }
    // 도로명과 지번이 서로 먼 자리를 가리키면 어느 쪽이 맞는지 모른다.
    if (road && lotted && metres(road, lotted) > 300 + Math.sqrt(Math.max(road.area, lotted.area))) return undefined;
    if (parcel?.area <= widest) return { at: [parcel.lat, parcel.lon], by: road ? 'road' : 'lot' };
    for (const { road: way, main, sub } of parcel ? roads : []) {
      const near = q.name.all(`@${way} ${main}${sub ? '-' + sub : ''}`).find(spot => metres(spot, centre) < reach);
      if (near) return { at: [near.lat, near.lon], by: 'address' };
    }
    // 넓은 필지 안에서 이름을 품은 시설. 예: 어린이대공원 → 서울어린이대공원
    for (const one of new Set(wanted.filter(name => name.length > 3))) {
      const near = parcel && q.like.all(centre.lat - reach / 111_000, centre.lat + reach / 111_000, centre.lon - reach / 88_000, centre.lon + reach / 88_000, one).find(spot => spot.name.length <= one.length + 4 && !side.test(spot.name));
      if (near) return { at: [near.lat, near.lon], by: 'name' };
    }
    return undefined;
  }
  return { find, close: () => db.close() };
}
