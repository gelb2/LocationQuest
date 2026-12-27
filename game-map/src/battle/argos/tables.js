// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-문구)
// 규칙 파일(rules.json)에서 만든 표. 장소, 방송의 묶음, 단계의 조건, 장의 번호다.
import rules from './rules.json' with { type: 'json' };
import { epsg5186 } from '../../mapped/tile-index.js';

export const places = new Map(rules.places.map(node => [node.id, node]));
export const sillim = 'sillim_dong', park = 'han_river_park', [euljiro, hongdae] = rules.places.map(node => node.id);
export const sillimCenter = places.get(sillim).coords;
const projected = ({ lng, lat }) => epsg5186(lng, lat);
const [sillimEast, sillimNorth] = projected(sillimCenter);
export const reconTargets = rules.places.filter(node => node.tier === 'PASS_THROUGH').map(node => {
  const [east, north] = projected(node.coords);
  return { node, distance: (east - sillimEast) ** 2 + (north - sillimNorth) ** 2 };
}).sort((a, b) => b.distance - a.distance).map(({ node }) => node);
export const districts = new Set(rules.empty.districts);
const { news, stages } = rules;
const linked = rules.linked.map(item => item.id);
export const [stage1, stage2, stage3] = stages.map(item => item.id);
// 작전마다 한 번, 조건을 넘는 순간에만 나오는 단계 방송.
export const milestones = stages.filter(item => item.perOperation);
export const washington = 'NEWS_INTRO_WASHINGTON';
export const broadcasts = new Set([...linked, ...news.map(item => item.id), ...stages.map(item => item.id)]);
// 묶음에 다른 문구가 있으면 장소·단계 방송과 시작 뉴스는 다음 회차와 다음 전투에 다시 나온다. 진행률 뉴스는 새 길을 받을 때마다 모두 다시 나온다.
export const returning = [...linked, ...stages.filter(item => !item.perOperation).map(item => item.id)];
export const opening = news.map(item => item.id), alongRoute = news.filter(item => item.atProgress !== undefined).map(item => item.id);
export const returnChapters = [9, 10, 11], reconChapters = [5, 6, 7];
