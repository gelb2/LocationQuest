// 정본: [청량리 구역 건물 · 명소 잇기](../../../../design/landmarks/CHEONGNYANGNI-CANON.md#명소-잇기)
// 명소와 건물을 이어도 되는지 정한다. 이름, 용도, 자리 가운데 근거가 모자라거나 서로 다르면 잇지 않고, 그 건물은 자료대로의 외벽으로 선다.

/** 이름이 말하는 종류마다 건물이 가질 수 있는 용도. */
const uses = {
  station: /운수|철도/u, exit: /./u, school: /교육/u, university: /교육|문화|기숙|연구/u, hospital: /의료|교육|근린|노유자|업무/u, culture: /문화|교육|관광|전시|업무|공공|근린/u, retail: /판매|근린/u, parking: /자동차|주차/u, apartment: /공동|업무|근린/u,
  church: /종교|문화/u, civic: /업무|공공|근린|교정|문화|운동/u, fire: /업무|공공|근린/u, police: /업무|공공|근린/u, kids: /노유자|수련|교육|근린|공공/u, hall: /운동|교육|창고|자동차|문화|공장/u, hanok: /문화|종교|주택|관광|묘지/u, office: /업무|근린|숙박/u,
};
/** 이름이 어느 건물인지 말해 주지 않는 명소: 공공 자료가 붙인 종류 이름뿐이다. */
const generic = /^(무명.*|근린생활시설.*|.*(신축공사|공사현장).*|(기타 ?)?(공공)?(청사|문화|체육|연구|학교|사회복지|공공청사|청소년 ?수련|청소년 ?특화|운동장|전경대숙영|교육연구)(시설)?( 기타|기타)?|시설|공공시설|기타문화시설|기타공공청사시설|도서관|공연장|박물관|미술관|고등학교|중학교|초등학교|학교|경로당|운동장|주민센터|주민 자치센터|파출소|보건소|소방치안센터|국\.?공립 ?어린이집|야외음악당|관리금융동|민속박물관|별관|본관|신관|서관|동관|[A-Z가-하]동|\d+동)$/u;
/** 한 이름으로 여러 동을 거느리는 기관. 대장은 동마다 기관 이름만 적는다. */
const campus = /대학교?$|대학교|예술종합학교|의료원|병원|과학기술원|연구원/u, ofCampus = /(관|동|대학|대학원|본부|센터|연구소|도서관|극장|회관|마루|홀|원|병원|학교)$/u;
/** 건물이 아닌 명소. */
const ground = /(바위|거리|골목|로수길|[Ss]treet|나무|나무 ?군|분수|놀이터|운동장|테니스장|공원|조망점|전망대|은행나무)$/u, flats = /단독주택|공동주택/u;
/** 번호가 붙은 출입구는 건물이 아니다. 지하철 출입구는 아래에서 따로 잇는다. */
const numberedGate = /\d+번 ?출입구$/u;
/** 이름 자체가 건물의 이름인 것. */
const block = /(빌딩|타워|프라자|플라자|오피스텔|캐슬|사옥|쇼핑센터|상가|주상복합|타운|몰)$/u;
const level = name => /([초중고])등학교|(초|중|고)$/u.exec(bare(name))?.[0]?.[0] ?? (/중학교/u.test(bare(name)) ? '중' : undefined);
const bare = name => (name ?? '').replace(/\(.*?\)/gu, '').trim();
const plain = name => bare(name).replace(/[\s·,.\-()&'"]/gu, '').toLowerCase().replace(/^서울(?=.{4,})/u, '').replace('국민학교', '초등학교').replace('동사무소', '동주민센터').replace('태능', '태릉').replace('홍능', '홍릉').replace(/제(?=\d)/u, '').replace('초교', '초등학교').replace('오피스텔', '').replace('아파트', '');
/** 두 이름이 같은 곳을 가리키는 정도. 0은 다르다. */
export function alike(a, b) {
  const x = plain(a), y = plain(b); if (x.length < 2 || y.length < 2) return 0;
  if (x === y || x.length > 2 && [...x].sort().join('') === [...y].sort().join('')) return 3;
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return s.length >= 3 && l.includes(s) ? 2 : 0;
}
/** 건물의 이름들. own은 대장·브이월드·상가 자료가 건물에 붙인 이름이고, seen은 지도 표기(안에 든 가게와 시설도 섞인다)까지 더한 것이다. */
export function namesOf(x) {
  const own = [], seen = []; for (const [from, name] of x.facts?.name?.seen ?? []) if (name && /[가-힣A-Za-z]{2}/u.test(name)) { if ('vbsac'.includes(from)) own.push(name); for (const part of name.split(',')) seen.push(part); }
  if (x.building?.name && !seen.length) seen.push(...x.building.name.split(',')); return { own, seen };
}
/** 공공청사라고만 적힌 명소는 파출소와 소방서도 된다. */
const kin = (found, wanted) => found === wanted || wanted === 'civic' && ['police', 'fire'].includes(found);
/** 점이 윤곽 밖으로 벗어난 거리(m). 안이면 0. */
export function outside(ring, px, pz) {
  let hit = false, best = Infinity;
  for (let i = 1; i < ring.length; i++) { const [a, b] = ring[i - 1], [c, d] = ring[i]; if ((b > pz) !== (d > pz) && px < (c - a) * (pz - b) / (d - b) + a) hit = !hit; const dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((px - a) * dx + (pz - b) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(px - a - t * dx, pz - b - t * dz)); }
  return hit ? 0 : best;
}
/**
 * 명소와 건물 하나를 견준다. { ok, why, off, host }. host는 명소가 이 건물 안에 든 시설이라는 뜻이다: 건물 전체를 명소로 꾸미지 않는다.
 * type은 이름이 말하는 종류(없으면 undefined), kindOf는 이름으로 종류를 정하는 함수다.
 */
export function judge(item, x, type, kindOf) {
  const placed = Number.isFinite(item.lat), [px, pz] = x.building.point, off = placed ? outside(x.building.ring, px + (item.lon - x.lon) * 88400, pz - (item.lat - x.lat) * 111000) : null, at = item.keys.indexOf(x.key), use = x.building.use ?? x.facts?.use?.use ?? '';
  // 대장이 기관 이름만 적은 건물은 '경희대학교 자연사박물관'과 같은 이름이 아니다. 아래 family가 자리를 더 좁게 본다.
  const parts = [item.name, ...item.name.split(',').filter(part => /[가-힣]{2,}[초중고](등학교|학교)?$/u.test(part)).map(part => part.replace(/중$/u, '중학교').replace(/([초고])$/u, '$1등학교'))];
  const like = name => campus.test(bare(name)) && plain(name).length < plain(item.name).length && plain(item.name).startsWith(plain(name)) ? 0 : Math.max(...parts.map(part => alike(part, name)));
  const { own, seen } = namesOf(x), vague = generic.test(bare(item.name)), same = vague ? 0 : Math.max(0, ...seen.map(like)), adopted = !vague && [x.facts?.name?.use, x.building.name].some(name => (name ?? '').split(',').some(part => alike(item.name, part) === 3)), ownSame = vague ? 0 : adopted ? 3 : Math.max(0, ...own.map(like));
  const fits = !type || !use || uses[type]?.test(use) !== false, far = off ?? (same ? 0 : Infinity), answer = (ok, why, more) => ({ ok, why, off: far === Infinity ? null : Math.round(far), ...more });
  if (ground.test(bare(item.name)) || type !== 'station' && numberedGate.test(bare(item.name))) return answer(false, '건물이 아니다');
  // 지하철역은 땅 위에 출입구만 있다.
  if (type === 'station' && same && far < 160 && (x.building.floors ?? 1) < 4 && seen.some(name => /출입구/u.test(name))) return answer(true, '출입구');
  // 명단이 층수를 알면 크게 다른 건물과는 잇지 않는다. 이름이 같으면 명단의 층수가 옛것일 때가 많아, 이름을 나눠 가진 단층 부속 건물만 거른다.
  const told = Number(item.floors), floors = x.building.floors ?? x.facts?.floors?.use ?? Math.max(1, Math.round((x.building.heightM ?? 3.6) / 3.6));
  if (told > 0 && !(vague && seen.some(name => kin(kindOf(name), type))) && (same ? floors === 1 && told > 2 : Math.abs(told - floors) > 2 && (told > floors * 1.6 || floors > told * 1.6))) return answer(false, `층수가 ${floors}층(명단 ${told}층)`);
  if (x.area < 25 && type !== 'station') return answer(false, '작은 부속 건물이다');
  if ((same || vague) && type !== 'station' && (same && far > 25 && floors === 1 && (told || 2) > 1 || floors === 1 && x.area < 150 && ['school', 'university', 'hospital'].includes(type))) return answer(false, '이름만 같은 작은 부속 건물이다');
  // 공공 자료의 부지 한가운데에서 잰 거리라 이름이 같으면 넓게 본다.
  if (far > (same === 3 ? type === 'school' ? 160 : 120 : same ? 80 : 25)) return answer(false, '멀다');
  const others = own.filter(name => !generic.test(bare(name))), kinds = new Set(others.map(kindOf).filter(Boolean));
  // 기관의 한 동이거나, 앞 이름이 같고 종류도 어긋나지 않는 건물.
  const family = (names = others) => names.some(name => {
    if (campus.test(bare(name)) && ofCampus.test(bare(item.name)) && (!type || ['university', 'culture', 'hall', 'kids'].includes(type) || type === 'hospital' && (/의료/u.test(use) || plain(item.name).startsWith(plain(name))) || kindOf(name) === type) && /교육|의료|문화|운동|근린|^$/u.test(use)) return far < 8;
    const [a, b] = [level(name), level(item.name)];
    return plain(name).slice(0, 2) === plain(item.name).slice(0, 2) && (!type || !kindOf(name) || kindOf(name) === type || block.test(bare(item.name))) && !(a && b && a !== b) && far < 8;
  });
  // 1. 이름이 같다.
  if (same) {
    const mall = /상가$/u.test(bare(item.name)), named = adopted || seen.some(name => /상가/u.test(name));
    if (type && type !== 'apartment' && flats.test(use) || mall && !adopted && (floors > 15 || flats.test(use) && !named) || type === 'station' && !fits && !(adopted && /근린/u.test(use))) return answer(false, use && floors <= 15 ? `용도가 ${use}` : `층수가 ${floors}층`);
    if (!ownSame && others.length && !family() && !block.test(bare(item.name))) return answer(false, `${others[0]} 안에 있다`, { host: far < 3 });
    if (!fits && (!adopted || flats.test(use))) return answer(false, `용도가 ${use}`);
    return answer(true, '이름');
  }
  // 2. 명소의 이름이 종류뿐이다: 건물의 이름이나 용도가 그 종류이고 자리가 맞아야 한다.
  if (vague) {
    const dong = /^(\d+|[A-Z가-하])동$/u.exec(bare(item.name))?.[1];
    if (dong) {
      const theirs = seen.map(name => /(\d+|[A-Z가-하])동$/u.exec(bare(name))?.[1]).filter(Boolean);
      if (use && !/공동|업무|근린|숙박/u.test(use)) return answer(false, `용도가 ${use}`);
      return theirs.length ? answer(theirs.includes(dong) && far < 25, theirs.includes(dong) ? '동 번호' : `건물이 ${theirs[0]}동`) : answer(/공동/u.test(use) && far < 3, '용도와 자리');
    }
    if (!type) return answer(at >= 0 && far < 3 && /의료|교육|업무|공공|문화/u.test(use), '건물번호와 자리');
    const named = [...new Set(seen.map(kindOf).filter(Boolean))];
    if (named.some(kind => kin(kind, type)) && (far < 20 || at >= 0 && ['school', 'university'].includes(type))) return fits ? answer(true, '종류가 같은 이름') : answer(false, `용도가 ${use}`);
    if (others.length || named.length) return answer(false, `건물 이름이 ${others[0] ?? seen[0]}`);
    return use && uses[type].test(use) && !/근린|업무/u.test(use) && (far < 3 || at >= 0) ? answer(true, '용도와 자리') : answer(false, use ? `용도가 ${use}` : '이름도 용도도 없다');
  }
  // 3. 이름이 서로 다르다. 건물에 이름이 없거나 건물번호가 바로 맞을 때만 잇는다.
  if (others.length) {
    return fits && family() ? answer(true, others.some(name => campus.test(bare(name))) ? '기관의 한 동' : '앞 이름과 종류') : answer(false, `건물 이름이 ${others[0]}`, { host: far < 3 });
  }
  if (!fits) return answer(false, `용도가 ${use}`);
  const marks = seen.filter(name => !generic.test(bare(name))); if (marks.length && type !== 'university' && !family(marks) && !(type && marks.some(name => kindOf(name) === type))) return answer(false, `지도 표기가 ${marks[0]}`);
  if (block.test(bare(item.name)) && /단독주택/u.test(use)) return answer(false, `용도가 ${use}`);
  // 건물에 이름이 없으면 건물번호만으로는 모자란다: 번호도 자리로 이은 것이라 빈 집이나 상가가 걸린다. 종류가 있는 명소는 용도가, 건물 이름인 명소는 자리가 함께 맞아야 한다.
  const known = use && type && uses[type].test(use), office = ['civic', 'police', 'fire'].includes(type);
  if (known && (!/근린/u.test(use) || office) && (at >= 0 ? far < 8 : far < 1)) return answer(true, '용도와 자리');
  if (!use && at === 0 && far < 3 && ['school', 'university', 'station', 'hanok', 'police', 'civic'].includes(type)) return answer(true, '건물번호와 자리');
  if (!type && block.test(bare(item.name)) && use && !flats.test(use) && at === 0 && far < 3) return answer(true, '건물번호와 자리');
  return answer(false, '이름을 확인할 자료가 없다');
}
