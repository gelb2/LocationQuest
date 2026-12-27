import assert from 'node:assert/strict'
import test from 'node:test'
import { askFirst, besideWorker, forGood, mapFileKeeping, staticFileKeeping, stuckFiles } from './keep.mjs'

test('이름에 해시가 든 파일은 다시 받지 않는다', () => {
  for (const path of ['/game-map/assets/main-BTuovJAt.js', '/game-map/data/gosan/ground-b35fe106ebc0.bin.gz', '/game-map/tiles/9_9/roads-0a1b2c3d4e5f.bin.gz', '/game-mode/assets/index-uBC-50OB.js', '/game-mode/audio/ost/ArgosOST01-d73325321113.m4a'])
    assert.equal(staticFileKeeping(path), forGood, path)
  assert.equal(mapFileKeeping('/game-map/cities/seoul/far/block-d3aa3aae1c20.bin'), forGood)
  assert.equal(mapFileKeeping('/game-map/cities/seoul/buildings/models/1b0cf14b6a60.json.gz'), forGood)
})

test('이름이 그대로인 파일은 열 때마다 바뀌었는지 묻는다', () => {
  for (const path of ['/game-map/home.html', '/game-map/battle-prefetch.json', '/game-map/data/gosan/manifest.json', '/game-map/tiles/index.json', '/game-map/entry/seoul.webp',
    '/game-map/assets/footbridge.glb', '/game-map/assets/facades/finish-color-block.webp', '/game-map/assets/surfaces/concrete-diff.bc1.ktx.gz', '/game-mode/audio/sounds.json', '/game-mode/audio/sfx/BulletHit_concrete_v2.ogg', '/icon.svg', '/icon-192.png', '/icon-maskable-512.png'])
    assert.equal(staticFileKeeping(path), askFirst, path)
  assert.equal(mapFileKeeping('/game-map/cities/seoul/tiles/index.json'), askFirst)
  assert.equal(mapFileKeeping('/game-map/cities/seoul/far/han.r11.gz'), askFirst)
})

test('서울의 묶음과 목록은 워커를 거치지 않는 정적 파일이고, 낱개 조각과 건물 파일은 싣지 않는다', () => {
  for (const path of ['flight/1_1-0a1b2c3d4e5f.bin', 'starts/-12_-1-0a1b2c3d4e5f.bin', 'wide/3_-2-0a1b2c3d4e5f.bin', 'tiles/index.json', 'buildings/current.json', 'data/jongno/manifest.json', 'navigation/roads.bin.gz', 'far/han.r11.gz', 'rest/1_1-0a1b2c3d4e5f.bin', 'lists/all-0a1b2c3d4e5f.bin', 'tiles/bundles.json', 'tiles/areas.json', 'far/block-d3aa3aae1c20.bin', 'data/jongno/places-0a1b2c3d4e5f.json.gz'])
    assert.ok(besideWorker(path), path)
  for (const path of ['tiles/-12_-1/roads-0a1b2c3d4e5f.bin.gz', 'buildings/meshes/1_1-0a1b2c3d4e5f.bin.gz', 'buildings/models/0a1b2c3d4e5f.json.gz', 'buildings/tiles/-1_2-0a1b2c3d4e5f.json.gz'])
    assert.ok(!besideWorker(path), path)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/flight/1_1-0a1b2c3d4e5f.bin'), forGood)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/starts/-12_-1-0a1b2c3d4e5f.bin'), forGood)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/wide/3_-2-0a1b2c3d4e5f.bin'), forGood)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/rest/3_-2-0a1b2c3d4e5f.bin'), forGood)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/lists/all-0a1b2c3d4e5f.bin'), forGood)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/tiles/index.json'), askFirst)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/tiles/bundles.json'), askFirst)
  assert.equal(staticFileKeeping('/game-map/cities/seoul/data/jongno/manifest.json'), askFirst)
})

test('이름이 그대로인데 다시 묻지 않는 파일을 찾아낸다', () => {
  assert.deepEqual(stuckFiles(['/game-map/assets/main-BTuovJAt.js', '/game-map/tiles/9_9/roads.bin', '/game-map/tiles/index.json']), ['/game-map/tiles/9_9/roads.bin'])
})
