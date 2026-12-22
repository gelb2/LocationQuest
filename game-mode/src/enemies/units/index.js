// 자동기계가 만든 기종 목록. 기종마다 값 파일(JSON) 하나이고, 자동기계가 검사를 통과한 것만 이 폴더에 넣는다.
// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도)
const files = import.meta.glob('./*.json', { eager: true, import: 'default' });
export const units = new Map(Object.values(files).map(spec => [spec.id, spec]));
/** 나라 코드와 기종 이름: `GER / Leopard 2A7`. */
export const labelOf = spec => `${spec.country} / ${spec.name}`;
/** 실물 외형을 맞춘 지상 기종과 지도에서 쓰는 공중 기종. */
const ids = {
  heavy: ['usa-m1a2-sepv3', 'chn-type-99a', 'fra-leclerc', 'gbr-challenger-2', 'ger-leopard-2a7', 'jpn-type-10', 'kor-k2', 'rus-t-90m'],
  light: ['usa-stryker', 'fra-vbci', 'ger-boxer', 'rus-btr-82a', 'kor-k21', 'gbr-warrior', 'jpn-type-96', 'chn-zbl-08'],
  air: ['usa-ah-64e', 'gbr-ah-64e', 'rus-ka-52', 'kor-lah', 'jpn-ah-1s', 'chn-z-10', 'fra-tiger-had', 'ger-tiger-uht'],
  jet: ['kor-kf-21', 'usa-f-22', 'jpn-f-2', 'chn-j-20', 'rus-su-57', 'gbr-typhoon', 'fra-rafale', 'ger-tornado-ids'],
};
export const fleet = Object.fromEntries(Object.entries(ids).map(([kind, list]) => [kind, list.map(id => units.get(id))]));
/** 게임에 세우는 크기. 모형은 실물 치수로 짓고, 세울 때 폭·길이·높이에 같은 값을 곱한다. */
export const flyingSize = { air: 1.1, jet: .9 };
export const specOf = kind => fleet[kind][0];
