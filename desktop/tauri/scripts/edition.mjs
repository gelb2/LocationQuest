// 웹과 같은 빌드에서 데스크톱 전용 진입점만 고른다. 웹의 public 폴더에 이 결과를 쓰지 않는다.
import { readFileSync, statSync } from 'node:fs';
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
  const plan = resolve(map, 'battle/operation.js');
  const routes = new Set(debug ? [] : ['./argos-run.js', './operation-plan.js']);
  const required = [...input.keys(), ...[...routes].map(name => resolve(dirname(plan), name)), tracks];
  const pending = new Set();
  return {
    name: 'locationquest-desktop',
    enforce: 'pre',
    buildStart() {
      pending.clear();
      const files = [...required, ...debug ? [] : [plan, resolve(own, 'route.js')],
        ...[...new Set(input.values())].map(name => resolve(own, name))];
      const missing = files.filter(path => !statSync(path, { throwIfNoEntry: false })?.isFile());
      if (missing.length) throw new Error('앱 빌드에 필요한 파일이 없습니다.\n' + missing.join('\n'));
      for (const path of required) pending.add(path);
    },
    buildEnd(error) {
      if (!error && pending.size) throw new Error('이번 앱 빌드에서 쓰이지 않은 파일입니다.\n' + [...pending].join('\n'));
    },
    resolveId(name, importer) {
      if (!importer || !name.startsWith('.') || resolve(importer).startsWith(own)) return;
      const path = resolve(dirname(importer), name);
      const replacement = resolve(importer) === plan && routes.has(name) ? 'route.js' : input.get(path);
      if (!replacement) return;
      pending.delete(path);
      return resolve(own, replacement);
    },
    load(id) {
      if (resolve(id) !== tracks) return;
      const local = JSON.parse(readFileSync(tracks, 'utf8')).filter(item => item.audio && !item.videoId);
      if (!local.length) throw new Error('앱에 넣을 자체 음원이 없습니다.');
      pending.delete(tracks);
      return JSON.stringify(local);
    },
  };
}
