// 정본: [검색과 공유 미리보기](../../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)
// 링크 미리보기 카드 1200×630 을 앱 아이콘과 share-card.mjs 의 글로 그린다. 맥의 글꼴을 쓴다. `node scripts/app-icon/build.mjs web`
import { mkdirSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { shareCard, shareTongues } from '../../src/shared/server/share-card.mjs'

const width = 1200, height = 630, side = 430, left = 80, textLeft = 570, textWidth = 560
const fonts = { en: 'Helvetica Neue', de: 'Helvetica Neue', ko: 'Apple SD Gothic Neo', ja: 'Hiragino Sans' }
const escaped = text => text.replace(/[&<>]/gu, letter => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[letter])

async function line(text, font, size, color) {
  const { data, info } = await sharp({ text: { text: `<span foreground="${color}">${escaped(text)}</span>`, font: `${font} Bold ${size}`, dpi: 72, rgba: true } })
    .png().toBuffer({ resolveWithObject: true })
  return { input: data, width: info.width, height: info.height }
}

/** 한 줄에 들어가지 않으면 두 줄로 나눈다. 일본어는 낱말 경계, 나머지는 빈칸과 가운뎃점 뒤에서 나눈다. 가운뎃점 뒤가 들어가면 거기를 쓰고, 아니면 긴 줄이 가장 짧은 자리를 고른다. */
async function wrapped(text, tongue, size, color) {
  const whole = await line(text, fonts[tongue], size, color)
  if (whole.width <= textWidth) return [whole]
  const words = tongue === 'ja' ? Array.from(new Intl.Segmenter('ja', { granularity: 'word' }).segment(text), ({ segment }) => segment) : text.split(/(?<=[ ·])/u)
  let best
  for (let at = 1; at < words.length; at++) {
    const parts = [words.slice(0, at).join('').trim(), words.slice(at).join('').trim()]
    // 조사나 기호로 시작하는 줄은 만들지 않는다.
    if (!parts[0] || !parts[1] || /^[・＆、。）·]/u.test(parts[1])) continue
    const lines = await Promise.all(parts.map(part => line(part, fonts[tongue], size, color)))
    const widest = Math.max(...lines.map(one => one.width))
    const dot = parts[0].endsWith('·')
    if (widest <= textWidth && (!best || (dot === best.dot ? widest < best.widest : dot))) best = { lines, widest, dot }
  }
  if (!best) throw new Error(`카드 글이 두 줄에 들어가지 않습니다: ${text}`)
  return best.lines
}

async function card(icon, mode, tongue) {
  const { name, tagline } = shareCard(mode, tongue)
  const names = await wrapped(name, 'en', 72, '#fff6e4'), taglines = await wrapped(tagline, tongue, 44, '#ffc45c')
  const gap = 12, between = 36, tall = lines => lines.reduce((sum, one) => sum + one.height + gap, -gap)
  let top = Math.round((height - tall(names) - between - tall(taglines)) / 2)
  const layers = [{ input: icon, left, top: (height - side) / 2 }]
  for (const [i, lines] of [names, taglines].entries()) {
    if (i) top += between - gap
    for (const one of lines) { layers.push({ input: one.input, left: textLeft, top }); top += one.height + gap }
  }
  return sharp({ create: { width, height, channels: 3, background: '#172c31' } }).composite(layers).removeAlpha().png({ compressionLevel: 9 }).toBuffer()
}

/** 카드 12장을 `folder` 에 쓴다. `pictures` 는 { main, atlas, breach } 의 1024px 아이콘이다. */
export async function writeCards(pictures, folder) {
  mkdirSync(folder, { recursive: true })
  const corner = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${side * .225}"/></svg>`)
  for (const [mode, key] of [[undefined, 'main'], ['explore', 'atlas'], ['battle', 'breach']]) {
    const icon = await sharp(pictures[key]).resize(side, side, { kernel: 'lanczos3' }).ensureAlpha().composite([{ input: corner, blend: 'dest-in' }]).png().toBuffer()
    for (const tongue of shareTongues) writeFileSync(`${folder}/${key}-${tongue}.png`, await card(icon, mode, tongue))
  }
}
