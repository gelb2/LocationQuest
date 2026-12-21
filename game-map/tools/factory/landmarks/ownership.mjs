// 명단의 keys는 검색 후보 목록이다. 모형과 연결 기록이 같은 건물과 명소를 가리킬 때만 후보를 한 건물로 좁힌다.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inZone } from './zone-items.mjs';

const defaults = fileURLToPath(new URL('../models/json/', import.meta.url));
export const buildingKey = key => /^(gis_buildings\/\d{14}|osm\/(way|relation)\/\d+|ngii\/[A-Za-z0-9_-]+)$/u.test(key);
export const modelIds = model => model.landmarks ?? [model.landmark];
export function landmarkOwners(path, guided = defaults) {
  const byKey = new Map(), owners = new Map(), hash = createHash('sha256');
  if (!existsSync(path)) return { byKey, owners, hash: null, items: 0 };
  const load = (file, label) => {
    const text = readFileSync(file, 'utf8');
    hash.update(label).update('\0').update(text).update('\0');
    return JSON.parse(text);
  };
  const raw = load(path, 'list'), list = Array.isArray(raw) ? raw : raw.items ?? raw.landmarks ?? Object.values(raw);
  const items = new Map(list.map(item => [item.id, item])), root = join(dirname(path), 'models');
  const assign = (id, key) => {
    // 한 단지 안의 여러 동은 각각의 모형이 있다.
    if (!owners.has(id)) owners.set(id, new Set());
    owners.get(id).add(key);
  };
  if (existsSync(guided)) for (const file of readdirSync(guided).sort().filter(name => name.endsWith('.json'))) {
    const model = load(join(guided, file), 'guided/' + file);
    if (buildingKey(model.building) && model.ops?.length)
      for (const id of modelIds(model)) if (items.has(id)) assign(id, model.building);
  }
  if (existsSync(root)) for (const file of readdirSync(root).sort().filter(name => /^links-[a-z0-9-]+\.json$/u.test(name))) {
    const links = load(join(root, file), file);
    if (file !== 'links-' + links.zone + '.json') throw new Error('연결 장부의 구역이 다르다 ' + file);
    const mine = inZone(links.zone), rejected = new Set([...links.lost, ...links.wrong].map(row => row.id));
    for (const row of links.made) {
      if (!buildingKey(row.key)) continue;
      const name = join(links.zone, row.key.replaceAll('/', '_') + '.json'), source = join(root, name);
      if (!existsSync(source)) continue;
      const model = load(source, name);
      if (model.building !== row.key || !model.ops?.length) continue;
      for (const id of row.landmarks) {
        const item = items.get(id);
        if (item && mine(item) && !rejected.has(id) && modelIds(model).includes(id)) assign(id, row.key);
      }
    }
  }
  // 연결이 끊어져도 명소 의무를 없애지 않는다. 일반 장소보다 건물 명소의 검사를 우선한다.
  const required = item => ['building', 'gate'].includes(item.kind);
  for (const item of list) {
    const keys = owners.get(item.id) ?? item.keys ?? [];
    for (const key of keys) {
      if (!buildingKey(key)) continue;
      const prior = byKey.get(key);
      if (!prior || (required(item) && !required(prior))) {
        const { id, name, kind, zone } = item;
        byKey.set(key, { id, name, class: item.class, kind, zone });
      }
    }
  }
  return { byKey, owners, hash: hash.digest('hex').slice(0, 12), items: list.length };
}
