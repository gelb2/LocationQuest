// 밀어서 무너뜨리는 데 걸리는 시간. 기준은 부피(바닥 면적 × 높이)다.
const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, p, i) => sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0)) / 2;
/** 이 부피(㎥)보다 작은 건물은 닿자마자 깨진다. 바닥 130㎡ 두 층 집이 이 크기다. */
export const smallVolume = 900;
/** 초. 부피가 두 배면 1.37배 오래 버티고, 가장 길어도 9초다. */
export const holdOf = (area, height) => area * height < smallVolume ? 0 : Math.min(9, (area * height / smallVolume) ** .45);
export const holdOfBuilding = ({ ring, holes = [], heightM }) => holdOf(areaOf(ring) - holes.reduce((sum, hole) => sum + areaOf(hole), 0), heightM);
