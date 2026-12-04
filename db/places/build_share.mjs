// Link preview and home screen icons, cut from the course map. Run from the repository root: node db/places/build_share.mjs
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

const svg = (width, height, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`)
const mark = (x, y, size, colour = '#fac84d') => `<path d="M${x} ${y - size}l${size} ${size}-${size} ${size}-${size}-${size}z" fill="${colour}" stroke="#172c31" stroke-width="${size * 0.24}"/>`
const cut = async (left, top, width, height, scale) => sharp(await sharp('public/maps/gyeongan.webp').extract({ left, top, width, height }).png().toBuffer())
  .resize(width * scale, height * scale, { kernel: 'nearest' })

// The marks stand where the course map has them.
const board = readFileSync('src/entities/quest/course-boards.ts', 'utf8').split("'경안천 한 바퀴': ")[1].split('\n')[0]
const marks = Array.from(board.matchAll(/\[([\d.]+),([\d.]+)\]/gu), ([, left, top], index) => [left * 2.64 * 5 - 120, top * 2.5 * 5 - 120, index])
  .map(([x, y, index]) => y < 450 ? mark(x, y, index === 7 ? 52 : 32, index === 7 ? '#fac84d' : index < 5 ? '#3f9a63' : '#f3ecd9') : '').join('')
await (await cut(24, 24, 240, 126, 5)).composite([{ input: svg(1200, 630, `${marks}
<rect y="450" width="1200" height="180" fill="#172c31"/><rect y="450" width="18" height="180" fill="#fac84d"/>
<text x="60" y="532" font-family="Apple SD Gothic Neo" font-weight="800" font-size="62" fill="#f6f9f6">LocationQuest</text>
<text x="60" y="594" font-family="Apple SD Gothic Neo" font-weight="600" font-size="38" fill="#fac84d">실제 장소를 찾아가 표지판을 찍으세요</text>`) }]).jpeg({ quality: 72, mozjpeg: true }).toFile('public/share.jpg')
for (const [file, size] of [['public/icon-192.png', 192], ['public/icon-512.png', 512], ['src/app/apple-icon.png', 180]]) {
  const icon = await (await cut(180, 60, 64, 64, 8)).composite([{ input: svg(512, 512, mark(256, 256, 150)) }]).png().toBuffer()
  await sharp(icon).resize(size).png({ palette: true, colours: 48 }).toFile(file)
}
