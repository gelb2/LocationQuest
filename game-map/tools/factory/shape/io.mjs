// 파일 규칙(설계서 1.0): UTF-8, 키 순서 고정, 줄바꿈 없음, 시각과 이름이 없는 gzip, 해시는 풀린 내용의 SHA-256 앞 12자.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { canonicalJson } from './shared.mjs';

export const hash12 = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 12);

export function readJson(path) {
  const data = readFileSync(path);
  const raw = path.endsWith('.gz') ? gunzipSync(data) : data;
  return JSON.parse(raw.toString('utf8'));
}

/** 풀린 내용의 해시. 파일이 없으면 null. */
export function fileHash(path) {
  if (!existsSync(path)) return null;
  const data = readFileSync(path);
  return hash12(path.endsWith('.gz') ? gunzipSync(data) : data);
}

// 헤더의 시각(4바이트)·XFL·OS를 고정해 어느 맥에서 만들어도 같은 바이트가 되게 한다.
function pack(raw) {
  const gz = gzipSync(raw, { level: 9 });
  gz.fill(0, 4, 8);
  gz[8] = 2;
  gz[9] = 255;
  return gz;
}

/** JSON을 쓰고 풀린 내용의 해시를 돌려준다. 임시 파일을 거쳐 바꿔 끊겨도 반쪽 파일이 남지 않는다. */
export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const raw = Buffer.from(canonicalJson(value), 'utf8');
  const temp = `${path}.${process.pid}.part`;
  writeFileSync(temp, path.endsWith('.gz') ? pack(raw) : raw);
  renameSync(temp, path);
  return hash12(raw);
}
