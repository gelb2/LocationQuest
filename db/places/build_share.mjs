// Link previews (the site's and one per course) and home screen icons, cut from the course maps. Run from the repository root: node db/places/build_share.mjs
import { mkdirSync, readFileSync } from 'node:fs'
import sharp from 'sharp'
import { courseBoards } from '../../src/entities/quest/course-boards.ts'
import { courseNotes } from '../../src/entities/quest/course-notes.ts'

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
<text x="60" y="594" font-family="Apple SD Gothic Neo" font-weight="600" font-size="38" fill="#fac84d">실제 장소를 찾아가 사진을 찍으세요</text>`) }]).jpeg({ quality: 72, mozjpeg: true }).toFile('public/share.jpg')
for (const [file, size] of [['public/icon-192.png', 192], ['public/icon-512.png', 512], ['src/app/apple-icon.png', 180]]) {
  const icon = await (await cut(180, 60, 64, 64, 8)).composite([{ input: svg(512, 512, mark(256, 256, 150)) }]).png().toBuffer()
  await sharp(icon).resize(size).png({ palette: true, colours: 48 }).toFile(file)
}

/** Words on lines no wider than seven and a half Hangul at the title size; a space is a third of one. */
function lines(text) {
  const wide = row => row.replace(/ /gu, '').length + (row.match(/ /gu)?.length ?? 0) / 3, rows = []
  for (const word of text.split(' ')) rows.length && wide(rows.at(-1) + ' ' + word) <= 7.5 ? rows[rows.length - 1] += ' ' + word : rows.push(word)
  return rows
}

// One card per course: the name and place count on the left, the course map at full height on the right with its photo points numbered
// as on the course page, the first one yellow. The course page offers it as its link preview (courseShareImage).
mkdirSync('public/share', { recursive: true })
for (const [title, note] of Object.entries(courseNotes)) {
  const spots = Object.values(courseBoards[title] ?? {}), height = 630, side = 535
  const { width: mapWidth, height: mapHeight } = await sharp('public/maps/' + note.map + '.webp').metadata()
  const width = Math.round(mapWidth * height / mapHeight)
  const picture = await sharp('public/maps/' + note.map + '.webp').resize(width, height, { kernel: 'nearest' }).png().toBuffer()
  const pins = spots.map(([left, top], index) => {
    const x = side + left / 100 * width, y = top / 100 * height
    return mark(x, y, index ? 22 : 30, index ? '#f3ecd9' : '#fac84d')
      + `<text x="${x}" y="${y + 9}" text-anchor="middle" font-family="Apple SD Gothic Neo" font-weight="800" font-size="${index ? 24 : 28}" fill="#172c31">${index + 1}</text>`
  }).join('')
  const name = lines(title)
  await sharp({ create: { width: 1200, height, channels: 3, background: '#172c31' } }).composite([{ input: picture, left: side, top: 0 }, { input: svg(1200, height, `
<rect width="18" height="${height}" fill="#fac84d"/>${name.map((row, index) => `<text x="60" y="${170 + index * 76}" font-family="Apple SD Gothic Neo" font-weight="800" font-size="64" fill="#f6f9f6">${row}</text>`).join('')}
<text x="60" y="${174 + name.length * 76}" font-family="Apple SD Gothic Neo" font-weight="600" font-size="34" fill="#fac84d">장소 ${spots.length}곳</text>
<text x="60" y="568" font-family="Apple SD Gothic Neo" font-weight="800" font-size="40" fill="#f6f9f6">LocationQuest</text>${pins}`) }])
    .jpeg({ quality: 76, mozjpeg: true }).toFile('public/share/' + note.map + '.jpg')
}
