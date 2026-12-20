// 자동기계가 만든 기종 목록. 기종마다 값 파일(JSON) 하나이고, 자동기계가 검사를 통과한 것만 이 폴더에 넣는다.
// 정본: [유닛 자동기계](../../../README.md#유닛-자동기계)
const files = import.meta.glob('./*.json', { eager: true, import: 'default' });
export const units = new Map(Object.values(files).map(spec => [spec.id, spec]));
/** 나라 코드와 기종 이름: `GER / Leopard 2A7`. */
export const labelOf = spec => `${spec.country} / ${spec.name}`;
/** 게임의 네 종류가 지금 쓰는 기종. */
const fleet = { heavy: 'usa-m1a2-sepv3', light: 'usa-stryker', air: 'usa-ah-64e', jet: 'kor-kf-21' };
export const specOf = kind => units.get(fleet[kind]);
