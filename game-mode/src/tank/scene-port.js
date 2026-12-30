const pendingAttach = [], pendingReady = [];
const fallback = {
  attach(object) { pendingAttach.push(object); },
  detach(object) { const i = pendingAttach.indexOf(object); if (i !== -1) pendingAttach.splice(i, 1); },
  panelEnabled: () => false,
};
export let playerScene = fallback;

export function onPlayerSceneReady(run) {
  if (playerScene !== fallback) run(playerScene);
  else pendingReady.push(run);
}

export function configurePlayerScene(scene) {
  playerScene = scene;
  for (const object of pendingAttach.splice(0)) scene.attach(object);
  for (const run of pendingReady.splice(0)) run(scene);
}
