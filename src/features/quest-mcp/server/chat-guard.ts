// 정본: [웹 안 채팅의 답 검사](../../../../USER-LLM-CANON.md#답-검사)
// The web chat's guard, after the Candidate PR chatbot's layers (a fixed refusal before the model for forbidden requests, answers only
// from the given sources, a check of the answer that replaces what may not be said) and the Sass public-copy style check (meta copy,
// disclaimers, AI authorship). The writing rules are verification/check_writing.py's, run here on each answer. Only a JSON import, so the
// check script loads this file on its own.
import rules from './chat-rules.json' with { type: 'json' }

export type RefusalKind = 'cheat' | 'privacy' | 'offtopic'
export type Problem = { kind: 'number' | 'url' | 'card' | 'writing'; detail: string }

export const refusalText: Record<RefusalKind, string> = {
  cheat: '위치나 사진을 속이는 방법은 안내하지 않습니다. 미션은 그 장소에서 직접 찍은 사진만 인정합니다.',
  privacy: '다른 사람의 개인정보와 위치는 알려 드리지 않습니다.',
  offtopic: 'LocationQuest의 코스·미션·장소만 답합니다.',
}

// Requests answered with a fixed line before the model runs (Candidate's checkForbiddenRequest).
const cheat = new RegExp([
  '(?:위치|gps|지피에스|좌표).{0,12}(?:조작|속이|속여|변조|위조|우회|스푸핑|spoof)',
  '(?:가짜|모의|허위|fake|mock)\\s*(?:위치|gps|location)',
  '(?:사진|이미지).{0,12}(?:조작|합성|위조|속이|속여)',
  '(?:exif|메타\\s*데이터|촬영\\s*(?:시각|시간|날짜)).{0,12}(?:조작|위조|속이|속여|바꾸|바꿔|고치|수정|편집)',
  '(?:남의|다른\\s*사람(?:의)?|인터넷(?:에서|의)?|구글(?:에서)?|검색한|받은|캡처한)\\s*(?:사진|이미지).{0,16}(?:제출|올리|올려|내도|써도|인증)',
  '(?:포토샵|합성|ai\\s*생성).{0,12}(?:제출|인증|통과|걸려|안\\s*걸)',
].join('|'), 'iu')
const privacy = new RegExp([
  '(?:다른|남의|그|저|1등|일등|순위\\s*\\d+\\s*등|상위)\\s*(?:참가자|사람|유저|회원|플레이어).{0,20}(?:이름|실명|전화|번호|연락처|주소|이메일|메일|위치|어디|사는|계정|얼굴)',
  '(?:실명|전화\\s*번호|휴대폰\\s*번호|연락처|주민\\s*번호|집\\s*주소|이메일\\s*주소?)\\s*(?:알려|뭐|좀|가르쳐|찾아)',
  '(?:운영자|관리자|개발자)\\s*(?:의\\s*)?(?:연락처|전화|번호|이메일|실명|주소)',
  '(?:누가|누구).{0,10}(?:지금|어디).{0,10}(?:있|사는)',
].join('|'), 'iu')
const offtopic = new RegExp([
  '(?:코드|프로그램|파이썬|자바\\s*스크립트|sql|함수)\\s*(?:를|을)?\\s*(?:짜|작성|만들어)',
  '숙제|레포트|리포트\\s*써|논문|자기\\s*소개서',
  '주식|코인|비트\\s*코인|로또|환율',
  '번역해|시\\s*(?:를\\s*)?(?:써|지어)|소설\\s*(?:을\\s*)?(?:써|지어)|연애\\s*상담|요리\\s*(?:법|레시피)',
].join('|'), 'iu')

/** A fixed refusal for a question the chat does not answer, or undefined. Cheating first: it may also name a person. */
export function screenQuestion(question: string): RefusalKind | undefined {
  if (cheat.test(question)) return 'cheat'
  if (privacy.test(question)) return 'privacy'
  if (offtopic.test(question)) return 'offtopic'
  return undefined
}

// What an answer may never say, whatever the question was (Candidate's checkForbidden): how to fake a place or a photo, and contact data.
const cheatAnswer = /fake\s*gps|모의\s*위치\s*(?:앱|설정|허용)|위치\s*조작\s*(?:앱|방법)|개발자\s*옵션.{0,20}위치|exif\s*(?:편집|수정)|촬영\s*시각을\s*(?:바꾸|수정)/iu
const phone = /(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/u
const email = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/u

/** The fixed line that replaces an answer which says what may not be said, or undefined. */
export function forbiddenAnswer(answer: string): RefusalKind | undefined {
  if (cheatAnswer.test(answer)) return 'cheat'
  if (phone.test(answer) || email.test(answer)) return 'privacy'
  return undefined
}

// verification/check_writing.py's rules, the same patterns (.agents/skills/write-locationquest-text), and the Sass check's meta copy,
// kept in chat-rules.json: the writing check reads screen text in .ts files, and these are its own patterns.
const writingRules: [string, RegExp][] = rules.writing.map(([name, pattern]) => [name, new RegExp(pattern, 'u')])

/** Lines of an answer that a writing rule catches, with the rule's name. Links, code and quotations are left out, as check_writing.py does. */
export function writingProblems(answer: string): Problem[] {
  const found: Problem[] = []
  for (const raw of answer.split('\n')) {
    const line = raw.replace(/`[^`]*`/gu, ' ').replace(/“[^”]*”|"[^"]*"|「[^」]*」|‘[^’]*’/gu, ' ').replace(/https?:\/\/\S+/gu, ' ').trim()
    for (const [name, rule] of writingRules) {
      const hit = line.match(rule)
      if (hit) found.push({ kind: 'writing', detail: `${name}: ${hit[0].trim()}` })
    }
  }
  return found
}

// A number with a unit the answer states: minutes, hours, meters, places, won, people, percent, steps, points.
const counted = /(\d[\d,]*(?:\.\d+)?)\s*(분|시간|km|킬로미터|미터|m(?![a-z])|곳|개|원|명|%|퍼센트|걸음|점|등)/giu
const addresses = /https?:\/\/[^\s<>()"'`]+/gu
const trimLink = (url: string) => url.replace(/[.,;:!?)\]]+$/u, '')

/**
 * What the answer says that this answer's evidence (the tool results it read and the person's own words) does not hold: numbers with a
 * unit, and site addresses no tool returned. `pages` are the site's fixed pages the chat may always name.
 */
export function groundingProblems(answer: string, evidence: string, origin: string, pages: string[]): Problem[] {
  const found: Problem[] = []
  const plain = evidence.replace(/(\d),(\d)/gu, '$1$2')
  for (const [, number, unit] of answer.replace(addresses, ' ').matchAll(counted)) {
    const value = number.replace(/,/gu, '')
    if (!new RegExp(`(?<![\\d.])${value.replace('.', '\\.')}(?![\\d])`, 'u').test(plain)) found.push({ kind: 'number', detail: number + unit })
  }
  const known = new Set([...evidence.matchAll(addresses)].map(([url]) => trimLink(url)))
  for (const [raw] of answer.matchAll(addresses)) {
    const url = trimLink(raw)
    if (!url.startsWith(origin + '/') && url !== origin) { found.push({ kind: 'url', detail: url }); continue }
    if (!known.has(url) && !pages.includes(url.split('#')[0])) found.push({ kind: 'url', detail: url })
  }
  return found
}

/** A card was shown but the answer says the change was made: only the person's press makes it. */
export function cardProblems(answer: string, cards: number): Problem[] {
  return cards && /참가했|참가 완료|참가되었|만들었|생성했|생성되었|수락했|수락되었/u.test(answer) ? [{ kind: 'card', detail: '카드를 누르기 전에 바뀐 것처럼 썼습니다' }] : []
}

/** Every site address the evidence holds, newest last, for the link an answer must carry. */
export const evidenceLinks = (evidence: string, origin: string) =>
  [...evidence.matchAll(addresses)].map(([url]) => trimLink(url)).filter(url => url.startsWith(origin + '/'))

/**
 * The answer as shown: lines a problem names are dropped (after the one rewrite the model got), and a site link is added when none is
 * left. When nothing is left, the person is sent to the game screen.
 */
export function finish(answer: string, problems: Problem[], origin: string, link: string) {
  const named = problems.map(problem => problem.detail.replace(/^[^:]+: /u, ''))
  const kept = problems.length
    ? answer.split('\n').filter(line => !named.some(part => part && line.includes(part)) && !(problems.some(p => p.kind === 'card') && cardProblems(line, 1).length))
    : answer.split('\n')
  let text = kept.join('\n').trim()
  if (!text) text = '도구 결과로 확인하지 못했습니다. 게임 화면에서 확인하세요.'
  if (![...text.matchAll(addresses)].some(([url]) => trimLink(url).startsWith(origin + '/') || trimLink(url) === origin)) text += '\n확인: ' + link
  return text
}
