import { mountBoot } from './boot.js';
// 정본: [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
const boot = mountBoot();
const configuration = new URLSearchParams(location.search);
if(boot){
  configuration.set('city','seoul');
  configuration.set('region','yongsan');
  configuration.set('view','3d');
}
if(configuration.get('scene')==='illustration'){
  await import('./illustration-main.js');
}else{
  const { startMappedExplorer } = await import('./mapped/explorer.js');
  startMappedExplorer(configuration, boot);
  // 음악 플레이어는 지도가 뜬 뒤에 받는다. 정지 그림, 측정, 다른 화면 안에 연 지도에는 두지 않는다.
  if(window.top===window&&!['still','measure','board'].some(name=>configuration.has(name)))
    (window.requestIdleCallback??setTimeout)(()=>import('../../game-mode/src/ui/music-player.js').then(({mountMusicPlayer})=>mountMusicPlayer(document.querySelector('.stage')??document.body,{collapsed:configuration.has('battle'),bounded:configuration.has('battle')})));
}
