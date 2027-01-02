// 안내: [서울 건물 자동 제작기](../README.md)
// 전용 모형 하나가 대신하는 건물들의 윤곽을 모은다. absorb.py가 이 글을 받아 합친 윤곽을 목록에 적는다.
// yard에 적힌 번호는 건물이 아닌 마당이나 떨어진 탑이라 지도에서만 빼고 윤곽에는 넣지 않는다.
// close는 그 줄에서 메워 이을 틈의 절반(m)이다. 적지 않으면 absorb.py의 CLOSE_M을 쓴다.
// foot이 적힌 줄은 건너뛴다. 옛 건물이 헐리고 새로 지은 건물이라 outline이 모형의 발자국(models/foot/<모형>.json)이다.
// node game-map/tools/factory/run/absorb-rings.mjs <묶음,묶음>
import { readFileSync } from 'node:fs';
import { sceneOf } from '../../battle-starts.mjs';

const links = new URL('../models/links/', import.meta.url), out = [];
for (const batch of process.argv[2].split(',')) for (const row of JSON.parse(readFileSync(new URL(batch + '.json', links)))) {
  if (row.foot || !row.hide?.length) continue;
  const here = new Map(sceneOf(row.tile).structures.buildings.map(item => [item.sourceId.replace(/:0$/u, ''), item])), found = key => here.get(key) ?? (() => { throw new Error(`${row.tile}: 건물 ${key}가 없다`); })();
  out.push({ batch, key: row.key, close: row.close, point: found(row.key).point, rings: [row.key, ...row.hide.filter(key => !row.yard?.includes(key))].map(key => found(key).ring) });
}
console.log(JSON.stringify(out));
