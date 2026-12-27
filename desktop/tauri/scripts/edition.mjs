// 웹과 같은 빌드에서 데스크톱 전용 진입점만 고른다. 웹의 public 폴더에 이 결과를 쓰지 않는다.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function desktopEdition(root, debug) {
  const map = resolve(root, 'game-map/src'), ui = resolve(root, 'game-mode/src/ui');
  const own = fileURLToPath(new URL('../web/', import.meta.url));
  const input = new Map([
    [resolve(map, 'ads/enabled.js'), 'offline.js'],
    [resolve(map, 'boot-city.js'), 'offline.js'],
    [resolve(ui, 'youtube-panel.js'), 'offline.js'],
    [resolve(ui, 'youtube-link.mjs'), 'offline.js'],
    [resolve(ui, 'youtube-account.mjs'), 'offline.js'],
  ]);
  // 치트 앱의 wall.js가 저장을 나눈다. 치트판은 기기의 정식 진행 파일을 열지 않는다.
  if (!debug) {
    input.set(resolve(map, 'shared/storage.js'), 'records.js');
    input.set(resolve(map, 'battle/armory-storage.js'), 'records.js');
  }
  const tracks = resolve(ui, 'music-tracks.json');
  return {
    name: 'locationquest-desktop',
    enforce: 'pre',
    resolveId(name, importer) {
      if (!importer || !name.startsWith('.') || resolve(importer).startsWith(own)) return;
      if (!debug && resolve(importer) === resolve(map, 'battle/operation.js') &&
        (name === './argos-run.js' || name === './operation-plan.js')) return resolve(own, 'route.js');
      const replacement = input.get(resolve(dirname(importer), name));
      if (replacement) return resolve(own, replacement);
    },
    load(id) {
      if (resolve(id) !== tracks) return;
      const local = JSON.parse(readFileSync(tracks, 'utf8')).filter(item => item.audio && !item.videoId);
      if (!local.length) throw new Error('앱에 넣을 자체 음원이 없습니다.');
      return JSON.stringify(local);
    },
  };
}
