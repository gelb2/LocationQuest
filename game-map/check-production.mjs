// Vercel receives the web files, but not the local GIS archive or the R2 tile set.
// Bind the production hand-off to the exact client, place pictures and R2 edition.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function digest(edition) {
  const h = createHash('sha256').update(edition + '\0');
  const files = ['package-lock.json', 'game-map/package.json', 'game-map/index.html', 'game-map/vite.config.js'];
  for (const dir of ['game-map/src', 'src/entities/quest', 'public/places']) {
    for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (f.isFile() && (dir !== 'public/places' || /^seoul-.*\.webp$/.test(f.name))) files.push(join(f.parentPath, f.name));
    }
  }
  for (const f of files.sort()) h.update(f + '\0').update(createHash('sha256').update(readFileSync(f)).digest());
  return h.digest('hex');
}

if (process.argv[2] === 'fingerprint') console.log(digest(process.argv[3] || ''));
else if (process.env.VERCEL_ENV === 'production') {
  const edition = process.env.LQ_MAP_EDITION ?? '';
  if (JSON.parse(readFileSync('map-store.json')).enabled && !/^[0-9a-f]{12}$/.test(edition))
    throw new Error('남산 지도 저장소 판본 누락');
  if (process.env.LQ_NAMSAN_CHECK !== digest(edition)) throw new Error('남산 배포 검사 누락 또는 파일 변경');
}
