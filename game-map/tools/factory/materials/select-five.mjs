// 서울의 실제 일반 건물 다섯 채(용도·연대가 다른 것)를 지도 자료에서 골라 five.json에 쓴다.
//   node game-map/tools/factory/materials/select-five.mjs [지도 자료 폴더]
// 기본 폴더는 이 저장소의 game-map/public/cities/seoul/data, 없으면 본 체크아웃의 것이다.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const candidates = [process.argv[2], join(here, '../../../public/cities/seoul/data'), process.env.FACTORY_PUBLIC_DATA && join(process.env.FACTORY_PUBLIC_DATA, 'cities/seoul/data')].filter(Boolean);
const base = candidates.find(existsSync);
const picks = [
  ['A', 'samseong', 'gis_buildings/11680000127110:0', '1978 단독주택 벽돌 1층, 맞배지붕'],
  ['B', 'hongdae', 'gis_buildings/11440000024120:0', '1991 제2종근린생활시설 5층, 타일 외벽 + 상가'],
  ['C', 'jongno', 'gis_buildings/11110000195870:0', '1970 제1종근린생활시설 7층, 모자이크 타일(5.2 규칙 13)'],
  ['D', 'gangnam', 'gis_buildings/11680000023220:0', '2004 업무시설 14층, 유리 커튼월'],
  ['E', 'samseong', 'gis_buildings/11680000170540:0', '2009 업무시설 5층 철골, 금속 패널'],
];
const out = {};
for (const [key, region, id, note] of picks) {
  const dir = join(base, region), file = readdirSync(dir).find(f => f.startsWith('structures'));
  const item = JSON.parse(readFileSync(join(dir, file), 'utf8')).data.buildings.find(b => b.id === id);
  if (!item) throw new Error(id + ' 없음');
  out[key] = { region, note, item };
}
writeFileSync(join(here, 'five.json'), JSON.stringify(out, null, 1));
console.log('five.json', Object.entries(out).map(([k, v]) => `${k} ${v.item.id} ${v.item.use} ${v.item.year} ${v.item.floors}층 ${v.item.heightM}m 윤곽 ${v.item.ring.length - 1}점`).join('\n'));
