// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
// 앱 아이콘을 모두 만든다. 저장소 맨 위에서 `node scripts/app-icon/build.mjs`.
// 원본은 design/app-icon 에, 웹이 쓰는 파일은 public 에 쓴다. `store <폴더>` 를 붙이면 스토어용 크기를 그 폴더에 쓴다.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const side = 1024, source = 'design/app-icon'
const [command, storeFolder] = process.argv.slice(2)

/** 해 질 무렵의 서울(design/app-icon/city.webp)과 그 앞 도로에 선 전차. 전차와 바탕을 두 층으로 나눠 준다. */
async function draw(size) {
  const { drawTank } = await import('./tank.mjs')
  const angle = 24 * Math.PI / 180, height = 8 * Math.PI / 180, far = 42, at = [0, 3.4, 2.6]
  const from = [at[0] + far * Math.sin(angle) * Math.cos(height), at[1] + far * Math.sin(height), at[2] + far * Math.cos(angle) * Math.cos(height)]
  const road = (x, z) => {
    if (z < -15) return
    if (Math.abs(Math.abs(x) - 8.6) < .16) return [214, 160, 70]
    return Math.abs(x + 17.5) < .16 && (z + 60) % 7 < 4 ? [190, 178, 172] : [66, 58, 66]
  }
  const view = { from, at, fov: 24, pitch: .32, sun: [-8, 12, 9], sunColor: [2.8, 2.6, 2.3], sky: [1.1, 1.35, 1.7], earth: [.5, .4, .38], rim: [5, 7, -14], rimColor: [2.4, 1.5, .8], floor: road }
  const small = 512, raw = { width: size, height: size, channels: 4 }
  /** 전차가 차지하는 화소들. */
  const spots = options => { const { hit } = drawTank({ size: small, ...view, ...options }); return Array.from(hit.keys()).filter(i => hit[i] >= 0).map(i => [(i % small + .5) / small, (Math.floor(i / small) + .5) / small]) }
  const city = await sharp(`${source}/city.webp`).extract({ left: 620, top: 20, width: 700, height: 700 }).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer()
  async function layers(zoom, middle) {
    const { data, hit } = drawTank({ size: size * 2, ...view, zoom, middle }), floor = Buffer.from(data), tank = Buffer.from(data), double = { width: size * 2, height: size * 2, channels: 4 }
    for (let i = 0; i < hit.length; i++) (hit[i] < 0 ? tank : floor)[i * 4 + 3] = 0
    // 전차가 가린 바닥은 전차 밑 그림자 색으로 채운다. 층을 따로 움직여도 구멍이 보이지 않는다.
    for (let x = 0; x < size * 2; x++) for (let y = 0, last = -1; y < size * 2; y++) { const i = y * size * 2 + x; if (floor[i * 4 + 3]) last = i; else if (last >= 0) { floor[i * 4] = 24; floor[i * 4 + 1] = 21; floor[i * 4 + 2] = 25; floor[i * 4 + 3] = 255 } }
    const shrink = buffer => sharp(buffer, { raw: double }).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer()
    return { background: await sharp(city).composite([{ input: await shrink(floor) }]).removeAlpha().png().toBuffer(), tank: await shrink(tank) }
  }
  // 네모로 쓰는 그림: 전차의 폭이 88%.
  const seen = spots({}), xs = seen.map(([x]) => x), ys = seen.map(([, y]) => y), left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys)
  const centre = [(left + right) / 2, (top + bottom) / 2], zoom = .88 / (right - left)
  const put = (scale, target) => [0, 1].map(axis => target[axis] - (centre[axis] - .5) * scale)
  const full = await layers(zoom, put(zoom, [.5, .53]))
  // 둥글게 잘리는 그림: 전차의 모든 화소가 안전 영역(가운데 원, 반지름 40%) 안.
  const reach = Math.max(...seen.map(([x, y]) => Math.hypot(x - centre[0], y - centre[1]))), inner = .39 / reach
  const masked = await layers(inner, put(inner, [.5, .5]))
  return { full, masked }
}

const flat = ({ background, tank }) => sharp(background).composite([{ input: tank }]).removeAlpha().png({ compressionLevel: 9 }).toBuffer()
/** 웹에는 색을 256가지로 줄인 것(`light`)을 보낸다. */
const resized = (image, size, light = false) => sharp(image).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9, palette: light }).toBuffer()
const favicon = readFileSync('scripts/app-icon/favicon.svg')
const plain = size => sharp(favicon, { density: 72 * size / 16 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer()

/** PNG 여러 장을 담은 .ico. */
function ico(images) {
  const head = Buffer.alloc(6 + images.length * 16)
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4)
  let offset = head.length
  for (const [i, { size, data }] of images.entries()) {
    const row = 6 + i * 16
    head[row] = head[row + 1] = size % 256
    head.writeUInt16LE(1, row + 4); head.writeUInt16LE(32, row + 6); head.writeUInt32LE(data.length, row + 8); head.writeUInt32LE(offset, row + 12)
    offset += data.length
  }
  return Buffer.concat([head, ...images.map(({ data }) => data)])
}
const pages = (sizes, make) => Promise.all(sizes.map(async size => ({ size, data: await make(size) })))

if (command === 'store') {
  if (!storeFolder) throw new Error('스토어용 파일을 쓸 폴더를 적습니다.')
  const master = readFileSync(join(source, 'master.png')), to = (...path) => join(storeFolder, ...path)
  for (const folder of ['steam', 'windows', 'mac', 'apple/layers']) mkdirSync(to(folder), { recursive: true })
  // 작은 크기에는 단순한 그림을 쓴다.
  const either = size => size <= 32 ? plain(size) : resized(master, size)
  writeFileSync(to('steam/community-184.jpg'), await sharp(master).resize(184, 184, { kernel: 'lanczos3' }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer())
  writeFileSync(to('steam/shortcut-512.png'), await resized(master, 512))
  writeFileSync(to('windows/icon.ico'), ico(await pages([16, 24, 32, 48, 64, 128, 256], either)))
  // 맥은 스스로 자르지 않는 자리에도 쓰이므로 애플 틀의 여백과 둥근 모서리를 넣는다.
  const mac = async size => {
    const body = Math.round(size * 824 / 1024), edge = (size - body) / 2, shape = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${body}" height="${body}"><rect width="${body}" height="${body}" rx="${body * .225}"/></svg>`)
    const cut = await sharp(size <= 32 ? await plain(body) : await resized(master, body)).ensureAlpha().composite([{ input: shape, blend: 'dest-in' }]).png().toBuffer()
    return sharp({ create: { width: size, height: size, channels: 4, background: '#0000' } }).composite([{ input: cut, left: Math.floor(edge), top: Math.floor(edge) }]).png().toBuffer()
  }
  const set = to('mac/LocationQuest.iconset')
  mkdirSync(set, { recursive: true })
  for (const size of [16, 32, 128, 256, 512]) for (const scale of [1, 2]) writeFileSync(join(set, `icon_${size}x${size}${scale > 1 ? '@2x' : ''}.png`), await mac(size * scale))
  execFileSync('iconutil', ['-c', 'icns', set, '-o', to('mac/icon.icns')])
  rmSync(set, { recursive: true })
  writeFileSync(to('apple/AppIcon-1024.png'), master)
  for (const layer of ['background', 'tank']) writeFileSync(to('apple/layers', layer + '.png'), readFileSync(join(source, layer + '.png')))
  console.log('스토어용 아이콘을 만들었습니다: ' + storeFolder)
} else {
  const { full, masked } = await draw(side), master = await flat(full), maskable = await flat(masked)
  mkdirSync(source, { recursive: true })
  for (const [name, data] of Object.entries({ master, maskable, background: full.background, tank: full.tank })) writeFileSync(join(source, name + '.png'), data)
  for (const size of [192, 512]) {
    writeFileSync(`public/icon-${size}.png`, await resized(master, size, true))
    writeFileSync(`public/icon-maskable-${size}.png`, await resized(maskable, size, true))
  }
  writeFileSync('public/apple-touch-icon.png', await resized(master, 180, true))
  writeFileSync('public/icon.svg', favicon)
  writeFileSync('public/favicon.ico', ico(await pages([16, 32, 48], plain)))
}
