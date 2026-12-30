import { execFileSync } from 'node:child_process';
import { globSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isModuleTestFile, isProductModuleFile, modeOf, modes, moduleAllowed, moduleOf,
  modulePublicFiles, moduleSourceRoots,
} from './map-structure/layers.mjs';

// Node 22 exposes V8's module parser behind this flag. The child only parses sources.
const readModules = String.raw`
  import { readdirSync, readFileSync } from 'node:fs';
  import { SourceTextModule } from 'node:vm';

  const graph = [];
  for (const folder of ['game-map/src', 'game-mode/src']) {
    for (const file of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || !/\.m?js$/.test(file.name) || /\.(test|fixture)\./.test(file.name)) continue;
      const name = (file.parentPath + '/' + file.name).replaceAll('\\', '/');
      try {
        const module = new SourceTextModule(readFileSync(name, 'utf8'), { identifier: name });
        graph.push([name, module.dependencySpecifiers]);
      } catch (error) {
        console.error(name + ': ' + error.message);
        process.exit(1);
      }
    }
  }
  process.stdout.write(JSON.stringify(graph));
`;

const sourcePath = /^(?:game-map|game-mode)\/src\//u;
const modeFolder = /^(?:game-mode\/|game-map\/src\/(?:battle|cheat|explore)\/)/u;

function targetOf(from, specifier, files) {
  const path = specifier.replace(/[?#].*$/u, '');
  let to;
  if (path.startsWith('.')) to = posix.join(posix.dirname(from), path);
  else if (path.startsWith('/src/')) to = from.split('/')[0] + posix.normalize(path);
  else if (path.startsWith('/')) to = posix.normalize(path).slice(1);
  else return;
  if (!sourcePath.test(to) && !to.startsWith('game-mode/')) return;
  if (files.has(to) || posix.extname(to)) return to;
  return [to + '.mjs', to + '.js', posix.join(to, 'index.mjs'), posix.join(to, 'index.js')].find(file => files.has(file)) ?? to;
}

function targetMode(file, files) {
  if (!sourcePath.test(file)) return 'game';
  // A same-named JSON sidecar follows its source module's layer (navigation-avoid.js).
  const owner = file.slice(0, -5) + '.js';
  return modeOf(file.endsWith('.json') && files.has(owner) ? owner : file);
}

/** Static ESM imports and re-exports in the map and game product source trees. */
export function analyzeAppIsolation(root) {
  const graph = new Map(JSON.parse(execFileSync(process.execPath, [
    '--experimental-vm-modules', '--no-warnings', '--input-type=module', '--eval', readModules,
  ], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })));
  const violations = [], starts = [], commonUsers = new Map();
  for (const from of [...graph.keys()].sort()) {
    const fromMode = modeOf(from);
    const imports = { common: [], explore: [], game: [], app: [] };
    const targets = new Set(graph.get(from).map(specifier => targetOf(from, specifier, graph)));
    targets.delete(undefined);
    for (const to of [...targets].sort()) {
      const toMode = targetMode(to, graph);
      imports[toMode].push(to);
      if (!modes[fromMode].includes(toMode)) violations.push({ from, to, fromMode, toMode });
      if (toMode === 'common' && fromMode !== 'common') {
        if (!commonUsers.has(to)) commonUsers.set(to, new Set());
        commonUsers.get(to).add(fromMode);
      }
    }
    if (fromMode === 'app') starts.push({ file: from, imports });
  }
  const common = [...commonUsers.keys()].sort().flatMap(file => {
    const users = commonUsers.get(file);
    const inModeFolder = modeFolder.test(file);
    return inModeFolder || (users.has('explore') && users.has('game'))
      ? [{ file, usedBy: [...users].sort(), inModeFolder }] : [];
  });
  return { filesScanned: graph.size, violations, coupling: { common, starts } };
}

// 82e400ada. Each row is kind, importer, resolved target, and occurrence count (one if omitted).
// Remove entries when their imports are removed. The Vite aliases use their resolved targets.
const step2Baseline = `
static game-map/src/battle/boards.js game-map/src/ads/sites.js
dynamic game-map/src/battle/on-page/plan.js game-map/src/sound/ambience-synth.js
dynamic game-map/src/battle/on-page/prefetch.js game-map/src/sound/ambience-synth.js
static game-map/src/boot.js game-map/src/battle/on-page/kept.js
dynamic game-map/src/main.js game-map/src/battle/course-editor.js
static game-map/src/main.js game-map/src/battle/on-page/kept.js
static game-map/src/main.js game-map/src/battle/panels.js
dynamic game-map/src/main.js game-map/src/illustration-main.js
static game-map/src/main.js game-map/src/shared/seoul-events.js
dynamic game-map/src/main.js game-mode/src/ui/music-player.js
static game-map/src/main.js game-mode/src/ui/music-recovery.mjs
dynamic game-map/src/mapped/explorer.js game-map/src/battle/on-map/index.js
static game-map/src/mapped/explorer.js game-map/src/battle/on-page/keeper.js
static game-map/src/mapped/explorer.js game-map/src/battle/on-page/plan.js
static game-map/src/mapped/explorer.js game-map/src/battle/on-page/prefetch.js
static game-map/src/mapped/explorer.js game-map/src/battle/on-page/stage.js
static game-map/src/mapped/explorer.js game-map/src/battle/opening/index.js
static game-map/src/mapped/explorer.js game-map/src/explore/index.js
static game-map/src/mapped/explorer.js game-map/src/mapped/day-clock.js
static game-map/src/mapped/explorer.js game-map/src/mapped/explore-chrome.js
static game-map/src/mapped/explorer.js game-map/src/mapped/opening/across.js
static game-map/src/mapped/explorer.js game-map/src/mapped/opening/pin-view.js
static game-map/src/mapped/explorer.js game-map/src/mapped/overlay.js
dynamic game-map/src/mapped/explorer.js game-map/src/pixel-real/map.js
static game-map/src/mapped/explorer.js game-map/src/world-real/camera/explore-zoom.js
static game-map/src/mapped/explorer.js game-mode/src/ui/soundtrack.js
static game-map/src/mapped/explorer.js public/source-reader/history.mjs
static game-map/src/mapped/frame-loop.js game-map/src/shared/visit-frames.js
static game-map/src/pictures/astc-rgba.js game-mode/src/enemies/factory/astc.js
static game-map/src/pixel-real/ad-flight.js game-map/src/pixel-real/projection.js
static game-map/src/pixel-real/ad-propellers.js game-map/src/pixel-real/projection.js
static game-map/src/pixel-real/ads.js game-map/src/pixel-real/city-world.js
static game-map/src/pixel-real/ads.js game-map/src/pixel-real/projection.js
static game-map/src/pixel-real/city-ground.js game-map/src/pixel-real/ad-roofs.js
static game-map/src/pixel-real/city-painter.js game-map/src/pixel-real/ad-roofs.js
static game-map/src/pixel-real/map.js game-map/src/pixel-real/ads.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/de.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/en.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/explore/de.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/explore/en.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/explore/ja.js
dynamic game-map/src/shared/copy/index.js game-map/src/shared/copy/ja.js
static game-map/src/shared/draw-rules.js game-map/src/shared/draw-battle.js
static game-map/src/shared/draw-rules.js game-map/src/shared/draw-explore.js
static game-map/src/world-real/camera.js game-map/src/world-real/camera/explore-zoom.js
static game-map/src/world-real/camera/approach.js game-map/src/world-real/camera/explore-zoom.js
static game-map/src/world-real/camera/hand-over.js game-map/src/world-real/camera/explore-zoom.js
static game-map/src/world-real/camera/two-fingers.js game-map/src/world-real/camera/explore-zoom.js
static game-map/src/world-real/hanok.js game-map/src/world-real/gate-ruin.js
static game-map/src/world-real/map.js game-map/src/world-real/map/billboards.js
static game-map/src/world-real/map.js game-map/src/world-real/map/marks.js
static game-map/src/world-real/map.js game-map/src/world-real/map/tour-editor.js
static game-map/src/world-real/map.js game-map/src/world-real/map/view.js
static game-map/src/world-real/picture-worker.js game-mode/src/enemies/factory/astc.js
static game-map/src/world-real/tile-world.js game-map/src/ads/enabled.js
static game-map/src/world-real/tile-world.js game-map/src/world-real/launch-files.js
`;

const step3Baseline = `
static game-map/src/battle/argos/saved.js game-map/src/battle/copy/talks.js
static game-map/src/battle/argos/saved.js game-map/src/battle/copy/ticker.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/chapters.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/combat-radio.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/journey.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/log.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/memories.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/phrases.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/radio.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/replies.js
static game-map/src/battle/argos/state.js game-map/src/battle/argos/unread.js
static game-map/src/battle/argos/state.js game-map/src/battle/copy/argos.js
static game-map/src/battle/argos/state.js game-map/src/battle/copy/ticker.js
static game-map/src/battle/as03-appearance.js game-map/src/battle/merge.js
static game-map/src/battle/as03-appearance.js game-map/src/battle/three.js
static game-map/src/battle/as03-model.js game-map/src/battle/coarse.js
static game-map/src/battle/as03-model.js game-map/src/battle/fade-paint.js
static game-map/src/battle/as03-model.js game-map/src/battle/merge.js
static game-map/src/battle/escort-draw.js game-map/src/battle/lens-sight.js
static game-map/src/battle/escort-draw.js game-map/src/battle/merge.js
static game-map/src/battle/escort-draw.js game-map/src/battle/stage.js
static game-map/src/battle/escort-draw.js game-map/src/battle/unit-cards.js
static game-map/src/battle/escort-draw.js game-map/src/battle/unit-draw-list.js
static game-map/src/battle/escort-draw.js game-map/src/battle/unit-draw-sight.js
static game-map/src/battle/escort-lights.js game-map/src/battle/three.js
static game-map/src/battle/escort-parts.js game-map/src/battle/coarse.js
static game-map/src/battle/escort-parts.js game-map/src/battle/merge.js
static game-map/src/battle/escort-parts.js game-map/src/battle/unit-cards.js
static game-map/src/battle/escort-slim.js game-mode/src/enemies/factory/slim-list.js
static game-map/src/battle/flak.js game-map/src/battle/dust.js
static game-map/src/battle/flak.js game-map/src/battle/effect-rows.js
static game-map/src/battle/flak.js game-map/src/battle/effect-view.js
static game-map/src/battle/flak.js game-map/src/battle/puff-rim.js
static game-map/src/battle/flak.js game-mode/src/field/hook.js
static game-map/src/battle/iff-spoof.js game-map/src/battle/copy/argos.js
static game-map/src/battle/iff-spoof.js game-map/src/battle/copy/ticker.js
static game-map/src/battle/index.js game-map/src/battle/argos/index.js
static game-map/src/battle/index.js game-map/src/battle/armory.js
static game-map/src/battle/index.js game-map/src/battle/breach-hud.js
static game-map/src/battle/index.js game-map/src/battle/command.js
static game-map/src/battle/index.js game-map/src/battle/contacts.js
static game-map/src/battle/index.js game-map/src/battle/copy/ticker.js
static game-map/src/battle/index.js game-map/src/battle/debrief-panel.js
dynamic game-map/src/battle/index.js game-map/src/battle/gun-camera.js
static game-map/src/battle/index.js game-map/src/battle/hud.js
static game-map/src/battle/index.js game-map/src/battle/idle.js
static game-map/src/battle/index.js game-map/src/battle/ink.js
static game-map/src/battle/index.js game-map/src/battle/lock-overlay.js
dynamic game-map/src/battle/index.js game-map/src/battle/navigation-hud.js
dynamic game-map/src/battle/index.js game-map/src/cheat/index.js
dynamic game-map/src/battle/index.js game-mode/src/input/pointer.js
static game-map/src/battle/index.js game-mode/src/ui/frame-meter.js
dynamic game-map/src/battle/index.js game-mode/src/ui/lab.js
dynamic game-map/src/battle/index.js game-mode/src/ui/panel.js
dynamic game-map/src/battle/on-map/entry.js game-map/src/battle/operation.js
static game-map/src/battle/on-map/index.js game-map/src/battle/on-map/armory.js
static game-map/src/battle/on-page/course-tiles.js game-map/src/battle/operation.js
static game-map/src/battle/operation-plan.js game-map/src/battle/copy/argos.js
static game-map/src/battle/own-places.js game-map/src/battle/copy/slots.js
static game-map/src/battle/player-draw.js game-map/src/battle/coarse.js
static game-map/src/battle/player-draw.js game-map/src/battle/fade-paint.js
static game-map/src/battle/player-draw.js game-map/src/battle/lens-sight.js
static game-map/src/battle/player-draw.js game-map/src/battle/stage.js
static game-map/src/battle/player-draw.js game-map/src/battle/unit-cards.js
static game-map/src/battle/player-near.js game-map/src/battle/merge.js
static game-map/src/battle/player-near.js game-map/src/battle/pose-paint.js
static game-map/src/battle/player-near.js game-map/src/battle/unit-draw-pose.js
static game-map/src/battle/player-shape.js game-map/src/battle/merge.js
static game-map/src/battle/precision-draw.js game-map/src/battle/effect-view.js
static game-map/src/battle/precision-draw.js game-map/src/battle/stage.js
static game-map/src/battle/precision-draw.js game-map/src/battle/unit-draw-sight.js
static game-map/src/battle/precision-draw.js game-mode/src/enemies/jet-path.js
static game-map/src/battle/precision-pass.js game-mode/src/enemies/jet-path.js
static game-map/src/battle/precision-strike.js game-mode/src/enemies/jet-path.js
static game-map/src/battle/recoil.js game-mode/src/field/hook.js
static game-map/src/battle/recoil.js game-mode/src/late.js
static game-map/src/battle/roads/attackers.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/attackers.js game-mode/src/escort/foe.js
static game-map/src/battle/roads/attackers.js game-mode/src/field/hook.js
static game-map/src/battle/roads/attackers.js game-mode/src/late.js
static game-map/src/battle/roads/attackers.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/blocked.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/blocked.js game-mode/src/field/hook.js
static game-map/src/battle/roads/drive.js game-map/src/battle/roads/seat.js
static game-map/src/battle/roads/drive.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/drive.js game-mode/src/escort/foe.js
static game-map/src/battle/roads/drive.js game-mode/src/field/hook.js
static game-map/src/battle/roads/drive.js game-mode/src/late.js
static game-map/src/battle/roads/drive.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/drive.js three
static game-map/src/battle/roads/fly.js game-mode/src/escort/foe.js
static game-map/src/battle/roads/fly.js game-mode/src/field/hook.js
static game-map/src/battle/roads/fly.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/fly.js three
static game-map/src/battle/roads/level.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/level.js game-mode/src/field/hook.js
static game-map/src/battle/roads/level.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/retire.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/retire.js game-mode/src/field/hook.js
static game-map/src/battle/roads/retire.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/spawns.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/spawns.js game-mode/src/enemies/meshes.js
static game-map/src/battle/roads/spawns.js game-mode/src/field/hook.js
static game-map/src/battle/roads/spawns.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/spots.js game-map/src/battle/road-spawn.js
static game-map/src/battle/roads/spots.js game-map/src/battle/scene.js
static game-map/src/battle/roads/spots.js game-mode/src/enemies/assets.js
static game-map/src/battle/roads/spots.js game-mode/src/field/hook.js
static game-map/src/battle/roads/spots.js game-mode/src/tank/hull.js
static game-map/src/battle/roads/spots.js three
static game-map/src/battle/rod-lumps.js game-map/src/battle/effect-view.js
static game-map/src/battle/rod-lumps.js game-map/src/battle/puff-rim.js
static game-map/src/battle/rods.js game-map/src/battle/effect-view.js
static game-map/src/battle/rods.js game-map/src/battle/puff-rim.js
static game-map/src/battle/rods.js game-mode/src/audio/index.js
static game-map/src/battle/rods.js game-mode/src/effects/spawn.js
static game-map/src/battle/rods.js game-mode/src/enemies/assets.js
static game-map/src/battle/rods.js game-mode/src/enemies/combat.js
static game-map/src/battle/rods.js game-mode/src/field/hook.js
static game-map/src/battle/rods.js game-mode/src/late.js
static game-map/src/battle/rods.js game-mode/src/world/buildings.js
static game-map/src/battle/salvo-art.js game-map/src/battle/effect-view.js
static game-map/src/battle/salvo-art.js game-map/src/battle/puff-rim.js
static game-map/src/battle/salvo-body.js game-map/src/battle/coarse.js
static game-map/src/battle/salvo-body.js game-map/src/battle/effect-view.js
static game-map/src/battle/salvo-body.js game-map/src/battle/stage.js
static game-map/src/battle/salvo-body.js game-map/src/battle/three.js
static game-map/src/battle/salvo-body.js game-map/src/battle/unit-draw-sight.js
static game-map/src/battle/target-lock.js game-map/src/battle/hints.js
static game-map/src/battle/unit-cards.js game-map/src/battle/stage.js
static game-map/src/battle/unit-cards.js game-map/src/battle/three.js
static game-map/src/battle/unit-copy.js game-map/src/battle/fade-paint.js
static game-map/src/battle/unit-draw-bars.js game-map/src/battle/three.js
static game-map/src/battle/unit-draw-paint.js game-map/src/battle/merge.js
static game-map/src/battle/unit-draw.js game-map/src/battle/shadow-sight.js
static game-map/src/battle/unit-preparation.js game-map/src/battle/loading.js
static game-map/src/battle/unit-preparation.js game-map/src/battle/waves.js
static game-map/src/battle/unit-preparation.js game-mode/src/field/hook.js
static game-map/src/battle/waves.js game-map/src/battle/argos-course.js
static game-mode/src/effects/falling-wrecks.js game-map/src/battle/three.js
static game-mode/src/effects/falling-wrecks.js game-mode/src/effects/spawn.js
static game-mode/src/effects/falling-wrecks.js game-mode/src/enemies/combat.js
static game-mode/src/effects/falling-wrecks.js game-mode/src/field/hook.js
static game-mode/src/effects/falling-wrecks.js game-mode/src/world/buildings.js
static game-mode/src/effects/falling-wrecks.js game-mode/src/world/terrain.js
static game-mode/src/enemies/assets.js game-map/src/battle/scene.js
static game-mode/src/enemies/assets.js game-map/src/battle/three.js
static game-mode/src/enemies/assets.js game-mode/src/late.js
static game-mode/src/enemies/assets.js game-mode/src/tank/materials.js
static game-mode/src/enemies/assets.js game-mode/src/tank/modules.js
static game-mode/src/enemies/assets.js game-mode/src/weapons/catalog.js
static game-mode/src/enemies/assets.js game-mode/src/world/buildings.js
static game-mode/src/enemies/combat.js game-map/src/battle/scene.js
static game-mode/src/enemies/combat.js game-map/src/battle/three.js
static game-mode/src/enemies/combat.js game-mode/src/audio/index.js
static game-mode/src/enemies/combat.js game-mode/src/effects/spawn.js
static game-mode/src/enemies/combat.js game-mode/src/enemies/assets.js
static game-mode/src/enemies/combat.js game-mode/src/enemies/meshes.js
static game-mode/src/enemies/combat.js game-mode/src/enemies/wrecks.js
static game-mode/src/enemies/combat.js game-mode/src/field/hook.js
static game-mode/src/enemies/combat.js game-mode/src/late.js
static game-mode/src/enemies/combat.js game-mode/src/tank/hull.js
static game-mode/src/enemies/combat.js game-mode/src/tank/modules.js
static game-mode/src/enemies/combat.js game-mode/src/weapons/added-shots.js
static game-mode/src/enemies/combat.js game-mode/src/weapons/catalog.js
static game-mode/src/enemies/combat.js game-mode/src/weapons/guns.js
static game-mode/src/enemies/combat.js game-mode/src/world/buildings.js
static game-mode/src/enemies/combat.js game-mode/src/world/terrain.js
static game-mode/src/enemies/crush.js game-map/src/battle/three.js
static game-mode/src/enemies/crush.js game-mode/src/audio/index.js
static game-mode/src/enemies/crush.js game-mode/src/effects/spawn.js
static game-mode/src/enemies/crush.js game-mode/src/enemies/assets.js
static game-mode/src/enemies/crush.js game-mode/src/late.js
static game-mode/src/enemies/crush.js game-mode/src/tank/hull.js
static game-mode/src/enemies/crush.js game-mode/src/tank/steering.js
static game-mode/src/enemies/factory/unit.js game-map/src/battle/three.js
static game-mode/src/enemies/factory/unit.js game-mode/src/tank/materials.js
static game-mode/src/enemies/factory/unit.js game-mode/src/tank/track-bound.js
static game-mode/src/enemies/fcs-line.js game-map/src/battle/three.js
static game-mode/src/enemies/gunfire.js game-map/src/battle/three.js
static game-mode/src/enemies/gunfire.js game-mode/src/audio/index.js
static game-mode/src/enemies/gunfire.js game-mode/src/effects/spawn.js
static game-mode/src/enemies/gunfire.js game-mode/src/enemies/assets.js
static game-mode/src/enemies/gunfire.js game-mode/src/field/hook.js
static game-mode/src/enemies/gunfire.js game-mode/src/late.js
static game-mode/src/enemies/gunfire.js game-mode/src/weapons/guns.js
static game-mode/src/enemies/jets.js game-map/src/battle/scene.js
static game-mode/src/enemies/jets.js game-map/src/battle/three.js
static game-mode/src/enemies/jets.js game-mode/src/audio/index.js
static game-mode/src/enemies/jets.js game-mode/src/effects/spawn.js
static game-mode/src/enemies/jets.js game-mode/src/enemies/assets.js
static game-mode/src/enemies/jets.js game-mode/src/enemies/factory/unit.js
static game-mode/src/enemies/jets.js game-mode/src/enemies/ordnance.js
static game-mode/src/enemies/jets.js game-mode/src/enemies/station.js
static game-mode/src/enemies/jets.js game-mode/src/enemies/units/index.js
static game-mode/src/enemies/jets.js game-mode/src/field/hook.js
static game-mode/src/enemies/jets.js game-mode/src/late.js
static game-mode/src/enemies/jets.js game-mode/src/tank/hull.js
static game-mode/src/enemies/jets.js game-mode/src/weapons/guns.js
static game-mode/src/enemies/jets.js game-mode/src/world/buildings.js
static game-mode/src/enemies/jets.js game-mode/src/world/terrain.js
static game-mode/src/enemies/meshes.js game-map/src/battle/three.js
static game-mode/src/enemies/meshes.js game-mode/src/field/hook.js
static game-mode/src/enemies/meshes.js game-mode/src/late.js
static game-mode/src/enemies/meshes.js game-mode/src/tank/hull.js
static game-mode/src/enemies/meshes.js game-mode/src/world/terrain.js
static game-mode/src/enemies/parts.js game-map/src/battle/three.js
static game-mode/src/enemies/parts.js game-mode/src/effects/spawn.js
static game-mode/src/enemies/raw-stock.js game-mode/src/enemies/jets.js
static game-mode/src/enemies/raw-stock.js game-mode/src/late.js
static game-mode/src/enemies/station.js game-map/src/battle/three.js
static game-mode/src/enemies/station.js game-mode/src/field/hook.js
static game-mode/src/enemies/step.js game-map/src/battle/scene.js
static game-mode/src/enemies/step.js game-mode/src/enemies/assets.js
static game-mode/src/enemies/step.js game-mode/src/enemies/parts.js
static game-mode/src/enemies/step.js game-mode/src/escort/foe.js
static game-mode/src/enemies/step.js game-mode/src/field/hook.js
static game-mode/src/enemies/step.js game-mode/src/late.js
static game-mode/src/enemies/step.js game-mode/src/tank/hull.js
static game-mode/src/enemies/step.js game-mode/src/world/terrain.js
static game-mode/src/enemies/wrecks.js game-map/src/battle/three.js
static game-mode/src/escort/exhibit.js game-map/src/battle/scene.js
static game-mode/src/escort/exhibit.js game-mode/src/world/buildings.js
static game-mode/src/escort/exhibit.js game-mode/src/world/terrain.js
static game-mode/src/escort/fire.js game-map/src/battle/three.js
static game-mode/src/escort/fire.js game-mode/src/audio/index.js
static game-mode/src/escort/fire.js game-mode/src/effects/spawn.js
static game-mode/src/escort/fire.js game-mode/src/enemies/assets.js
static game-mode/src/escort/fire.js game-mode/src/enemies/combat.js
static game-mode/src/escort/fire.js game-mode/src/field/hook.js
static game-mode/src/escort/foe.js game-map/src/battle/three.js
static game-mode/src/escort/foe.js game-mode/src/field/hook.js
static game-mode/src/escort/march/bump.js game-map/src/battle/three.js
static game-mode/src/escort/march/seat.js game-map/src/battle/ford.js
static game-mode/src/escort/march/seat.js game-map/src/battle/road-spawn.js
static game-mode/src/escort/march/seat.js game-map/src/battle/three.js
static game-mode/src/escort/march/think.js game-map/src/battle/navigation-graph.js
static game-mode/src/escort/mesh.js game-map/src/battle/three.js
static game-mode/src/escort/molot.js game-map/src/battle/three.js
static game-mode/src/escort/molot.js game-mode/src/audio/index.js
static game-mode/src/escort/molot.js game-mode/src/effects/spawn.js
static game-mode/src/escort/molot.js game-mode/src/enemies/assets.js
static game-mode/src/escort/molot.js game-mode/src/field/hook.js
static game-mode/src/escort/molot.js game-mode/src/late.js
static game-mode/src/escort/molot.js game-mode/src/world/buildings.js
static game-mode/src/escort/molot.js game-mode/src/world/terrain.js
static game-mode/src/escort/move.js game-map/src/battle/ford.js
static game-mode/src/escort/shape/hull.js game-map/src/battle/three.js
static game-mode/src/escort/shape/optics.js game-map/src/battle/three.js
static game-mode/src/escort/shape/tracks.js game-map/src/battle/three.js
static game-mode/src/escort/shape/turret.js game-map/src/battle/three.js
static game-mode/src/escort/shape/weapons.js game-map/src/battle/three.js
static game-mode/src/escort/squad.js game-map/src/battle/ford.js
static game-mode/src/escort/squad.js game-map/src/battle/three.js
static game-mode/src/escort/squad.js game-mode/src/effects/spawn.js
static game-mode/src/escort/squad.js game-mode/src/enemies/assets.js
static game-mode/src/escort/squad.js game-mode/src/enemies/combat.js
static game-mode/src/escort/squad.js game-mode/src/enemies/wrecks.js
static game-mode/src/escort/squad.js game-mode/src/field/hook.js
static game-mode/src/frame.js game-mode/src/input/keyboard.js
static game-mode/src/frame.js game-mode/src/input/mode.js
static game-mode/src/frame.js game-mode/src/input/pointer.js
static game-mode/src/frame.js game-mode/src/input/touch.js
static game-mode/src/frame.js game-mode/src/ui/aim-rings.js
static game-mode/src/frame.js game-mode/src/ui/dials.js
static game-mode/src/frame.js game-mode/src/ui/lab.js
static game-mode/src/frame.js game-mode/src/ui/panel.js 2
static game-mode/src/tank/drive.js game-map/src/battle/three.js
static game-mode/src/tank/drive.js game-mode/src/audio/index.js
static game-mode/src/tank/drive.js game-mode/src/effects/spawn.js
static game-mode/src/tank/drive.js game-mode/src/field/hook.js
static game-mode/src/tank/drive.js game-mode/src/late.js
static game-mode/src/tank/drive.js game-mode/src/ui/dials.js
static game-mode/src/tank/drive.js game-mode/src/ui/panel.js
static game-mode/src/tank/drive.js game-mode/src/world/buildings.js
static game-mode/src/tank/fittings.js game-mode/src/audio/index.js
static game-mode/src/tank/fittings.js game-mode/src/late.js
static game-mode/src/tank/hull.js game-map/src/battle/scene.js
static game-mode/src/tank/hull.js game-map/src/battle/three.js
static game-mode/src/tank/hull.js game-mode/src/late.js
static game-mode/src/tank/losat.js game-map/src/battle/three.js
static game-mode/src/tank/losat/cells.js game-map/src/battle/three.js
static game-mode/src/tank/losat/frame.js game-map/src/battle/three.js
static game-mode/src/tank/losat/plinth.js game-map/src/battle/three.js
static game-mode/src/tank/losat/round.js game-map/src/battle/three.js
static game-mode/src/tank/losat/sight.js game-map/src/battle/three.js
static game-mode/src/tank/materials.js game-map/src/battle/three.js
static game-mode/src/tank/materials.js game-mode/src/late.js
static game-mode/src/tank/modules-added.js game-map/src/battle/three.js
static game-mode/src/tank/modules-shared.js game-map/src/battle/three.js
static game-mode/src/tank/modules.js game-map/src/battle/scene.js
static game-mode/src/tank/modules.js game-map/src/battle/three.js
static game-mode/src/tank/modules.js game-mode/src/late.js
static game-mode/src/tank/stance.js game-mode/src/enemies/combat.js
static game-mode/src/tank/stance.js game-mode/src/field/hook.js
static game-mode/src/tank/stance.js game-mode/src/late.js
static game-mode/src/tank/steering.js game-map/src/battle/three.js
static game-mode/src/tank/steering.js game-mode/src/late.js
static game-mode/src/tank/track-bound.js game-map/src/battle/three.js
static game-mode/src/textures/armor-pbr.js game-map/src/battle/three.js
static game-mode/src/textures/armor-pbr.js game-mode/src/late.js
static game-mode/src/view-step.js game-mode/src/ui/panel.js
static game-mode/src/weapons/added-shots.js game-mode/src/late.js
static game-mode/src/weapons/added.js game-map/src/battle/three.js
static game-mode/src/weapons/added.js game-mode/src/audio/index.js
static game-mode/src/weapons/added.js game-mode/src/effects/spawn.js
static game-mode/src/weapons/added.js game-mode/src/field/hook.js
static game-mode/src/weapons/added.js game-mode/src/late.js
static game-mode/src/weapons/barrels.js game-mode/src/late.js
static game-mode/src/weapons/guns.js game-map/src/battle/scene.js
static game-mode/src/weapons/guns.js game-map/src/battle/three.js
static game-mode/src/weapons/guns.js game-mode/src/audio/index.js
static game-mode/src/weapons/guns.js game-mode/src/effects/spawn.js
static game-mode/src/weapons/guns.js game-mode/src/field/hook.js
static game-mode/src/weapons/guns.js game-mode/src/field/shot-queue.js
static game-mode/src/weapons/guns.js game-mode/src/late.js
static game-mode/src/weapons/main-aim.js game-map/src/battle/scene.js
static game-mode/src/weapons/main-aim.js game-map/src/battle/three.js
static game-mode/src/weapons/main-aim.js game-mode/src/enemies/assets.js
static game-mode/src/weapons/main-aim.js game-mode/src/enemies/combat.js
static game-mode/src/weapons/main-aim.js game-mode/src/enemies/fcs-line.js
static game-mode/src/weapons/main-aim.js game-mode/src/field/hook.js
static game-mode/src/weapons/main-aim.js game-mode/src/input/pointer.js
static game-mode/src/weapons/main-aim.js game-mode/src/late.js
static game-mode/src/weapons/main-aim.js game-mode/src/ui/dials.js
static game-mode/src/weapons/main-aim.js game-mode/src/ui/panel.js
static game-mode/src/weapons/main-aim.js game-mode/src/world/buildings.js
static game-mode/src/weapons/side-guns.js game-map/src/battle/three.js
static game-mode/src/weapons/side-guns.js game-mode/src/enemies/assets.js
static game-mode/src/weapons/side-guns.js game-mode/src/enemies/combat.js
static game-mode/src/weapons/side-guns.js game-mode/src/enemies/fcs-line.js
static game-mode/src/weapons/side-guns.js game-mode/src/field/hook.js
static game-mode/src/weapons/side-guns.js game-mode/src/late.js
`;

function readBaseline(step, rows) {
  return rows.split('\n').map(row => row.trim()).filter(Boolean).map(row => {
    const [kind, from, to, count = 1] = row.split(/\s+/u);
    return { step, kind, from, to, count: Number(count) };
  });
}

const moduleBaseline = [
  ...readBaseline(2, step2Baseline),
  ...readBaseline(3, step3Baseline),
  // Direct DOM access has no import edge. Track its removal with Step 3.
  {
    step: 3, kind: 'host', from: 'game-map/src/battle/roads/spawns.js',
    to: "document.body.hasAttribute('data-battle-lab')", count: 1,
  },
];
const require = createRequire(import.meta.url);
const scriptFile = /\.m?js$/u;
const styleFile = /\.css$/u;
const productDirectories = moduleSourceRoots.map(directory => posix.dirname(directory));
const browserGlobals = new Set(['globalThis', 'window', 'self']);
const browserApis = new Set([
  'document', 'window', 'navigator', 'Image', 'Audio', 'DOMParser', 'XMLHttpRequest', 'fetch',
  'getComputedStyle', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'HTMLElement',
  'HTMLCanvasElement', 'OffscreenCanvas', 'CanvasRenderingContext2D', 'requestAnimationFrame',
  'cancelAnimationFrame', 'AudioContext', 'webkitAudioContext', 'localStorage', 'sessionStorage', 'indexedDB',
]);

function isBrowserApi(name) {
  return typeof name === 'string' && (browserApis.has(name) || /^WebGL\w*$/u.test(name));
}

function filesIn(root, directory) {
  const path = resolve(root, directory);
  if (!statSync(path, { throwIfNoEntry: false })?.isDirectory()) return [];
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() || entry.isSymbolicLink())
    .map(entry => posix.join(directory, relative(path, entry.parentPath).replaceAll('\\', '/'), entry.name));
}

function literalString(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
}

function importMeta(node) {
  return node?.type === 'MetaProperty' && node.meta.name === 'import' && node.property.name === 'meta';
}

function metaMember(node, name) {
  return node?.type === 'MemberExpression' && importMeta(node.object) &&
    (node.computed ? literalString(node.property) : node.property.name) === name;
}

function propertyName(key, computed) {
  return computed || key.type !== 'Identifier' ? literalString(key) : key.name;
}

function hostAccessTarget(node, ancestors, source) {
  const parent = ancestors.at(-1);
  if (node.type === 'MemberExpression' && browserGlobals.has(node.object.name)) {
    const name = propertyName(node.property, node.computed);
    if (isBrowserApi(name)) return name;
  }
  if (node.type === 'Property' && parent.type === 'ObjectPattern') {
    const assignment = ancestors.at(-2);
    if (browserGlobals.has((assignment?.init ?? assignment?.right)?.name)) {
      const name = propertyName(node.key, node.computed);
      if (isBrowserApi(name)) return name;
    }
  }
  if (node.type !== 'Identifier' || !isBrowserApi(node.name)) return;
  if (parent.type === 'MemberExpression') {
    if (parent.property === node && !parent.computed) return;
    if (parent.object === node && browserGlobals.has(node.name) &&
        isBrowserApi(propertyName(parent.property, parent.computed))) return;
  }
  if (parent.type === 'Property') {
    if (parent.key === node && !parent.computed) return;
    if (ancestors.at(-2).type === 'ObjectPattern' && parent.value === node) return;
  }
  // Match the one deferred DOM call by its full expression.
  const member = ancestors.at(-2);
  const call = ancestors.at(-3);
  if (node.name === 'document' && call?.type === 'CallExpression' && call.callee === member &&
      member.object === parent && parent.object === node) return source.slice(call.start, call.end);
  return node.name;
}

function sourceDependencies(ast, source, checkHostAccess) {
  const dependencies = [];
  const hostAccess = [];
  function add(kind, node, argument) {
    const candidates = kind === 'glob' && argument?.type === 'ArrayExpression' ? argument.elements : [argument];
    dependencies.push({
      kind, line: node.loc.start.line, display: source.slice(node.start, node.end),
      specifiers: candidates.map(literalString),
    });
  }
  function visit(node, ancestors) {
    if (['ImportDeclaration', 'ExportAllDeclaration', 'ExportNamedDeclaration'].includes(node.type) && node.source) {
      add('static', node, node.source);
    } else if (node.type === 'ImportExpression') {
      add('dynamic', node, node.source);
    } else if (node.type === 'CallExpression' && metaMember(node.callee, 'glob')) {
      add('glob', node, node.arguments[0]);
    } else if (node.type === 'NewExpression' && ['Worker', 'SharedWorker'].includes(node.callee.name)) {
      const url = node.arguments[0];
      const relative = url?.type === 'NewExpression' && url.callee.name === 'URL' && metaMember(url.arguments[1], 'url');
      add('worker', node, relative ? url.arguments[0] : undefined);
    }
    if (checkHostAccess) {
      const target = hostAccessTarget(node, ancestors, source);
      if (target) hostAccess.push({ to: target, line: node.loc.start.line });
      ancestors.push(node);
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) child.forEach(item => { if (item?.type) visit(item, ancestors); });
      else if (child?.type) visit(child, ancestors);
    }
    if (checkHostAccess) ancestors.pop();
  }
  visit(ast, []);
  return { dependencies, hostAccess };
}

function styleDependencies(ast) {
  const dependencies = [];
  ast.walkAtRules(/^import$/iu, rule => {
    const params = rule.params.replace(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\//gu,
      token => token.startsWith('/*') ? ' ' : token);
    const quoted = /^\s*(?:"([^"]+)"|'([^']+)')/u.exec(params);
    const url = /^\s*url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s"')]+))\s*\)/iu.exec(params);
    const specifier = quoted?.[1] ?? quoted?.[2] ?? url?.[1] ?? url?.[2] ?? url?.[3];
    dependencies.push({
      kind: 'css-import', line: rule.source.start.line, display: rule.toString(), specifiers: [specifier],
    });
  });
  return { dependencies, hostAccess: [] };
}

function moduleLocalPath(from, specifier) {
  if (specifier.startsWith('.')) return posix.join(posix.dirname(from), specifier);
  if (specifier.startsWith('/src/')) return posix.normalize(from.split('/')[0] + specifier);
  if (specifier.startsWith('/source-reader/')) return posix.normalize('public' + specifier);
  if (specifier.startsWith('/')) return posix.normalize(specifier).slice(1);
}

function moduleFile(root, path) {
  if (path.startsWith('../') || path === '..') return false;
  return statSync(resolve(root, path), { throwIfNoEntry: false })?.isFile() ?? false;
}

function productPackages(root) {
  const packages = new Map();
  for (const directory of productDirectories) {
    const manifest = posix.join(directory, 'package.json');
    if (!moduleFile(root, manifest)) continue;
    const metadata = JSON.parse(readFileSync(resolve(root, manifest), 'utf8'));
    if (metadata.name) packages.set(metadata.name, { directory, metadata });
  }
  return packages;
}

function productPackagePath(packages, specifier) {
  const parts = specifier.split('/');
  const nameParts = specifier.startsWith('@') ? 2 : 1;
  const pkg = packages.get(parts.slice(0, nameParts).join('/'));
  if (!pkg) return;
  if (pkg.metadata.exports) {
    const { exports: resolveExports } = require('resolve.exports');
    try {
      const [target] = resolveExports(pkg.metadata, specifier, { browser: true }) ?? [];
      if (target) return posix.join(pkg.directory, target);
    } catch {
      // Check direct workspace subpaths even when they have no matching export.
    }
  }
  return posix.join(pkg.directory, parts.slice(nameParts).join('/') || pkg.metadata.main || 'index.js');
}

function resolveModuleFile(root, path) {
  const candidates = [path];
  if (!posix.extname(path)) {
    for (const extension of ['.mjs', '.js', '.json']) candidates.push(path + extension);
    for (const index of ['index.mjs', 'index.js']) candidates.push(posix.join(path, index));
  }
  return candidates.find(candidate => moduleFile(root, candidate));
}

function resolveModulePackage(root, from, specifier, name, packages) {
  const workspacePath = productPackagePath(packages, name);
  if (workspacePath !== undefined) {
    return { to: resolveModuleFile(root, battleAlias(from, specifier, workspacePath)), external: false };
  }
  let installed;
  try {
    installed = createRequire(resolve(root, from)).resolve(name);
  } catch {
    return { to: undefined, external: true };
  }
  const installedPath = relative(root, installed).replaceAll('\\', '/');
  const insideProduct = !installedPath.split('/').includes('node_modules') &&
    productDirectories.some(directory => installedPath.startsWith(directory + '/'));
  if (insideProduct) return { to: resolveModuleFile(root, battleAlias(from, specifier, installedPath)), external: false };
  return { to: name, external: true };
}

function battleAlias(from, specifier, path) {
  if (from.startsWith('game-mode/src/')) {
    if (specifier.endsWith('/compat/three.js')) return 'game-map/src/battle/three.js';
    if (specifier.endsWith('/scene.js')) return 'game-map/src/battle/scene.js';
  }
  return path;
}

function globTargets(root, from, patterns, optionalGlobs, missing) {
  const positive = new Set();
  const negative = new Set();
  if (patterns.every(pattern => pattern.startsWith('!'))) {
    missing(patterns.join(', '));
    return [];
  }
  for (const pattern of patterns) {
    const exclude = pattern.startsWith('!');
    const path = moduleLocalPath(from, exclude ? pattern.slice(1) : pattern);
    if (!path || path === '..' || path.startsWith('../')) {
      missing(pattern);
      continue;
    }
    const matches = globSync(path, { cwd: root }).map(file => file.replaceAll('\\', '/'))
      .filter(file => moduleFile(root, file));
    if (!matches.length && !exclude && !optionalGlobs.delete(pattern)) missing(pattern);
    for (const file of matches) (exclude ? negative : positive).add(file);
  }
  return [...positive].filter(file => !negative.has(file)).sort();
}

const edgeKey = ({ from, to, kind }) => JSON.stringify([from, to, kind]);

function indexModuleBaseline(allowlist) {
  const expected = new Map();
  for (const entry of allowlist) {
    const { from, to, count } = entry;
    if (!Number.isInteger(count) || count < 1) {
      throw new Error(`유예 횟수는 양의 정수여야 합니다. ${from} → ${to} (${count})`);
    }
    const key = edgeKey(entry);
    if (expected.has(key)) throw new Error('유예 목록에 같은 연결을 두 번 적었습니다. 한 항목의 횟수로 기록하세요.');
    expected.set(key, entry);
  }
  return expected;
}

function compareModuleBaseline(violations, expected) {
  const newViolations = [];
  const staleAllowlist = [];
  const legacyViolations = { 2: [], 3: [] };
  const legacyHostAccess = [];
  for (const [key, edge] of violations) {
    const entry = expected.get(key);
    const count = entry?.count ?? 0;
    if (edge.count > count) newViolations.push({ ...edge, count: edge.count - count });
    if (count) {
      const legacy = edge.kind === 'host' ? legacyHostAccess : legacyViolations[entry.step];
      legacy.push({ ...edge, count: Math.min(edge.count, count) });
    }
  }
  for (const [key, entry] of expected) {
    const count = violations.get(key)?.count ?? 0;
    if (count < entry.count) staleAllowlist.push({ ...entry, count: entry.count - count });
  }
  return { newViolations, staleAllowlist, legacyViolations, legacyHostAccess };
}

function findCycles(edges) {
  const graph = new Map();
  for (const [from, to] of edges) {
    if (!graph.has(from)) graph.set(from, new Set());
    graph.get(from).add(to);
  }
  const seen = new Set();
  const active = new Set();
  const path = [];
  const cycles = [];
  function visit(file) {
    if (active.has(file)) {
      cycles.push([...path.slice(path.indexOf(file)), file]);
      return;
    }
    if (seen.has(file)) return;
    seen.add(file);
    active.add(file);
    path.push(file);
    for (const to of graph.get(file) ?? []) visit(to);
    path.pop();
    active.delete(file);
  }
  for (const file of graph.keys()) visit(file);
  return cycles;
}

function dependencyCycles(dependencies, expected) {
  const local = dependencies.filter(({ toModule }) => toModule && toModule !== 'external');
  const files = findCycles(local.map(({ from, to }) => [from, to]));
  // A deferred reverse edge does not participate in the module DAG. A file
  // cycle still fails, even if it runs through a deferred reverse edge.
  const remaining = new Map([...expected].map(([key, entry]) => [key, entry.count]));
  const modules = findCycles(local.flatMap(edge => {
    if (edge.fromModule === edge.toModule) return [];
    const key = edgeKey(edge);
    const count = remaining.get(key) ?? 0;
    if (!count) return [[edge.fromModule, edge.toModule]];
    remaining.set(key, count - 1);
    return [];
  }));
  return [...files, ...modules];
}

/** Check source ownership and imports without loading or running any product module. */
export function analyzeModuleBoundaries(directory, { allowlist = moduleBaseline } = {}) {
  const expected = indexModuleBaseline(allowlist);
  const root = realpathSync(directory);
  const { parse } = require('acorn');
  const { parse: parseStylesheet } = require('postcss');
  const packages = productPackages(root);
  const files = [
    ...moduleSourceRoots.flatMap(directory => filesIn(root, directory)),
    ...modulePublicFiles.filter(file => moduleFile(root, file)),
  ].filter(isProductModuleFile).sort();
  const moduleCounts = Object.fromEntries(Object.keys(moduleAllowed).map(name => [name, 0]));
  const unowned = new Set();
  const dependencies = [];
  const unresolvable = [];
  const testImports = [];
  const violations = new Map();
  let scriptsScanned = 0;
  let stylesScanned = 0;

  function recordViolation(edge) {
    const key = edgeKey(edge);
    const existing = violations.get(key);
    if (existing) existing.count++;
    else violations.set(key, { ...edge, count: 1 });
  }

  function record(edge, target, external) {
    if (!external && isModuleTestFile(target)) {
      testImports.push({ ...edge, to: target });
      return;
    }
    const toModule = external ? 'external' : moduleOf(target);
    if (!toModule && isProductModuleFile(target)) {
      unowned.add(target);
      return;
    }
    const dependency = { ...edge, to: target, toModule };
    dependencies.push(dependency);
    // Repository data and shared contracts outside the roots are shared inputs.
    // Enemy rules receive their inputs from the battle session.
    const forbidden = !toModule || external ? edge.fromModule === 'enemy-rules'
      : toModule !== edge.fromModule && !moduleAllowed[edge.fromModule].includes(toModule);
    if (forbidden) recordViolation(dependency);
  }

  for (const from of files) {
    const fromModule = moduleOf(from);
    if (!fromModule) {
      unowned.add(from);
      continue;
    }
    moduleCounts[fromModule]++;
    const stylesheet = styleFile.test(from);
    if (stylesheet) stylesScanned++;
    else if (scriptFile.test(from)) scriptsScanned++;
    else continue;
    const source = readFileSync(resolve(root, from), 'utf8');
    let ast;
    try {
      ast = stylesheet ? parseStylesheet(source, { from })
        : parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true });
    } catch (error) {
      unresolvable.push({ from, kind: 'syntax', line: error.loc?.line ?? error.line, specifier: error.message });
      continue;
    }
    const references = stylesheet ? styleDependencies(ast) : sourceDependencies(ast, source, fromModule === 'enemy-rules');
    for (const access of references.hostAccess) recordViolation({ ...access, from, fromModule, kind: 'host' });
    const optionalGlobs = new Set(from === 'game-map/src/cheat/gate/acts.js' ? ['../../world-real/far-light.js'] : []);
    for (const { kind, line, display, specifiers } of references.dependencies) {
      const edge = { from, fromModule, kind, line };
      const missing = specifier => unresolvable.push({ ...edge, specifier });
      if (!specifiers.length || specifiers.some(value => !value)) {
        missing(display);
        continue;
      }
      if (kind === 'glob') {
        for (const file of globTargets(root, from, specifiers, optionalGlobs, missing)) {
          const to = battleAlias(from, '/' + file, file);
          if (to === file || moduleFile(root, to)) record(edge, to, false);
          else missing(to);
        }
        continue;
      }
      const [specifier] = specifiers;
      if (stylesheet && /^(?:\/\/|[a-z][a-z\d+.-]*:)/iu.test(specifier)) {
        record(edge, specifier, true);
        continue;
      }
      const name = specifier.replace(/[?#].*$/u, '');
      const relativeWorkerUrl = kind === 'worker' && name && !/^(?:[./]|[a-z][a-z\d+.-]*:)/iu.test(name);
      const path = moduleLocalPath(from, relativeWorkerUrl ? './' + name : name) ??
        (stylesheet ? productPackagePath(packages, name) ?? moduleLocalPath(from, './' + name) : undefined);
      if (path !== undefined) {
        const to = resolveModuleFile(root, battleAlias(from, specifier, path));
        if (to) record(edge, to, false);
        else missing(specifier);
      } else if (kind === 'worker') {
        missing(specifier);
      } else {
        const { to, external } = resolveModulePackage(root, from, specifier, name, packages);
        if (!to) missing(specifier);
        if (to || external) record(edge, to ?? name, external);
      }
    }
  }
  const baseline = compareModuleBaseline(violations, expected);
  return {
    filesScanned: files.length, scriptsScanned, stylesScanned, moduleCounts, dependencies,
    ...baseline, unowned: [...unowned].sort(), unresolvable, testImports,
    cycles: dependencyCycles(dependencies, expected),
  };
}

function checkModuleBoundaries(root) {
  const result = analyzeModuleBoundaries(root);
  for (const { from, to, kind, count } of result.newViolations) {
    console.error(`신규 위반 ${from} → ${to} (${kind}, ${count}곳)`);
  }
  for (const { step, from, to, kind, count } of result.staleAllowlist) {
    console.error(`미정리 유예 Step${step} ${from} → ${to} (${kind}, ${count}곳)`);
  }
  for (const file of result.unowned) console.error(`소유 모듈 없음 ${file}`);
  for (const { from, line, kind, specifier } of result.unresolvable) {
    console.error(`가져올 파일을 확인할 수 없음 ${from}:${line} (${kind}) ${specifier}`);
  }
  for (const { from, line, to } of result.testImports) console.error(`제품에서 시험 파일 참조 ${from}:${line} → ${to}`);
  for (const cycle of result.cycles) console.error(`순환 의존 ${cycle.join(' → ')}`);

  console.log(`제품 파일 ${result.filesScanned}개 (JS·MJS ${result.scriptsScanned}개, CSS ${result.stylesScanned}개 분석)`);
  console.log(Object.entries(result.moduleCounts).map(([name, count]) => `${name} ${count}`).join(' / '));
  console.log(`신규 위반 ${result.newViolations.length} / 기존 유예 Step2 ${result.legacyViolations[2].length}건 + Step3 ${result.legacyViolations[3].length}건 / 미정리 유예 ${result.staleAllowlist.length}`);
  if (result.legacyHostAccess.length) console.log(`Step3 직접 브라우저 API 호출 유예 ${result.legacyHostAccess.length}곳`);
  if ([result.newViolations, result.staleAllowlist, result.unowned, result.unresolvable, result.testImports, result.cycles]
    .some(errors => errors.length)) process.exitCode = 1;
}

const forbidden = new Map([
  ['tourism', [
    /(?:^|\/)(?:game-mode|ost|cheat|battle(?:[-_.][^/]+)?)(?:\/|$)/iu,
    /(?:^|\/)(?:argos[-_]?ost[^/]*|cheat-wall\.js|argos-copy\.json)$/iu,
    /(?:^|\/)audio\/(?:sfx|music|sounds\.json)(?:\/|$)/iu,
  ]],
  ['battle', [
    /(?:^|\/)(?:explore(?:[-_.][^/]+)?|seoul[-_]?directory(?:[-_.][^/]+)?|seoul-events|districts?|source-reader|pixel-real)(?:\/|$)/iu,
    /(?:^|\/)districts?(?:[-_.][^/]+)?\.html?$/iu,
    /(?:^|\/)(?:ko|en|ja|de)\/seoul(?:\.html?|\/[^/]+\.html?|\/[^/]+\/index\.html?)$/iu,
  ]],
]);

/** Return the original paths of forbidden artifacts in an iterable of bundle-relative file names. */
export function checkBundleManifest(kind, paths) {
  const rules = forbidden.get(kind);
  if (!rules) throw new TypeError(`알 수 없는 앱 종류 '${kind}'. tourism 또는 battle을 사용하세요.`);
  if (typeof paths === 'string' || !paths?.[Symbol.iterator]) throw new TypeError('번들 파일 이름 목록이 필요합니다.');
  const violations = [];
  for (const path of paths) {
    if (typeof path !== 'string') throw new TypeError('번들 파일 이름은 문자열이어야 합니다.');
    const name = posix.normalize(path.replaceAll('\\', '/'));
    if (rules.some(rule => rule.test(name))) violations.push(path);
  }
  return violations;
}

function main(args) {
  let leaks = [];
  if (args.length) {
    if (args.length !== 3 || args[0] !== '--manifest') {
      throw new Error('사용법 node verification/check-app-isolation.mjs [--manifest <tourism|battle> <paths.json>]');
    }
    const [, kind, manifest] = args;
    const paths = JSON.parse(readFileSync(manifest, 'utf8'));
    if (!Array.isArray(paths)) throw new TypeError('번들 명세에는 파일 이름 배열을 넣으세요.');
    leaks = checkBundleManifest(kind, paths);
    for (const file of leaks) console.error(`${kind} 번들에 들어갈 수 없는 파일 ${file}`);
    if (!leaks.length) console.log(`${kind} 번들의 파일 ${paths.length}개에서 금지 경로 0건`);
  }

  const { filesScanned, violations, coupling } = analyzeAppIsolation(process.cwd());
  for (const { from, to, fromMode, toMode } of violations) console.error(`${from} (${fromMode}) → ${to} (${toMode})`);
  console.log(`제품 소스 ${filesScanned}개에서 모드 경계를 넘는 정적 의존 ${violations.length}건`);
  console.log('시작 파일의 정적 의존 수');
  for (const { file, imports } of coupling.starts) {
    const counts = Object.entries(imports).map(([mode, paths]) => `${mode} ${paths.length}`);
    console.log(`  ${file} → ${counts.join(', ')}`);
  }
  console.log(`공용 지도 연결 ${coupling.common.length}곳`);
  for (const { file, usedBy } of coupling.common) console.log(`  ${file} ← ${usedBy.join(', ')}`);
  if (violations.length || leaks.length) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === '--modules') checkModuleBoundaries(process.cwd());
    else main(args);
  }
  catch (error) {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  }
}
