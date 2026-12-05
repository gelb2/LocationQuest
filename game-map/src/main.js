// 정본: [그래픽 렌더링](../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../design/RENDERING-STRATEGY-CANON.md)
const configuration = new URLSearchParams(location.search);
if(configuration.get('scene')==='illustration'){
  await import('./illustration-main.js');
}else{
  const { startMappedExplorer } = await import('./mapped/explorer.js');
  startMappedExplorer(configuration);
}
