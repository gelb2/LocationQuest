// 정본: [검색과 공유 미리보기](../../../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
// 링크 미리보기 카드의 언어와 글. 워커, Next.js, 카드 그림 생성(scripts/app-icon/cards.mjs)이 같은 값을 쓴다.
import { mapQuery, webStandaloneTitle } from './map-entry.mjs'

export const shareTongues = ['en', 'ko', 'ja', 'de']
const locales = { en: 'en_US', ko: 'ko_KR', ja: 'ja_JP', de: 'de_DE' }

const cards = {
  main: {
    name: 'LocationQuest',
    tagline: { en: 'Explore Seoul & ARGOS', ko: '서울 탐색과 ARGOS', ja: 'ソウル探索とARGOS', de: 'Seoul erkunden & ARGOS' },
    description: {
      en: 'Explore Seoul and Gwangju, Gyeonggi, drawn from public data, or start an ARGOS battle.',
      ko: '공공 자료로 그린 서울과 경기도 광주시를 탐색하거나 ARGOS 전투에 들어갑니다.',
      ja: '公共データで描いたソウルと京畿道広州市を散策するか、アルゴスの戦闘を始めます。',
      de: 'Erkunde Seoul und Gwangju in Gyeonggi, gezeichnet aus öffentlichen Daten, oder starte einen ARGOS-Einsatz.',
    },
  },
  atlas: {
    name: 'Seoul Atlas',
    tagline: { en: '3D Seoul City Map & Explorer', ko: '서울 3D 지도·도시 탐색 아틀라스', ja: 'ソウル3D都市マップ＆探索', de: '3D-Stadtkarte von Seoul zum Erkunden' },
    description: {
      en: 'Explore Seoul and Gwangju, Gyeonggi.',
      ko: '서울과 경기도 광주시를 둘러봅니다.',
      ja: 'ソウルと京畿道広州市を散策します。',
      de: 'Erkunde Seoul und Gwangju in Gyeonggi.',
    },
  },
  breach: {
    name: 'Seoul Breach',
    tagline: { en: '3D Seoul Urban Tank Combat', ko: '3D 서울 도심 전차 파괴전', ja: '3Dソウル市街 戦車破壊戦', de: '3D-Panzergefechte mitten in Seoul' },
    description: {
      en: 'Start an ARGOS battle in Seoul or Gwangju, Gyeonggi.',
      ko: '서울과 경기도 광주시에서 아르고스 전투를 시작합니다.',
      ja: 'ソウルや京畿道広州市でアルゴスの戦闘を始めます。',
      de: 'Starte einen ARGOS-Einsatz in Seoul oder Gwangju in Gyeonggi.',
    },
  },
}

/** 한 모드 도메인의 모드(map-entry.mjs)에서 카드 이름. */
export const cardName = mode => mode === 'explore' ? 'atlas' : mode === 'battle' ? 'breach' : 'main'

/** `?lang=` 에 적힌 언어. `ko`, `ko-KR` 처럼 대소문자를 가리지 않는다. 지원하지 않으면 undefined. */
export function askedTongue(searchParams) {
  return /^(en|ko|ja|de)(?:[-_][a-z0-9]+)*$/iu.exec(searchParams.get('lang') ?? '')?.[1].toLowerCase()
}

/** `?lang=`, 없으면 Accept-Language 의 q 순서, 그것도 없으면 영어. */
export function shareTongue(searchParams, acceptLanguage) {
  const asked = askedTongue(searchParams)
  if (asked) return asked
  const ranges = String(acceptLanguage ?? '').split(',').map(part => {
    const [tag, ...params] = part.split(';').map(piece => piece.trim())
    const weight = params.find(piece => /^q=/iu.test(piece))
    return { tongue: tag.toLowerCase().split('-')[0], q: weight ? Number(weight.slice(2)) : 1 }
  }).filter(range => range.q > 0 && range.q <= 1).sort((a, b) => b.q - a.q)
  const found = ranges.find(({ tongue }) => tongue === '*' || shareTongues.includes(tongue))
  return found && found.tongue !== '*' ? found.tongue : 'en'
}

export function shareCard(mode, tongue) {
  const key = cardName(mode), card = cards[key]
  return {
    name: card.name,
    tagline: card.tagline[tongue],
    title: `${card.name} · ${card.tagline[tongue]}`,
    description: card.description[tongue],
    alt: `${card.name}. ${card.tagline[tongue]}`,
    image: `/share/cards/${key}-${tongue}.png`,
    locale: locales[tongue],
    alternates: shareTongues.filter(other => other !== tongue).map(other => locales[other]),
  }
}

/** 미리보기의 대표 주소. 지도 주소 값과 적힌 `lang` 만 남긴다. `lang` 을 빼면 Facebook 이 영어 첫 화면과 합친다. */
function shareAddress(url) {
  const kept = new URLSearchParams([...url.searchParams].filter(([key]) => mapQuery.includes(key)))
  const asked = askedTongue(url.searchParams)
  if (asked) kept.set('lang', asked)
  return url.origin + url.pathname + (kept.size ? '?' + kept : '')
}

const escaped = text => String(text).replace(/[&<>"]/gu, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[letter])

/** 지도 화면 HTML 의 머리에 설명·Open Graph·Twitter 를 넣고, 한 모드 도메인에는 이름과 아이콘을 바꾼다. */
export function brandHead(html, { mode, url, acceptLanguage }) {
  const card = shareCard(mode, shareTongue(url.searchParams, acceptLanguage)), image = url.origin + card.image
  const property = (name, content) => `<meta property="${name}" content="${escaped(content)}">`
  const named = (name, content) => `<meta name="${name}" content="${escaped(content)}">`
  const tags = [
    named('description', card.description),
    property('og:type', 'website'), property('og:site_name', card.name), property('og:title', card.title),
    property('og:description', card.description), property('og:url', shareAddress(url)), property('og:image', image),
    ...(url.protocol === 'https:' ? [property('og:image:secure_url', image)] : []),
    property('og:image:type', 'image/png'), property('og:image:width', 1200), property('og:image:height', 630), property('og:image:alt', card.alt),
    property('og:locale', card.locale), ...card.alternates.map(locale => property('og:locale:alternate', locale)),
    named('twitter:card', 'summary_large_image'), named('twitter:title', card.title), named('twitter:description', card.description),
    named('twitter:image', image), named('twitter:image:alt', card.alt),
  ].join('')
  const title = webStandaloneTitle(mode)
  let branded = html.replace(/<meta name="description"[^>]*>\n?/u, () => '')
    .replace(/<title>([^<]*)<\/title>/u, (_, written) => `<title>${title ?? written}</title>${tags}`)
  if (title) branded = branded.replace('href="/manifest.webmanifest"', () => `href="/icons/${cardName(mode)}/manifest.webmanifest"`)
  if (mode === 'explore') branded = branded.replace('href="/icon-192.png"', () => 'href="/icons/atlas/icon-192.png"')
  return branded
}

/** Next.js 의 metadata 모양. 주소는 metadataBase 에 붙는다. */
export function shareMetadata(tongue, explicit) {
  const card = shareCard(undefined, tongue), images = { url: card.image, width: 1200, height: 630, alt: card.alt }
  return {
    openGraph: { title: card.title, description: card.description, url: explicit ? '/?lang=' + tongue : '/', siteName: card.name,
      locale: card.locale, alternateLocale: card.alternates, type: 'website', images },
    twitter: { card: 'summary_large_image', title: card.title, description: card.description, images },
  }
}

// 미리 만드는 방문자 첫 화면은 요청을 읽지 못하므로 언어를 화면의 열쇠에 넣는다. 열쇠는 64자까지다(next.config.mjs).
export const visitorKey = (edition, tongue, explicit) => `${edition.slice(0, 58)}-${tongue}${explicit ? '-q' : ''}`

export function readVisitorKey(key) {
  const found = /^[\w-]{1,58}-(en|ko|ja|de)(-q)?$/u.exec(key)
  return found ? { tongue: found[1], explicit: !!found[2] } : undefined
}
