// 정본: [기간제 직접 광고 시험](../../SKY-ADS-CANON.md#기간제-직접-광고-시험)
import { cities, inventory, modes, sizes } from './sponsor-inventory.mjs';

const groundKey = /^-?\d+_-?\d+\/[a-z-]+\/\d+$/u;
const approvals = ['pending', 'approved', 'revoked'];
const identifier = /^[a-z0-9][a-z0-9-]{0,63}$/u;
const dayMs = 86_400_000;

// 시간대 변환 없이 한국 달력의 날짜를 비교한다. UTC 값은 일수 차이 계산에만 쓴다.
function day(value) {
  const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
    throw new RangeError('날짜를 YYYY-MM-DD로 입력하세요.');
  }
  return time / dayMs;
}

function readCampaigns(list) {
  if (!Array.isArray(list)) throw new TypeError('캠페인 목록은 배열이어야 합니다.');
  const seen = new Set();
  return list.map(item => {
    const { id, city, slot, modes: included, approval, starts, ends, creative, fingerprint } = item ?? {};
    if (typeof id !== 'string' || !identifier.test(id) || seen.has(id) || !cities.includes(city) ||
        (slot !== 'plane-banner' && (typeof slot !== 'string' || !groundKey.test(slot))) || !Array.isArray(included) || !included.length ||
        !included.every(mode => modes.includes(mode)) || new Set(included).size !== included.length ||
        !approvals.includes(approval) || typeof creative?.id !== 'string' || !identifier.test(creative.id) ||
        !Object.hasOwn(sizes, creative.format) || !Number.isSafeInteger(creative.width) || !Number.isSafeInteger(creative.height)) {
      throw new TypeError('캠페인 ID, 도시, 자리, 모드, 승인 상태와 소재 규격을 확인하세요.');
    }
    seen.add(id);
    const from = day(starts), until = day(ends);
    if (until <= from) throw new RangeError('종료일은 시작일 뒤여야 합니다.');
    return { id, city, slot, included, approval, starts, ends, creative, fingerprint, from, until };
  });
}

function sameNumbers(a, b) {
  return Array.isArray(a) && a.length === b.length && b.every((value, i) => a[i] === value);
}

function sameGround(approved, live) {
  return Boolean(live.source) && approved?.source === live.source && approved.facing === live.facing && approved.slope === live.slope &&
    approved.building === live.building && sameNumbers(approved.at, live.at) && sameNumbers(approved.size, live.size);
}

export function preview(list, date, placementsFor = inventory) {
  const on = day(date), campaigns = readCampaigns(list);
  return cities.flatMap(city => placementsFor(city).flatMap(slot => modes.map(mode => {
    const matches = campaigns.filter(c => c.city === city && c.slot === slot.key && c.included.includes(mode));
    const active = matches.filter(c => c.approval === 'approved' && c.from <= on && on < c.until);
    const [current] = active;
    const matchingPlacement = c => slot.name === 'plane-banner' || Boolean(slot.fingerprint && sameGround(c.fingerprint, slot.fingerprint));
    let result = slot.status;
    if (slot.status === 'supported') {
      result = 'demo';
      if (active.length > 1) result = 'overlap';
      else if (current && !matchingPlacement(current)) result = 'placement-changed';
      else if (current) {
        const [width, height] = sizes[slot.format];
        const { format, width: w, height: h } = current.creative;
        result = format === slot.format && w === width && h === height ? 'sponsor' : 'format-mismatch';
      }
    }
    return {
      city, mode, slot: slot.name, ref: slot.ref, format: slot.format, size: slot.size, result,
      asset: result === 'sponsor' ? current.creative.id : slot.demo,
      candidates: matches.map(c => ({
        id: c.id, asset: c.creative.id, starts: c.starts, ends: c.ends, days: c.until - c.from,
        status: c.approval !== 'approved' ? c.approval : on < c.from ? 'upcoming' : on >= c.until ? 'expired' :
          matchingPlacement(c) ? 'active' : 'placement-changed',
      })),
    };
  })));
}
