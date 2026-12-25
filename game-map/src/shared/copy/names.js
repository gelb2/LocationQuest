// 한국어 이름을 소리대로 옮긴다. 로마자는 국어의 로마자 표기법, 가나는 한국 지명의 가타카나 표기를 따른다.
const base = 0xac00;
const jamo = text => {
  const out = [];
  for (const letter of text) {
    const code = letter.charCodeAt(0) - base;
    out.push(code >= 0 && code < 11172 ? [Math.floor(code / 588), Math.floor(code / 28) % 21, code % 28] : letter);
  }
  return out;
};
const ieung = 11, hieut = 18, rieul = 5, nieun = 2, mieum = 6;
// 받침이 뒤 소리와 만나기 전의 대표 소리와, 모음 앞으로 넘어갈 때의 첫소리 번호다.
const stops = { 1: 'k', 2: 'k', 3: 'k', 4: 'n', 5: 'n', 6: 'n', 7: 't', 8: 'l', 9: 'k', 10: 'm', 11: 'l', 12: 'l', 13: 'l', 14: 'p', 15: 'l', 16: 'm', 17: 'p', 18: 'p', 19: 't', 20: 't', 21: 'ng', 22: 't', 23: 't', 24: 'k', 25: 't', 26: 'p', 27: 't' };
const carried = { 1: 0, 2: 1, 4: nieun, 7: 3, 8: rieul, 16: mieum, 17: 7, 19: 9, 20: 10, 22: 12, 23: 14, 24: 15, 25: 16, 26: 17 };

/** 이어 읽을 때 바뀌는 소리를 반영한다. [첫소리, 가운뎃소리, 끝소리] 로 돌려준다. */
export function sounds(text) {
  const parts = jamo(text), out = [];
  let onset;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (typeof part === 'string') { out.push(part); onset = undefined; continue; }
    let [first, vowel, tail] = part;
    if (onset !== undefined) { first = onset; onset = undefined; }
    let coda = stops[tail] ?? '';
    const next = parts[i + 1];
    if (coda && next && typeof next !== 'string') {
      let [lead] = next;
      if (lead === ieung && carried[tail] !== undefined) { onset = carried[tail]; coda = ''; }
      else {
        if (lead === rieul && coda !== 'l' && coda !== 'n') lead = nieun;
        if (lead === nieun || lead === mieum) coda = { k: 'ng', t: 'n', p: 'm' }[coda] ?? coda;
        if (coda === 'n' && lead === rieul) coda = 'l';
        if (coda === 'l' && lead === nieun) lead = rieul;
        if (lead !== next[0]) onset = lead;
      }
    }
    out.push([first, vowel, coda]);
  }
  return out;
}

const roman = {
  first: ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'],
  vowel: ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'],
};
const capital = text => text.replace(/^[a-z]/, letter => letter.toUpperCase());
export function romanize(text) {
  let last = '', out = '';
  for (const sound of sounds(text)) {
    if (typeof sound === 'string') { out += sound; last = ''; continue; }
    const [first, vowel, coda] = sound;
    out += (first === rieul && last === 'l' ? 'l' : roman.first[first]) + roman.vowel[vowel] + coda;
    last = coda;
  }
  return capital(out);
}

const rows = {
  '': 'アイウエオ', k: 'カキクケコ', g: 'ガギグゲゴ', s: 'サシスセソ', j: 'ジャ,ジ,ジュ,ジェ,ジョ', c: 'チャ,チ,チュ,チェ,チョ',
  t: 'タ,ティ,トゥ,テ,ト', d: 'ダ,ディ,ドゥ,デ,ド', n: 'ナニヌネノ', h: 'ハヒフヘホ', b: 'バビブベボ', p: 'パピプペポ', m: 'マミムメモ', r: 'ラリルレロ',
};
const cell = Object.fromEntries(Object.entries(rows).map(([row, line]) => [row, line.includes(',') ? line.split(',') : [...line]]));
const quiet = ['k', 'k', 'n', 't', 't', 'r', 'm', 'p', 'p', 's', 's', '', 'c', 'c', 'c', 'k', 't', 'p', 'h'];
const voiced = { 0: 'g', 3: 'd', 7: 'b', 12: 'j' };
// [단, 작은 글자, 자음이 없을 때 쓰는 꼴]
const kanaVowel = [[0, ''], [3, ''], [1, 'ャ', 'ヤ'], [1, 'ェ', 'イェ'], [4, ''], [3, ''], [1, 'ョ', 'ヨ'], [3, '', 'イェ'], [4, ''], [2, 'ァ', 'ワ'], [2, 'ェ', 'ウェ'], [2, 'ェ', 'ウェ'], [1, 'ョ', 'ヨ'], [2, ''], [2, 'ォ', 'ウォ'], [2, 'ェ', 'ウェ'], [2, 'ィ', 'ウィ'], [1, 'ュ', 'ユ'], [2, ''], [1, '', 'ウィ'], [1, '']];
const plainAfterPalatal = { 'ャ': 0, 'ョ': 4, 'ュ': 2, 'ェ': 3 };
const kanaCoda = { k: 'ク', n: 'ン', t: 'ッ', l: 'ル', m: 'ム', p: 'プ', ng: 'ン' };
export function toKana(text) {
  let out = '', sonorous = false;
  for (const sound of sounds(text)) {
    if (typeof sound === 'string') { out += sound; sonorous = false; continue; }
    const [first, vowel, coda] = sound, row = sonorous && voiced[first] || quiet[first], [column, small, alone] = kanaVowel[vowel];
    if (!row) out += alone ?? cell[''][column];
    else if ((row === 'j' || row === 'c') && small in plainAfterPalatal) out += cell[row][plainAfterPalatal[small]];
    else out += cell[row][column] + small;
    out += coda === 'l' ? 'ル' : kanaCoda[coda] ?? '';
    sonorous = !coda || coda === 'n' || coda === 'ng' || coda === 'm' || coda === 'l';
  }
  return out;
}

const loan = { IC: ['IC', 'IC'], '스카이웨이': ['Skyway', 'スカイウェイ'], '램프': ['Ramp', 'ランプ'], '아치': ['Arch', 'アーチ'] };
const units = { '동': ['dong', '洞'], '가': ['ga', '街'], '리': ['ri', '里'], '구': ['gu', '区'], '읍': ['eup', '邑'], '면': ['myeon', '面'] };
const bridgeWord = {
  en: (stem, no) => `${stem}${no ? ' ' + no : ''} Bridge`,
  de: (stem, no) => `${stem}-Brücke${no ? ' ' + no : ''}`,
  ja: (stem, no, great) => stem + no + (great ? '大橋' : '橋'),
};

function spellPart(name, tongue) {
  const kana = tongue === 'ja', spell = kana ? toKana : romanize;
  // 제2마장교와 성내제2교는 번호를 뒤에 적는다.
  const bridge = /^(?:제(\d+))?(\D+?)(?:제?(\d+))?(대교|소교|교)$/.exec(name);
  if (bridge) {
    let [, before, stem, no = before ?? '', tail] = bridge;
    // 중대교는 중대에 놓인 교다. 광교처럼 한 글자만 남으면 교까지 적는다.
    if (stem.length < 2 && tail === '대교') { stem += '대'; tail = '교'; }
    if (stem.length < 2 && !no && !kana) stem += tail;
    stem = stem.split(/(IC|스카이웨이|램프|아치)/).map(part => loan[part]?.[tongue === 'ja' ? 1 : 0] ?? (part && spell(part))).filter(Boolean).join(kana ? '' : ' ');
    return bridgeWord[tongue](stem, no, tail === '대교');
  }
  // 종로1·2·3·4가동과 상계3·4동처럼 여러 번호를 묶은 이름은 번호를 그대로 둔다.
  const joined = /^([가-힣]+?)(\d+(?:·\d+)*)가동$/.exec(name);
  if (joined) return kana ? spell(joined[1]) + joined[2] + '街洞' : `${spell(joined[1])} ${joined[2]}-ga-dong`;
  const area = /^([가-힣]+?)((?:\d+(?:·\d+)*)?)(동|가|리|구|읍|면)$/.exec(name);
  if (area && (area[1].length > 1 || area[3] !== '가')) {
    const [, stem, no, unit] = area;
    if (stem.length > 1 || !no) return kana ? spell(stem) + no + units[unit][1] : `${spell(stem)}${no ? ' ' + no : ''}-${units[unit][0]}`;
  }
  return spell(name);
}

export function spellName(name, tongue) {
  // 용산동2가 처럼 단위가 겹친 이름은 앞 단위부터 나눈다.
  const nested = /^([가-힣]+동)(\d+)가$/.exec(name);
  if (nested) return tongue === 'ja' ? spellPart(nested[1], tongue) + nested[2] + '街' : `${spellPart(nested[1], tongue)} ${nested[2]}-ga`;
  const road = /^([가-힣]+로)(\d+)가$/.exec(name);
  if (road) return tongue === 'ja' ? toKana(road[1].slice(0, -1)) + '路' + road[2] + '街' : `${romanizeRoad(road[1])} ${road[2]}-ga`;
  if (/^[가-힣]{1,}로$/.test(name)) return tongue === 'ja' ? toKana(name.slice(0, -1)) + '路' : romanizeRoad(name);
  return name.split(' ').map(part => spellPart(part, tongue)).join(' ');
}
// 신문로·충정로의 로는 ㄴ·ㅇ 뒤에서 '노'로 읽는다.
function romanizeRoad(name) {
  const stem = name.slice(0, -1), tail = sounds(stem).at(-1)[2];
  const read = romanize(stem + '로');
  return tail === 'n' ? romanize(stem) + 'no' : read;
}
