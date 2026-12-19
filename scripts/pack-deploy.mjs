// 배포에 올리는 양을 줄인다: 광주 지도 자료(game-map/public의 tiles·data·rings)를 gzip 사본으로 만들고, 그 원본은 올리지 않게 한다.
// 지도는 압축본을 먼저 받으므로(src/mapped/load-scene.js) 배포본에 원본이 없어도 같은 자료를 읽는다. 저장소의 원본은 그대로 있다.
// 저장소의 도시(서울)는 R2로 가서 배포본에 들어가지 않는다.
//   node scripts/pack-deploy.mjs          사본을 만들고 .vercelignore에 더할 줄(원본 경로)을 표준 출력에 적는다
//   node scripts/pack-deploy.mjs --clean  사본을 지운다
// [배포](../INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = new URL('..', import.meta.url).pathname, clean = process.argv.includes('--clean')
let plain = 0, packed = 0
for (const folder of ['tiles', 'data', 'rings'].map(name => 'game-map/public/' + name)) {
  if (!existsSync(join(root, folder))) continue
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) for (const file of entry.isDirectory() ? readdirSync(join(root, folder, entry.name)) : []) {
    const path = `${folder}/${entry.name}/${file}`
    if (clean) { if (/^[a-z]+-[0-9a-f]{12}\.json\.gz$/u.test(file)) rmSync(join(root, path)); continue }
    if (!/^[a-z]+-[0-9a-f]{12}\.json$/u.test(file)) continue
    const bytes = readFileSync(join(root, path)), small = gzipSync(bytes, { level: 9 })
    // 지도는 원본보다 큰 압축본을 받지 않는다. 작은 파일은 원본으로 간다.
    if (small.length >= bytes.length) continue
    writeFileSync(join(root, path + '.gz'), small)
    plain += bytes.length; packed += small.length
    console.log('/' + path)
  }
}
if (!clean) console.error(`광주 지도 자료 ${(plain / 1e6).toFixed(1)}MB를 ${(packed / 1e6).toFixed(1)}MB로 줄여 올린다`)
