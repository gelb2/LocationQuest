// 정본: [서울 관광코스 화면](../../../../design/UI-CANON.md#서울-관광코스-화면)
// 코스·자치구·장소 이름으로 코스를 찾고, 별을 단 코스를 앞에 둔다. 화면과 지도를 알지 않는다.

const starsKey = 'lq:course-stars';
/** 전각·반각과 대소문자, 띄어쓰기를 가리지 않고 견준다. */
export const normalise = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');

/**
 * `labels` 는 지금 언어로 적는 이름이다: `title(코스)`, `by(코스)`, `stop(장소)`. 한국어 원문도 함께 찾는다.
 * 코스 이름이나 자치구가 맞으면 코스만, 장소만 맞으면 첫 장소의 번호(`stop`)를 함께 준다. 빈 글은 모두다.
 */
export function findCourses(list, text, labels) {
  const asked = normalise(text);
  if (!asked) return list.map(course => ({ course }));
  const has = (...names) => names.some(name => normalise(name).includes(asked));
  const found = [];
  for (const course of list) {
    if (has(course.title, course.by, labels.title(course), labels.by(course))) { found.push({ course }); continue; }
    const stop = course.stops.findIndex(item => has(item.name, labels.stop(item)));
    if (stop >= 0) found.push({ course, stop });
  }
  return found;
}

/** 별을 단 코스를 앞에 둔다. 나머지 순서는 그대로다. */
export const starsFirst = (found, stars) => [...found].sort((a, b) => Number(stars.includes(b.course.id)) - Number(stars.includes(a.course.id)));

/** 저장소가 막혀 있으면 별은 이 화면이 열려 있는 동안만 남는다. */
export function makeStars(storage = () => globalThis.localStorage) {
  let kept;
  const read = () => {
    if (!kept) {
      try {
        const saved = JSON.parse(storage()?.getItem(starsKey) ?? '[]');
        kept = Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : [];
      } catch { kept = []; }
    }
    return [...kept];
  };
  return {
    read,
    toggle(id) {
      const now = read();
      kept = now.includes(id) ? now.filter(other => other !== id) : [...now, id];
      try { storage()?.setItem(starsKey, JSON.stringify(kept)); } catch { /* 이 화면에서만 남는다. */ }
      return kept.includes(id);
    },
  };
}
