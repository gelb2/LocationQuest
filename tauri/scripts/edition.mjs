// 웹과 같은 빌드에서 앱 전용 진입점만 고른다. 맥, 윈도, 아이폰, 아이패드 앱이 함께 쓴다. 웹의 public 폴더에 이 결과를 쓰지 않는다.
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lateLink } from '../web/offline.js';

/** 첫 화면의 HTML 은 스크립트보다 먼저 보인다. 지도 빌드가 `boot.inc` 를 페이지에 넣기 전에 늦을 때의 링크만 앱의 글로 바꾼다. */
function bootMarkup(text) {
  const parts = text.split(/(<a class="boot-late"[^>]*>)[^<]*(?=<\/a>)/);
  if (parts.length !== 3) throw new Error('첫 화면에서 늦을 때의 링크를 한 곳으로 찾지 못했습니다.');
  return parts[0] + parts[1] + lateLink + parts[2];
}

export function appEdition(root, debug) {
  const map = resolve(root, 'game-map/src'), ui = resolve(root, 'game-mode/src/ui');
  const own = fileURLToPath(new URL('../web/', import.meta.url));
  const input = new Map([
    [resolve(map, 'ads/enabled.js'), 'offline.js'],
    [resolve(map, 'boot-city.js'), 'offline.js'],
    [resolve(map, 'shared/opening-words.js'), 'offline.js'],
    [resolve(ui, 'youtube-link.mjs'), 'offline.js'],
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
    name: 'argos-app',
    enforce: 'pre',
    api: { bootMarkup },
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
