// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
// 앱 아이콘을 모두 만든다. 저장소 맨 위에서 `node scripts/app-icon/build.mjs`. 맥에서 돌린다(iconutil).
// 원본은 design/app-icon 에, 웹이 쓰는 파일은 public 에, 맥·윈도·아이폰·아이패드 앱이 쓰는 파일은 tauri/ 와 ios/ 에 쓴다.
// `apps` 를 붙이면 원본을 다시 그리지 않고 앱이 쓰는 파일만 만든다. `store <폴더>` 를 붙이면 스토어용 크기를 그 폴더에 쓴다.
// `variants` 를 붙이면 Atlas 의 맥·윈도 아이콘과 안드로이드 두 앱의 아이콘만 만든다. `apps` 에도 들어 있다.
// `web` 을 붙이면 원본과 앱 파일은 두고 웹의 탭 아이콘, 아틀라스 아이콘, 링크 미리보기 카드를 만든다.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { writeCards } from './cards.mjs'
import { android, androidArt, androidSizes, atlasMaster, catalog, favicon, ico, ios, iosPicture, iosSizes, mac, macFiles, pages, resized, tauri, windowPicture, windows } from './sizes.mjs'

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

/** 맥의 iconutil 로 묶은 .icns 를 `to` 에 쓴다. */
async function icns(master, to) {
  const set = to.replace(/\.icns$/, '.iconset')
  mkdirSync(set, { recursive: true })
  for (const [name, size] of macFiles) writeFileSync(join(set, name), await mac(master, size))
  execFileSync('iconutil', ['-c', 'icns', set, '-o', to])
  rmSync(set, { recursive: true })
}
/** 맥, 윈도, 아이폰, 아이패드 앱이 쓰는 파일을 한 번에 만든다. 남아 있던 다른 그림은 지운다. */
async function apps(master) {
  for (const folder of [tauri, ios]) { rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true }) }
  writeFileSync(join(tauri, '32x32.png'), await windowPicture(master))
  writeFileSync(join(tauri, 'icon.ico'), await windows(master))
  await icns(master, join(tauri, 'icon.icns'))
  writeFileSync(join(ios, 'Contents.json'), JSON.stringify(catalog, null, 2) + '\n')
  for (const size of iosSizes) writeFileSync(join(ios, `AppIcon-${size}.png`), await iosPicture(master, size))
  await variants(master)
}

/** 두 앱으로 나눠 까는 플랫폼의 아이콘. 데스크톱 Breach 는 위의 기본 아이콘을 쓴다. */
async function variants(master) {
  const atlas = readFileSync(atlasMaster), folder = join(tauri, 'atlas')
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, '32x32.png'), await windowPicture(atlas))
  // 작은 크기의 전차 그림은 Breach 의 것이라 Atlas 는 모든 크기에 자기 그림을 쓴다.
  writeFileSync(join(folder, 'icon.ico'), await windows(atlas, resized))
  await icns(atlas, join(folder, 'icon.icns'))
  for (const [product, art] of Object.entries({ atlas, breach: master })) for (const [density, size] of Object.entries(androidSizes)) {
    const to = androidArt(product, density)
    mkdirSync(join(to, '..'), { recursive: true })
    writeFileSync(to, await android(art, size))
  }
}

/** 웹의 탭 아이콘과 아틀라스 아이콘, 링크 미리보기 카드. 앱 아이콘과 같은 그림이다. */
async function web(master) {
  const atlas = readFileSync(atlasMaster), tab = picture => pages([16, 32, 48], size => resized(picture, size)).then(ico)
  writeFileSync('public/favicon.ico', await tab(master))
  mkdirSync('public/icons/atlas', { recursive: true })
  writeFileSync('public/icons/atlas/favicon.ico', await tab(atlas))
  for (const [name, size] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) writeFileSync(`public/icons/atlas/${name}.png`, await resized(atlas, size, true))
  await writeCards({ main: master, atlas, breach: master }, 'public/share/cards')
}

if (command === 'store') {
  if (!storeFolder) throw new Error('스토어용 파일을 쓸 폴더를 적습니다.')
  const master = readFileSync(join(source, 'master.png')), to = (...path) => join(storeFolder, ...path)
  for (const folder of ['steam', 'windows', 'mac', 'apple/layers']) mkdirSync(to(folder), { recursive: true })
  writeFileSync(to('steam/community-184.jpg'), await sharp(master).resize(184, 184, { kernel: 'lanczos3' }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer())
  writeFileSync(to('steam/shortcut-512.png'), await resized(master, 512))
  writeFileSync(to('windows/icon.ico'), await windows(master))
  await icns(master, to('mac/icon.icns'))
  writeFileSync(to('apple/AppIcon-1024.png'), master)
  for (const layer of ['background', 'tank']) writeFileSync(to('apple/layers', layer + '.png'), readFileSync(join(source, layer + '.png')))
  console.log('스토어용 아이콘을 만들었습니다: ' + storeFolder)
} else if (command === 'web') {
  await web(readFileSync(join(source, 'master.png')))
  console.log('웹 아이콘과 공유 카드를 만들었습니다: public')
} else if (command === 'variants') {
  await variants(readFileSync(join(source, 'master.png')))
  console.log('두 앱의 아이콘을 만들었습니다: ' + [join(tauri, 'atlas'), 'android/app/src'].join(', '))
} else if (command === 'apps') {
  await apps(readFileSync(join(source, 'master.png')))
  console.log('앱 아이콘을 만들었습니다: ' + [tauri, ios].join(', '))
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
  await web(master)
  await apps(master)
}
