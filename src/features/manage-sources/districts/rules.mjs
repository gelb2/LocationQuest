// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 수집을 판정하는 규칙. 다시 시도할 때, 없어진 글, 급감, 같은 내용인지를 여기서만 정한다.
import { createHash } from 'node:crypto';

/** 목록은 이 쪽까지 읽는다. */
export const mostPages = 20;
const waits = [30_000, 120_000], half = 0.5;
/** 연결 시간 초과가 이만큼 이어지면 그날 그 누리집을 멈춘다. */
export const mostSilent = 3;

/** 실패한 뒤 다시 할 시각. 세 번째 실패와 다시 해도 같은 실패는 null이고 사람이 본다. */
export const retryAt = (failures, transient, now, random = Math.random) =>
  transient && failures <= waits.length ? now + Math.floor(waits[failures - 1] * (1 + 0.2 * random())) : null;

const silent = new Set(['UND_ERR_CONNECT_TIMEOUT', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT']);
const slow = new Set(['TimeoutError', 'AbortError', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);
/** 던져진 오류를 결과로 바꾼다. */
export function failureOf(error) {
  const codes = [];
  for (let at = error; at && codes.length < 16; at = at.cause) codes.push(at.code, at.name);
  if (codes.some(code => silent.has(code))) return { outcome: 'connect_timeout', code: codes.find(code => silent.has(code)), failed: '연결 시간 초과', transient: true };
  if (codes.some(code => slow.has(code))) return { outcome: 'read_timeout', code: codes.find(code => slow.has(code)), failed: '응답 없음', transient: true };
  return { outcome: 'unknown_error', code: codes.find(Boolean), failed: String(error.cause?.message ?? error.message ?? error).slice(0, 300), transient: true };
}
export const statusFailure = status => ({ outcome: 'http_error', code: 'HTTP_' + status, status, failed: 'HTTP ' + status, transient: status === 408 || status === 429 || status >= 500 });

/** 안 보인 글. 그 원천을 끝까지 읽은 실행에서만 세고, 두 번 이어지면 없어진 것이다. */
export function decideMissing({ complete, seen, missed }) {
  if (seen) return { missed: 0, gone: false };
  return complete ? { missed: missed + 1, gone: missed + 1 >= 2 } : { missed, gone: missed >= 2 };
}

/** 목록이 갑자기 비거나 줄었으면 그 까닭. `empty`는 비어도 되는 목록이다. */
export function anomaly({ before, count, empty = false }) {
  if (!count) return empty ? null : before ? `직전 ${before}건에서 0건으로 줄어듦` : '목록이 비었거나 모양이 바뀜';
  return before >= 10 && count < Math.floor(before * half) ? `직전 ${before}건에서 ${count}건으로 급감` : null;
}

// 볼 때마다 달라지는 조회수, 추천수, 남은 날을 내용으로 치지 않는다.
const restless = /(?:조회\s*수?|읽음|추천\s*수?|좋아요|스크랩|hits?|views?)\s*[:：]?\s*\d[\d,]*(?:\s*회)?|D\s*-\s*(?:\d+|day)|\d+\s*일\s*(?:남음|전)/giu;
const calm = value => typeof value === 'string' ? value.replace(/(?<=^|\s)(?:NEW|N|새\s?글)(?=\s|$)/gu, ' ').replace(restless, ' ').replace(/\s+/gu, ' ').trim() : value;
/** 내용의 지문. 목록 글은 홀로 선 숫자(글 순서, 조회수)와 주소도 뺀다. */
export const printOf = (data, list = false) => createHash('sha256').update(JSON.stringify(Object.entries(data).filter(([key, value]) => value !== undefined && !(list && key === 'address')).sort(([a], [b]) => a < b ? -1 : 1)
  .map(([key, value]) => [key, list && key === 'text' ? calm(value).replace(/\s\d[\d,]*(?=\s|$)/gu, '') : calm(value)]))).digest('hex');

const korea = 9 * 3_600_000, dayMs = 86_400_000;
export const koreanDay = now => new Date(now + korea).toISOString().slice(0, 10);
/** 지금보다 앞선 마지막 예정 시각. `weekday`가 있으면 그 요일만 본다(일요일이 0). */
export function lastDue(now, { hour, minute = 0, weekday }) {
  let at = Date.parse(koreanDay(now) + 'T00:00:00Z') - korea + (hour * 60 + minute) * 60_000;
  if (at > now) at -= dayMs;
  while (weekday !== undefined && new Date(at + korea).getUTCDay() !== weekday) at -= dayMs;
  return at;
}

/** 예약된 일이 온전한지. 안 돎, 안 끝남, 실패를 나눈다. `last`는 가장 최근의 예약 실행이다. */
export function healthOf(last, due) {
  if (!last || last.day < koreanDay(due)) return { ok: false, code: 'missing', message: '예정한 시각에 돌지 않았습니다' };
  if (last.status === 'running' || last.status === 'waiting_retry') return { ok: false, code: 'incomplete', message: '아직 끝나지 않았습니다' };
  if (last.status !== 'succeeded' || !last.completed_at || last.error_count || last.completed_sources !== last.expected_sources) return { ok: false, code: 'failed', message: last.message || `오류 ${last.error_count ?? 0}건, 끝까지 읽은 원천 ${last.completed_sources ?? 0}/${last.expected_sources ?? 0}` };
  return { ok: true, code: 'healthy', message: '' };
}
