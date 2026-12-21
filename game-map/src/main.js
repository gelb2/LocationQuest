// 정본: [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
import { mountBoot } from './boot.js';
import { hasMapEntry } from '../../src/shared/server/map-entry.mjs';

const configuration = new URLSearchParams(location.search);
const boot = !hasMapEntry(configuration) && (location.pathname === '/' || location.pathname === '/game-map/home.html')
  ? mountBoot() : undefined;
document.body.dataset.entryReady = '';
if (boot) {
  configuration.set('city', 'seoul');
  configuration.set('region', 'yongsan');
  configuration.set('view', '3d');
} else if (document.body.hasAttribute('data-boot')) {
  document.getElementById('boot')?.remove();
  delete document.body.dataset.boot;
}

let opening;
function open() {
  opening ??= import('./mapped/explorer.js').then(({ startMappedExplorer }) => {
    startMappedExplorer(configuration, boot);
    // 정지 그림, 측정, 다른 화면 안에 연 지도에는 음악 플레이어를 두지 않는다.
    if (window.top === window && !['still', 'measure', 'board'].some(name => configuration.has(name))) {
      (window.requestIdleCallback ?? setTimeout)(async () => {
        const { mountMusicPlayer } = await import('../../game-mode/src/ui/music-player.js');
        mountMusicPlayer(document.querySelector('.stage'), { collapsed: true, bounded: configuration.has('battle') });
      });
    }
  });
  return opening;
}

if (configuration.get('scene') === 'illustration') await import('./illustration-main.js');
else if (boot && !boot.looking) boot.choose = open;
else await open();
