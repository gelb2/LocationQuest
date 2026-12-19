// 설계 22절: 명소 한 곳을 만들기 전에 revive의 inventory.json에서 그 건물의 기존 모형을 찾고, 있으면 정본·사진·광주 대조를 먼저 돌린다.
// 통과하면 그대로 쓰고(그대로), 틀린 부위만 고치고(고쳐서), 고칠 항목이 절반을 넘을 때만 새로 만든다(새로). 판정과 이유는 장부 `F/agents/inventory-verdicts.jsonl`에 적는다.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { F, OUT, WT } from './paths.mjs';
import { RUBRIC_IDS, JUDGE_ITEMS } from './schemas.mjs';

export const VERDICTS = () => join(OUT, 'inventory-verdicts.jsonl');
const norm = text => String(text ?? '').replace(/[\s()·\-_]/g, '').toLowerCase();

export function inventoryPath() {
  const candidates = [process.env.LQ_INVENTORY, join(F, 'revive/inventory.json'), join(WT, 'revive/game-map/tools/factory/revive/inventory.json')].filter(Boolean);
  return candidates.find(existsSync) ?? null;
}

/** 장부 항목의 모양을 가리지 않고 읽는다: 배열이나 {items|models|inventory:[…]}. 항목은 name|model, key|keys|buildingKey, source|from, verdict|판정을 가진다. */
export function loadInventory() {
  const path = inventoryPath();
  if (!path) return null;
  const body = JSON.parse(readFileSync(path, 'utf8'));
  const list = Array.isArray(body) ? body : body.entries ?? body.items ?? body.models ?? body.inventory ?? [];
  return { path, items: list.map(item => ({ ...item, names: [item.name, item.model, item.id].filter(Boolean), keys: [].concat(item.keys ?? item.key ?? item.buildingKey ?? item.buildingKeys ?? []), verdict: item.verdict ?? item['판정'] ?? null, photo: item.photo ?? null })) };
}

/** 이 명소의 기존 모형 항목들. 건물키가 겹치거나 이름이 같으면 같은 건물이다. */
export function findExisting(inventory, entry, where) {
  if (!inventory) return null;
  const keys = new Set([...entry.keys, where?.key, ...entry.keys.map(k => `osm/${k}`)].filter(Boolean));
  const names = new Set([entry.name, ...(entry.names?.old ?? []), entry.names?.en].filter(Boolean).map(norm));
  return inventory.items.filter(item => item.keys.some(k => keys.has(k)) || item.names.some(n => names.has(norm(n))));
}

/** 판정 결과 항목에서 고칠 부위 수를 센다. 틀린 항목 수가 전체의 절반을 넘으면 새로 만든다. */
export function verdictFrom(output) {
  const items = output.items ?? [], wrong = items.filter(i => !i.ok), total = Math.max(items.length, JUDGE_ITEMS.length);
  const identityBroken = output.sameBuilding?.ok === false;
  if (!wrong.length && !identityBroken) return { verdict: '그대로', wrong: [], total };
  const share = wrong.length / total;
  return { verdict: share > 0.5 ? '새로' : '고쳐서', wrong: wrong.map(i => i.item), total, share: Number(share.toFixed(2)) };
}

export function writeVerdict(row) {
  mkdirSync(OUT, { recursive: true });
  appendFileSync(VERDICTS(), JSON.stringify({ at: new Date().toISOString(), ...row }) + '\n');
}

export const verdictsFor = id => existsSync(VERDICTS()) ? readFileSync(VERDICTS(), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(r => r.landmark === id) : [];
export { RUBRIC_IDS };
