const pendingPublish = [], pendingDefine = [];
export let motion, view, controls, targeting, timing;
let publishTarget, defineTarget;

export function publish(key, value) {
  if (publishTarget) publishTarget(key, value);
  else pendingPublish.push([key, value]);
}

export function define(key, descriptor) {
  if (defineTarget) defineTarget(key, descriptor);
  else pendingDefine.push([key, descriptor]);
}

export function configurePlayerState(state) {
  ({ motion, view, controls, targeting, timing, publish: publishTarget, define: defineTarget } = state);
  for (const [key, value] of pendingPublish.splice(0)) publishTarget(key, value);
  for (const [key, descriptor] of pendingDefine.splice(0)) defineTarget(key, descriptor);
}
