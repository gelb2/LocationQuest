// 정본: ../../../../SOURCE-PIPELINE-CANON.md#관광-자료의-원문-주소
import audit from './place-link-review.json' with { type: 'json' };

function urlOf(text) {
  if (!text) return undefined;
  try {
    const url = new URL(text);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch { /* 자료에 쓰인 주소가 아니다. */ }
}

const sameText = (left, right) => {
  const key = text => text?.normalize('NFKC').toLowerCase().replace(/[\p{White_Space}\p{Punctuation}]/gu, '');
  return Boolean(left && right && key(left) === key(right));
};

function confirmed(replacement, place, original) {
  if (!replacement || urlOf(replacement.replaces)?.href !== original ||
    replacement.source !== place.by || !sameText(replacement.name, place.name.ko) ||
    !sameText(replacement.street, place.street.ko)) return undefined;
  const url = urlOf(replacement.url);
  return url?.protocol === 'https:' && url.href !== original ? url.href : undefined;
}

const checked = [404, 410].includes(audit.status) ? Object.entries(audit.places) : [];
const findings = new Map(checked.map(([id, entry]) => [id, {
  missing: new Set(entry.missing.map(text => urlOf(text)?.href).filter(Boolean)), replacements: entry.replacements,
}]));

/** 운영에 보존한 장소의 사본에만 주소 확인 결과를 적용한다. */
export function publicPlaceLinks(place) {
  const entry = findings.get(place.id);
  if (!entry) return place;
  const updates = {};
  for (const [lang, text] of Object.entries(place.address)) {
    const original = urlOf(text)?.href;
    if (!entry.missing.has(original)) continue;
    // 빈 주소를 적어 해당 언어가 다른 언어의 주소로 대체되지 않게 한다.
    updates[lang] = confirmed(entry.replacements?.[lang], place, original) ?? '';
  }
  return Object.keys(updates).length ? { ...place, address: { ...place.address, ...updates } } : place;
}
