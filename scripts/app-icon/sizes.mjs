// 정본: [앱 아이콘](../../design/UI-CANON.md#앱-아이콘)
// 원본 그림(design/app-icon/master.png)에서 앱마다 쓰는 크기를 만든다. build.mjs 가 파일로 쓰고, 시험이 저장소에 든 것과 견준다.
import { readFileSync } from 'node:fs'
import sharp from 'sharp'

export const favicon = readFileSync(new URL('./favicon.svg', import.meta.url))
/** 웹에는 색을 256가지로 줄인 것(`light`)을 보낸다. */
export const resized = (image, size, light = false) => sharp(image).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9, palette: light }).toBuffer()
/** 위에서 본 단순한 전차. */
export const plain = size => sharp(favicon, { density: 72 * size / 16 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer()
export const pages = (sizes, make) => Promise.all(sizes.map(async size => ({ size, data: await make(size) })))

/** PNG 여러 장을 담은 .ico. */
export function ico(images) {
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
/** 윈도만 32px 까지 단순한 그림을 쓴다. */
export const windowsPicture = (master, size) => size <= 32 ? plain(size) : resized(master, size)
export const windows = async (master, picture = windowsPicture) => ico(await pages([16, 24, 32, 48, 64, 128, 256], size => picture(master, size)))
/** .ico 에 든 PNG 들. */
export const icoPictures = bytes => Array.from({ length: bytes.readUInt16LE(4) }, (_, i) => { const row = 6 + i * 16, from = bytes.readUInt32LE(row + 12); return { size: bytes[row] || 256, data: bytes.subarray(from, from + bytes.readUInt32LE(row + 8)) } })

/** 맥은 스스로 자르지 않는 자리에도 쓰이므로 애플 틀의 여백과 둥근 모서리를 넣는다. */
export async function mac(master, size) {
  const body = Math.round(size * 824 / 1024), edge = (size - body) / 2, shape = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${body}" height="${body}"><rect width="${body}" height="${body}" rx="${body * .225}"/></svg>`)
  const cut = await sharp(await resized(master, body)).ensureAlpha().composite([{ input: shape, blend: 'dest-in' }]).png().toBuffer()
  return sharp({ create: { width: size, height: size, channels: 4, background: '#0000' } }).composite([{ input: cut, left: Math.floor(edge), top: Math.floor(edge) }]).png().toBuffer()
}
/** iconutil 이 받는 [파일 이름, 한 변]. */
export const macFiles = [16, 32, 128, 256, 512].flatMap(size => [1, 2].map(scale => [`icon_${size}x${size}${scale > 1 ? '@2x' : ''}.png`, size * scale]))
/** .icns 에 든 PNG 들. iconutil 은 16px 과 32px(1배)을 PNG 가 아닌 꼴로 담아 여기서는 빠진다. */
export function icnsPictures(bytes) {
  const out = []
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at + 4)) { const data = bytes.subarray(at + 8, at + bytes.readUInt32BE(at + 4)); if (data.toString('latin1', 1, 4) === 'PNG') out.push({ size: data.readUInt32BE(16), data }) }
  return out
}

/** 아이폰과 아이패드가 쓰는 자리마다의 크기(pt)와 배율. 끝의 1024 는 앱스토어가 쓴다. */
const slots = [
  ...[[20, 2], [20, 3], [29, 2], [29, 3], [40, 2], [40, 3], [60, 2], [60, 3]].map(slot => ['iphone', ...slot]),
  ...[[20, 1], [20, 2], [29, 1], [29, 2], [40, 1], [40, 2], [76, 1], [76, 2], [83.5, 2]].map(slot => ['ipad', ...slot]),
  ['ios-marketing', 1024, 1],
]
export const catalog = {
  images: slots.map(([idiom, size, scale]) => ({ filename: `AppIcon-${size * scale}.png`, idiom, scale: scale + 'x', size: `${size}x${size}` })),
  info: { author: 'xcode', version: 1 },
}
export const iosSizes = [...new Set(slots.map(([, size, scale]) => size * scale))]
/** 자르지 않은 네모이고 투명한 곳이 없다. iOS 가 모서리를 자른다. */
export const iosPicture = (master, size) => size === 1024 ? master : resized(master, size)

/** 아틀라스 아이콘의 원본. 전차(브리치)와 본 웹은 design/app-icon/master.png 다. */
export const atlasMaster = 'ios/native/Assets.xcassets/AppIconAtlas.appiconset/AppIcon-1024.png'

/** 저장소에 두는 앱 아이콘의 자리. 시험판과 치트판도 이 그림을 쓴다. */
export const tauri = 'tauri/src-tauri/icons', ios = 'ios/native/Assets.xcassets/AppIcon.appiconset'
/** 타우리가 창의 기본 그림으로 읽는 파일. 투명 채널이 있어야 한다. */
export const windowPicture = master => mac(master, 32)

/** 안드로이드 적응형 아이콘의 밀도마다 한 변(108dp). */
export const androidSizes = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 }
export const androidArt = (product, density) => `android/app/src/${product}/res/mipmap-${density}/ic_launcher_art.png`
/** 그림을 가운데 72dp 에 그대로 두고, 움직이거나 잘릴 때 보이는 바깥 18dp 는 가장자리를 뒤집어 채운다. */
export async function android(master, size) {
  const body = size * 2 / 3, edge = size / 6
  return sharp(await resized(master, body)).extend({ top: edge, bottom: edge, left: edge, right: edge, extendWith: 'mirror' }).png({ compressionLevel: 9 }).toBuffer()
}
