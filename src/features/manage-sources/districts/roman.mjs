// 정본: [자치구 소식 번역](../../../../SOURCE-PIPELINE-CANON.md#자치구-소식-번역)
// 국어의 로마자 표기법에 따라 한글을 소리대로 적는다. 옮긴 이름이 원래 소리와 맞는지 대조할 때 쓴다.
const onsets = 'g kk n d tt r m b pp s ss  j jj ch k t p h'.split(' '), vowels = 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i'.split(' ');
const codas = ' k k k n n n t l k m l l l p l m p p t t ng t t k t p t'.split(' ');
/** 다음 글자가 모음으로 시작할 때 넘어가는 소리. */
const carried = ' g kk ks n nj n d r lg lm lb ls lt lp r m b ps s ss ng j ch k t p '.split(' ');

export function roman(text) {
  const parts = [...text].map(sign => { const code = sign.codePointAt(0) - 0xAC00; return code < 0 || code > 11171 ? sign : [Math.floor(code / 588), Math.floor(code / 28) % 21, code % 28]; });
  let said = '';
  for (const [index, part] of parts.entries()) {
    if (typeof part === 'string') { said += part; continue; }
    const [onset, vowel, coda] = part, before = parts[index - 1]?.[2] && typeof parts[index - 1] !== 'string' ? codas[parts[index - 1][2]] : '', next = parts[index + 1];
    // 앞 글자의 받침과 만난 ㄹ은 ㄴ이나 ㄹㄹ로, ㄹ 받침 뒤의 ㄴ은 ㄹ로 바뀐다.
    said += (onset === 5 && before ? /[nl]$/u.test(before) && before !== 'ng' ? 'l' : 'n' : onset === 2 && before === 'l' ? 'l' : onsets[onset]) + vowels[vowel];
    if (!coda) continue;
    if (!next || typeof next === 'string') said += codas[coda];
    else if (next[0] === 11) said += carried[coda];
    else if (next[0] === 5 && codas[coda] === 'n') said += 'l';
    else said += [2, 5, 6].includes(next[0]) ? { k: 'ng', t: 'n', p: 'm' }[codas[coda]] ?? codas[coda] : codas[coda];
  }
  return said;
}
/** 이름의 첫 두 글자가 그 소리로 시작하는지. 둘째 글자의 받침은 다음 글자에 따라 달라져 보지 않는다. */
export function startsLike(source, said) {
  const head = /^[가-힣]{2}/u.exec(source)?.[0];
  if (!head) return true;
  const last = head.codePointAt(1) - 0xAC00, open = head[0] + String.fromCodePoint(0xAC00 + last - last % 28);
  return said.toLowerCase().replace(/[^a-z]/gu, '').startsWith(roman(open));
}
