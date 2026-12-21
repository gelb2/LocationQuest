// 정본: [클라우드플레어 워커](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
// Vite가 광주의 JSON과 gzip을 같은 빌드에 쓴다. 워커에 실을 사본만 정리한다.
import { lstatSync, readdirSync, readFileSync, realpathSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

export function packWorkerMap(project) {
  const root = join(realpathSync(project), '.open-next', 'assets', 'game-map')
  if (realpathSync(root) !== root) throw new Error('지도 빌드 폴더가 다른 경로를 가리킵니다')
  const remove = []
  let plain = 0, packed = 0
  for (const layer of ['tiles', 'data', 'rings']) {
    const folder = join(root, layer)
    if (!lstatSync(folder).isDirectory()) throw new Error('지도 빌드 폴더가 없습니다. ' + layer)
    for (const region of readdirSync(folder, { withFileTypes: true })) {
      if (!region.isDirectory()) continue
      const dir = join(folder, region.name)
      for (const file of readdirSync(dir, { withFileTypes: true })) {
        if (!file.isFile() || !/^[a-z]+-[0-9a-f]{12}\.json$/u.test(file.name)) continue
        const path = join(dir, file.name)
        const gzip = path + '.gz'
        if (!lstatSync(gzip).isFile()) throw new Error('압축한 지도 파일이 없습니다. ' + gzip)
        const bytes = readFileSync(path), small = readFileSync(gzip)
        if (!gunzipSync(small).equals(bytes)) throw new Error('지도 원본과 압축본이 다릅니다. ' + path)
        // 지도는 압축본을 원본 크기까지만 받는다. 더 커진 파일은 원본도 남긴다.
        if (small.length >= bytes.length) continue
        plain += bytes.length
        packed += small.length
        remove.push(path)
      }
    }
  }
  // 대조 중 하나라도 실패했다면 다른 조각도 바꾸지 않는다.
  for (const path of remove) unlinkSync(path)
  return { files: remove.length, plain, packed }
}
