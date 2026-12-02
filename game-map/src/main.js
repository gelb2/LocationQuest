const configuration = new URLSearchParams(location.search);
if(configuration.get('scene')==='illustration'){
  await import('./illustration-main.js');
}else{
  const { startMappedExplorer } = await import('./mapped/explorer.js');
  startMappedExplorer(configuration);
}
