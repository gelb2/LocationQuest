// 안내: [서울 건물 자동 제작기](../README.md)
// 명소 묶음의 목록(models/links/<묶음>.json)을 나가 있는 건물 설정에 잇는다. 구역 전체를 다시 발행하지 않고 목록에 적힌 건물만 바꾼다.
//   type  : 나가 있는 공용 모형의 종류와 간판을 바꾼다(landmarks/faith.mjs retype).
//           from이 null이면 모형이 없는 건물에 공용 모형을 새로 세우고(landmarks/shared-model.mjs), type이 null이면 명소를 잘못 이은 건물에서 공용 모형을 뗀다.
//   model : 전용 모형(models/json/<이름>.json)으로 바꾼다. settings가 있으면 그 설정을 덮어쓴다.
//   hide  : 그 모형이 함께 대신하는 옆 건물들. 옆 건물은 지도에서 빠지고, 대표 건물의 윤곽은 absorb.py가 적은 outline(합친 윤곽)이 된다.
//   yard  : hide 가운데 건물이 아닌 마당. 지도에서만 빼고 합친 윤곽에는 넣지 않는다.
//   foot  : 옛 건물이 헐리고 새로 지은 건물. outline이 합친 윤곽이 아니라 모형의 발자국(models/foot/<모형>.json)이라 absorb.py가 바꾸지 않는다.
// node game-map/tools/factory/run/link-models.mjs [묶음,묶음] [--dry]
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { checkSettings } from '../../../../src/shared/buildings/contract.mjs';
import { sceneOf } from '../../battle-starts.mjs';
import { retype } from '../landmarks/faith.mjs';
import { sharedModel } from '../landmarks/shared-model.mjs';
import { canonical, hash12 } from '../verify/io.mjs';

const here = new URL('.', import.meta.url).pathname, read = file => JSON.parse(readFileSync(file)), unzip = file => JSON.parse(gunzipSync(readFileSync(file)));

/** 목록 한 줄이 가리키는 모형 글. 모형을 떼는 줄은 null이다. 공용 모형은 나가 있는 것에서 종류와 간판만 바꾸거나, 모형이 없는 건물에는 made()로 새로 만든다. */
export function modelText(row, standing, guided, made) {
  if (row.model) {
    const text = guided(row.model), made = JSON.parse(text);
    if (made.building !== row.key) throw new Error(`${row.model}: 모형의 건물 ${made.building}이 목록의 ${row.key}와 다르다`);
    return text;
  }
  const from = standing?.ops?.find(op => op.id === 'landmark')?.args.type;
  if (row.type === null) {
    if (standing && from !== row.from) throw new Error(`${row.key}: 나가 있는 모형이 ${from}인데 목록에는 ${row.from}이다`);
    return null;
  }
  if (row.from === null) {
    if (!standing) return JSON.stringify(made());
    if (from !== row.type || standing.landmark !== row.landmark) throw new Error(`${row.key}: 새로 세울 자리에 다른 모형(${standing.landmark}, ${from})이 서 있다`);
    return JSON.stringify(standing);
  }
  if (from === undefined) throw new Error(`${row.key}: 바꿀 공용 모형이 없다`);
  if (from !== row.from && from !== row.type) throw new Error(`${row.key}: 나가 있는 모형이 ${from}인데 목록에는 ${row.from}이다`);
  return JSON.stringify(retype(standing, row));
}

/** 건물 한 채의 새 설정. 이름을 걸지 않는 모형에는 옛 간판도 남기지 않고, 지도 코드의 옛 손모형을 가리키던 keep 표시는 뗀다. */
export function linked({ keep, model, ...settings }, row, hash) {
  const outline = row.outline && { facts: { ...settings.facts, ...row.settings?.facts, outline: row.outline } };
  return { ...settings, ...(row.args?.name === '' ? { signs: [] } : {}), ...row.settings, ...outline, ...(hash && { model: { id: 'parts:' + hash } }) };
}

/** 모형 하나에 들어간 옆 건물의 설정. */
export const absorbed = row => ({ v: 1, part: row.key });

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [names] = process.argv.slice(2).filter(text => !text.startsWith('--')), dry = process.argv.includes('--dry');
  const links = join(here, '../models/links'), out = join(here, '../../../public/cities/seoul/buildings'), currentFile = join(out, 'current.json'), current = read(currentFile);
  const rows = (names?.split(',') ?? readdirSync(links).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5))).flatMap(name => read(join(links, name + '.json')));
  const tiles = Map.groupBy(rows, row => row.tile), keys = new Set(rows.map(row => row.key));
  if (keys.size !== rows.length) throw new Error('한 건물이 두 목록에 있다: ' + rows.filter((row, i) => rows.findIndex(other => other.key === row.key) !== i).map(row => row.key).join(', '));
  const file = (folder, name) => join(out, folder, name + '.json.gz'), changed = [];
  for (const [id, mine] of tiles) {
    const now = file('tiles', `${id}-${current.tiles[id]}`), body = unzip(now), before = canonical(body);
    let ring;
    for (const row of mine) {
      const settings = body.buildings[row.key];
      if (!settings) throw new Error(`${id}: 건물 ${row.key}가 없다`);
      const standing = settings.model && unzip(file('models', settings.model.id.slice(6))), text = modelText(row, standing, name => readFileSync(join(here, '../models/json', name + '.json'), 'utf8'), () => {
        ring ??= new Map(sceneOf(id).structures.buildings.map(item => [item.sourceId.replace(/:0$/u, ''), item.ring]));
        return sharedModel({ ...row, ring: ring.get(row.key), settings });
      }), hash = text === null ? undefined : hash12(text);
      const next = linked(settings, row, hash), check = checkSettings(next);
      if (!check.ok) throw new Error(`${row.key}: 설정 형식 오류 ${JSON.stringify(check)}`);
      if (row.hide?.length && !row.outline) throw new Error(`${row.key}: 옆 건물과 합친 윤곽이 없다. run/absorb.py를 먼저 돌린다`);
      for (const other of row.hide ?? []) {
        if (keys.has(other)) throw new Error(`${row.key}: 숨길 건물 ${other}에도 모형을 이었다`);
        if (!body.buildings[other]) throw new Error(`${id}: 숨길 건물 ${other}가 없다`);
        body.buildings[other] = absorbed(row);
      }
      if (canonical(next) === canonical(settings)) continue;
      changed.push(row); body.buildings[row.key] = next;
      if (!dry && hash && !existsSync(file('models', hash))) writeFileSync(file('models', hash), gzipSync(text, { level: 9 }));
    }
    const text = canonical(body);
    if (dry || text === before) continue;
    rmSync(now); current.tiles[id] = hash12(text); writeFileSync(file('tiles', `${id}-${current.tiles[id]}`), gzipSync(text, { level: 9 }));
  }
  let unused = [];
  if (!dry && changed.length) {
    current.revision++; writeFileSync(currentFile, JSON.stringify(current));
    const used = new Set(Object.entries(current.tiles).flatMap(([id, hash]) => Object.values(unzip(file('tiles', `${id}-${hash}`)).buildings).flatMap(({ model }) => model ? [model.id.slice(6) + '.json.gz'] : [])));
    unused = readdirSync(join(out, 'models')).filter(name => name.endsWith('.json.gz') && !used.has(name));
    for (const name of unused) rmSync(join(out, 'models', name));
  }
  console.log(JSON.stringify({ 목록: rows.length, 바뀐건물: changed.length, 조각: new Set(changed.map(row => row.tile)).size, 지운모형: unused.length, 판: current.revision }));
}
