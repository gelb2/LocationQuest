// 정본: [그리는 조건](../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 탐색(draw-explore.js)과 전투(draw-battle.js)가 함께 쓰는 종류의 이름과 지도의 칸. 바뀌는 자리와 끝은 두 파일이 따로 적는다.

/** 지도를 가르는 칸(m). 칸은 지도를 지을 때 한 번 만들어 두 모드가 함께 쓴다. `cell` 은 소품의 칸, `boxCell` 은 먼 상자의 칸이다. */
export const grid = Object.freeze({ cell: 64, boxCell: 240 });

/** 자세한 모형에서 바로 임포스터로 가는 종류의 세 칸. 끝을 비우면 임포스터 자리에서 끝난다. */
export const until = (metres, end = metres) => ({ lod: { m: [metres] }, impostor: { m: metres }, end: { m: end } });

/** 종류마다 사람이 읽는 이름과 오클루전을 견주는 단위. 표의 줄은 이 차례다. */
export const drawKinds = Object.freeze({
  enemy: { label: '적', unit: '한 기' },
  wreck: { label: '잔해와 떨어진 포탑', unit: '한 기' },
  escort: { label: '호위전차', unit: '한 기' },
  as03: { label: '정밀공습 기체', unit: '한 기' },
  container: { label: '강하 컨테이너', unit: '한 기' },
  missile: { label: '순항 미사일 몸체', unit: '하나' },
  player: { label: '내 전차', unit: '가린 건물을 옅게 함' },

  wall: { label: '건물 벽', unit: '32m 칸' },
  roof: { label: '건물 지붕', unit: '32m 칸' },
  ruin: { label: '무너진 벽', unit: '한 채' },
  trim: { label: '벽과 가게의 장식', unit: '64m 칸' },
  landmark: { label: '명소와 전용 모형', unit: '한 채' },
  gate: { label: '성문', unit: '한 채' },
  parkPiece: { label: '공원과 시설의 작은 모형', unit: '64m 칸' },

  wallGuard: { label: '창 난간', unit: '건물 칸' },
  wallFrame: { label: '창틀', unit: '건물 칸' },
  wallRail: { label: '벽 난간', unit: '건물 칸' },
  wallHood: { label: '차양과 띠', unit: '건물 칸' },
  wallUnit: { label: '벽 실외기', unit: '건물 칸' },
  wallPipe: { label: '벽의 관', unit: '건물 칸' },
  roofRoom: { label: '옥상 계단실과 탑', unit: '건물 칸' },
  roofPiece: { label: '옥상 실외기, 물탱크, 난간', unit: '건물 칸' },
  roofFan: { label: '옥상 환풍기', unit: '건물 칸' },
  sign: { label: '간판과 광고판', unit: '건물 칸' },
  airship: { label: '하늘 광고의 비행선과 비행기', unit: '한 기' },

  parkedCar: { label: '세운 차', unit: '64m 칸' },
  crushedCar: { label: '부서진 차', unit: '한 대' },
  movingCar: { label: '달리는 차', unit: '한 대' },
  busStop: { label: '정류장', unit: '64m 칸' },
  lamp: { label: '가로등, 전신주, 신호등', unit: '64m 칸' },
  fallenLamp: { label: '넘어진 가로등과 신호등', unit: '64m 칸' },
  fence: { label: '담장', unit: '64m 칸' },
  streetPiece: { label: '소화전, 벤치, 배전함, 강가 돌', unit: '64m 칸' },
  sleeper: { label: '침목', unit: '64m 칸' },
  wire: { label: '전선', unit: '64m 칸' },

  bridge: { label: '다리, 고가, 육교', unit: '구간' },
  rail: { label: '철길', unit: '구간' },
  deck: { label: '무너지는 다리 상판', unit: '구간' },
  ground: { label: '땅과 도로', unit: '32m 칸' },
  water: { label: '물', unit: '64m 칸' },
  ridge: { label: '먼 능선', unit: '방위 16칸' },
  mark: { label: '길 안내선, 장소 빛, 조준 고리', unit: '하나' },
  tree: { label: '나무', unit: '64m 칸' },
  felledTree: { label: '쓰러진 나무', unit: '64m 칸' },
  grass: { label: '잔디', unit: '64m 칸' },
  bird: { label: '새', unit: '한 무리' },
  jet: { label: '분수 물줄기', unit: '분수 하나' },
  train: { label: '전동차', unit: '한 편성의 한 칸' },
  boat: { label: '유람선', unit: '한 척' },

  blast: { label: '폭발, 연기, 불꽃, 먼지, 파편, 탄', unit: '폭발 하나' },
  crack: { label: '바닥과 벽의 균열', unit: '64m 칸' },
  rod: { label: '신의 지팡이', unit: '하나' },
  salvo: { label: '순항 미사일의 불꽃과 연기', unit: '하나' },
  splash: { label: '물보라', unit: '하나' },
  sky: { label: '하늘', unit: '불투명한 것 뒤에 그려 깊이로 가림' },
});
