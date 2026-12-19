// 파일 규칙(설계서 1.0): UTF-8, 키 순서 고정, 줄바꿈 없음, 시각과 이름이 없는 gzip, 해시는 풀린 내용의 SHA-256 앞 12자.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

export const hash12 = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value ?? null);
}

export function readJson(path) {
  const data = readFileSync(path);
  return JSON.parse((path.endsWith('.gz') ? gunzipSync(data) : data).toString('utf8'));
}
export const readIfExists = path => (existsSync(path) ? readJson(path) : null);

function pack(raw) {
  const gz = gzipSync(raw, { level: 9 });
  gz.fill(0, 4, 8); gz[8] = 2; gz[9] = 255;
  return gz;
}

/** JSON을 쓰고 풀린 내용의 해시를 돌려준다. 임시 파일을 거쳐 바꾼다. */
export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const raw = Buffer.from(canonical(value), 'utf8'), temp = `${path}.${process.pid}.part`;
  writeFileSync(temp, path.endsWith('.gz') ? pack(raw) : raw);
  renameSync(temp, path);
  return hash12(raw);
}
export const fileHash = path => (existsSync(path) ? hash12((path.endsWith('.gz') ? gunzipSync : x => x)(readFileSync(path))) : null);
