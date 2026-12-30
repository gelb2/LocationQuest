import './player-state.js';
import { camera, scene } from '../scene.js';
import { configurePlayerScene } from '../tank/scene-port.js';
import { configureFireClock } from '../weapons/fire-port.js';
import { after, field } from './hook.js';
import { createTargetCounts } from './shot-queue.js';

configurePlayerScene({
  attach: scene.add.bind(scene),
  detach: scene.remove.bind(scene),
  camera,
  createTargetCounts,
  panelEnabled: () => !field.ready || document.body.hasAttribute('data-battle-lab'),
});

configureFireClock({
  get ready() { return field.ready; },
  get id() { return field.id; },
  get seeded() { return field.seeded; },
  get queue() { return field.queue; },
  after,
  get shooter() { return field.shooter; },
  set shooter(unit) { field.shooter = unit; },
  onShot: (kind, fromEnemy, owner) => field.onShot(kind, fromEnemy, owner),
  fireShake: barrel => field.fireShake(barrel),
  muzzle: (at, forward, right, up) => field.muzzle(at, forward, right, up),
  height: (x, z, y) => field.height(x, z, y),
  sees: target => field.sees(target),
  get targetLock() { return field.targetLock; },
});
