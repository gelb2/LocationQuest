// 정본: [지도 전투](../../design/BATTLE-CANON.md#장시간-플레이-최적화-계획)
// 기본은 차단이다. 로딩·조립·등록 함수는 파일과 전체 호출 위치로 지정한다.
// 새 파일과 등록 함수 안에 새로 생긴 update·spawn 등의 콜백은 자동으로 허용하지 않는다.
const assembly = {
  'battle/arrival-cars': 'unpackCar',
  'battle/precision-draw': 'openPrecisionDraw openPrecisionDraw/craft', 'battle/precision-pass': 'flyby', 'battle/precision-strike': 'makePrecision',
  'battle/as03-appearance': 'as03Glows as03Paints as03Paints/bumps as03Paints/glow as03Paints/steel painted',
  'battle/as03-flame-card': 'makeAS03FlameCard',
  'battle/as03-geometry': 'as03Flame as03Marks as03Parts canopy placer/ball placer/plain placer/plate placer/put placer/ring placer/strut placer/tube',
  'battle/as03-geometry-forms': 'solid', 'battle/as03-geometry-marks': 'shapeOf',
  'battle/as03-model': 'build inGame makeAS03 makeAS03/add melt packed',
  'battle/batch': 'toned rubbleShade makeBatches/build',
  'battle/contacts': 'openContacts',
  'battle/crumble': 'wireCrumble',
  'battle/crumble-fall': 'buildingFalls',
  'battle/cut': 'blank faceOf fixedStock laneOf makeBank makeCutSlot mountPieces seatFor', 'battle/cut-buffers': 'cutBuffers cutBuffers/attribute cutBuffers/numbers', 'battle/cut-batch': 'depthOf pictureOf pieceBatches pieceBatches/dispose pieceBatches/sample poseTable shadeOf sheafOf shellOf twinOf', 'battle/unit-sources': 'returnSources',
  'battle/decks': 'wireDecks', 'battle/deck-picture': 'deckPicture', 'battle/deck-fall': 'deckFall', 'battle/pier-stand': 'standingPiers', 'battle/pier-ram': 'pierRam',
  'battle/dust': 'billows chunkShape crackPicture makeDust',
  'render/effect-rows': 'effectRows rowList', 'battle/moving-rows': 'movingRows', 'battle/flame-sheet': 'flameSheet',
  'battle/escort-draw': 'escortDraw escortDraw/local escortDraw/melt escortDraw/put pose spansOf',
  'battle/escort-lights': 'escortLights', 'battle/escort-parts': 'squared tankParts tankParts/local', 'battle/escort-slim': 'slimmed welded', 'battle/escort-shape': 'join settled strip strip/prune',
  'battle/field': 'wireField',
  'battle/flak': 'makeFlak',
  'battle/flames': 'makeFlames noiseMap',
  'render/puff-rim': 'halved rims rimShape rimValues', 'render/effect-view': 'edges', 'battle/piece-paint': 'asPiece', 'battle/piece-stand': 'boxLike dropShade shadeBox pieceStand pieceStand/dispose surfaceOf', 'input/aim-ring': 'aimRing cardPaint cardPaint/card.onBeforeCompile',
  'battle/flat-car': 'crumple',
  'battle/ford-effects': 'dropShape drainShape fordEffects fordEffects/join carEffects carEffects/make',
  'battle/ford-traces': 'traces',
  'battle/ground': 'wireGround',
  'battle/gun-camera': 'openGunCamera', 'battle/gun-camera/panel': 'panel', 'battle/gun-camera/renderer-state': 'rendererState', 'battle/gun-camera/set': 'gunSet', 'battle/gun-camera/subjects': 'gunSubjects', 'battle/gun-camera/warm': 'warmGunCamera',
  'battle/gun-signal': 'gunSignal labelTexture screenMaterial',
  'battle/halts': 'wireHalts',
  'battle/index': 'createBattle',
  'battle/rehearsal': 'battleRehearsal battleRehearsal/fill battleRehearsal/stand',
  'battle/lifetime': 'ownEffects',
  'render/merge': 'fuseSteps fuseSteps/put fuseSteps/prune fusedMaterial geometryOf rollingMaterial twin',
  'battle/roads/view': 'createSpawnView',
  'battle/on-map/armory': 'armoryOnMap', 'battle/on-map/entry': 'battleRider', 'battle/on-map/stage': 'battleStage', 'battle/on-map/starts': 'battleStarts',
  'battle/opening/show': 'openingShow/drop openingShow/leave openingShow/once',
  'battle/rods': 'lumpShape makeRods makeRods/prepare',
  'battle/rod-lumps': 'pickLumps',
  'battle/salvo': 'makeSalvo/prepare',
  'battle/salvo-art': 'pickRows pickRows/fresh salvoArt salvoArt/shared strip',
  'battle/salvo-body': 'missileBodies openMissiles openMissiles/free parted seamed tiersOf', 'battle/salvo-model': 'salvoGeometry',
  'battle/salvo-paint': 'salvoPaint',
  'battle/ruin-view': 'ruinView',
  'battle/ruin-mounts': 'ruinMounts/prepareFrame ruinMounts/reserve',
  'battle/ruin-paint': 'ruinPaint',
  'battle/ruin-queue': 'ruinQueue',
  'battle/ruin-rubble': 'ruinRubble',
  'battle/ruins': 'wireRuins',
  'battle/shadow': 'unitShadows', 'battle/shadow-patch': 'shadowPatches patchLamp',
  'battle/sight-pool': 'sightPool/prepare',
  'battle/smoke': 'battleSmoke',
  'battle/sprites': 'makeSprites makeSprites/create',
  'battle/contact-shades': 'contactShades',
  'battle/fallen-fixtures': 'fallenFixtures stockFixtures',
  'battle/street-tipping': 'streetTipping',
  'battle/felled-trees': 'felledTrees felledTrees/makeWoods',
  'battle/felled-trees-view': 'felledView felledView/makeStage',
  'battle/crushed-cars': 'crushedCars flatFar',
  'battle/street-shelf': 'streetShelf streetShelf/stock',
  'battle/shelf-view': 'shelfView',
  'battle/street-cuts': 'streetCuts',
  'battle/strips': 'wireStrips',
  'battle/subject': 'projectSubject',
  'battle/unit-copy': 'copyOf copyOf/copy',
  'battle/unit-cards': 'burstShape burstsOf framesOf openUnitCards openUnitCards/burstOf openUnitCards/glowOf openUnitCards/film openUnitCards/shoot shotsOf wrecked', 'render/standing': 'standing', 'battle/unit-glow': 'unitGlow',
  'battle/player-near': 'ballOf ballsOf melt playerNear playerNear/put ringPath shapesOf shoeShapes', 'battle/player-shape': 'noses', 'render/pose-paint': 'poseSheet',
  'battle/player-draw': 'openPlayerDraw openPlayerDraw/entries openPlayerDraw/entries/rows openPlayerDraw/shots shotsOf steps', 'render/coarse': 'coarse', 'render/fade-paint': 'fadePaints fadePaints/prepare', 'render/lens-sight': 'lensSight',
  'battle/unit-draw': 'openUnitDraw', 'battle/unit-draw-wrecks': 'wreckHeap/setOf wreckHeap/join', 'render/unit-draw-list': 'unitLists/make unitLists/put unitLists/stand', 'render/unit-draw-sight': 'sightOf sparesOf', 'battle/unit-draw-bars': 'healthBars', 'battle/unit-draw-paint': 'unitPaints', 'render/unit-draw-pose': 'poseTable', 'battle/unit-draw-shape': 'joinParts',
  'battle/unit-warm': 'unitWarm', 'battle/unit-shades': 'shadeSheet', 'battle/shadow-own': 'roomOf ownShades ownShades/arm', 'battle/shadow-sight': 'openShadowSight',
  'battle/units': 'local',
  'battle/wall-damage': 'cracksAtDraw wallCracks/mount',
  'effects/debris': 'flyingDebris/stock',
  'effects/spawn': 'makeCloudPuffTex makeSoftParticleTex prepareBattleEffects prepareCasings prepareSprite register',
  'enemies/assets': 'generateScorchedWreckMat makeEnemyMuzzleFlash makeFcsLine',
  'enemies/factory/air-detail': 'panelSurface airFittings airRig/put',
  'enemies/factory/carrier': 'carrier hatchPlate',
  'enemies/factory/form': 'formed formedAir net net/thread place rotor skirt slats smokes',
  'enemies/factory/heli': 'heli',
  'enemies/factory/jet': 'jet jet/put',
  'enemies/factory/kit': 'add antenna basket basket/line full glassBlock grille grille/plane grille/side grille/put hatch lamp machineGun ridge roadWheel roadWheel/put shackle smoke sprocket sprocket/put tyre tyre/put weaponStation ball cable join lathe loft/cap pipe rod solid stripe trackBand trackShoe trackShoe/cut tube',
  'enemies/factory/model': 'indexModel indexModel/compact',
  'enemies/factory/slim': 'slimYard',
  'enemies/factory/tank': 'runningGear tank tank/onGlacis',
  'enemies/factory/unit': 'bandMaterial buildUnit buildUnit/put generateTireTreadMat paintedSkin plain shoeOf texture unpack',
  'enemies/fcs-line': 'fcsLine',
  'enemies/jet-art': 'buildFighterJetMesh',
  'enemies/meshes': 'healthBar',
  'enemies/ordnance': 'ordnance',
  'enemies/raw-stock': 'copyParts copyParts/duplicate',
  'enemies/station': 'register stationUnit',
  'escort/exhibit': 'make',
  'escort/mesh': 'shapeEscortTank buildEscortTankMesh',
  'escort/shape/tracks': 'escortTracks', 'escort/shape/hull': 'escortHull', 'escort/shape/turret': 'escortTurret', 'escort/shape/optics': 'escortObserver escortRoof', 'escort/shape/weapons': 'escortSlot escortMachineGun escortMainGun',
  'escort/molot': 'makeMolotStencilMat buildMolotDropPod createMolotDrop',
  'studio-sky': 'studioSky',
  'tank/hull': 'buildAsymmetricTrackPod buildContinuousTrackBandGeo makeRedHaloTex makeShtoraLensTex makeTrackShoeGeo',
  'tank/materials': 'generateTrackBandMaps/wrap makeBeveledBox makePlanExtruded makeSideExtruded makeStrut',
  'tank/modules': 'buildAGLModule buildCRAMModule buildFlamerModule buildKashtanModule buildTwinHMGModule makePadLabel',
  'tank/modules-added': 'buildAutocannon30Module buildFlak20Module buildMLRSModule buildMortar120Module makeBoreConeGeoMLRS makeExtrudeMLRS makeHollowRingGeoMLRS makeMLRSRocket makeMuzzleBrakeAutocannon30 makePerforatedFrameMLRS',
  'tank/losat': 'buildLOSATModule', 'tank/losat/plinth': 'losatPlinth yokeCheek', 'tank/losat/frame': 'losatFrame', 'tank/losat/cells': 'chamferedTube losatCells', 'tank/losat/sight': 'losatSight', 'tank/losat/round': 'finShape makeLOSATRound',
  'tank/modules-cruise': 'part box strut mount container loaded dressed buildTomahawkModule buildLOCAASModule buildHAROPModule',
  'tank/modules-cruise-rounds': 'part tube wing tail makeTomahawkRound makeLOCAASCarrier makeLOCAASDart makeHAROPRound',
  'tank/modules-shared': 'makeMountBase', 'tank/scene-port': 'configurePlayerScene', 'tank/track-bound': 'boundTrack',
  'textures/armor-pbr': 'generateArmorPBRMaps/makeTex',
  // 무장고는 로딩과 멈춘 화면에서만 문을 더 만들고 옮긴다.
  'input/pointer': 'applyLoadout follow',
  'weapons/added-shots': 'oneMesh hull glow streak losat mlrs autocannon30 mortar120 flak20 cruiseShape tomahawk locaas locaasDart harop',
  'weapons/guns': 'projectileShape',
  'weapons/projectile-pool': 'createProjectilePool',
  'world/buildings': 'addFoundationPlinth addJongnoTower addKyoboTower addNamsanTower addRefBuilding addSamsungTower buildInternalCore makeSeoulFacadeTex registerDestructibleBuilding stockBuilding',
  'world/terrain': 'buildTerrainGrid',
};
const cleanup = {
  'battle/as03-model': 'makeAS03/dispose',
  'battle/batch': 'makeBatches/releaseGeometry',
  'battle/rehearsal': 'battleRehearsal/clear',
  'battle/unit-copy': 'recycleCopies/clear',
  'effects/spawn': 'finishEffects',
  'effects/debris': 'flyingDebris/prepare',
  'battle/salvo': 'makeSalvo/dispose',
  'enemies/ordnance': 'ordnance/dispose',
  'weapons/projectile-pool': 'createProjectilePool/dispose',
};
const pageClose = {
  'battle/on-page/navigation': { 'battleNavigation/resortie': ['shade'] },
  'battle/on-page/page': { openBattlePage: ['music', 'initialCover'], 'openBattlePage/ended': ['initialCover'] },
  'mapped/timeline': { 'mountTimeline/close': ['mover'] },
  'shared/page-entry': { openPageWork: ['cover'] },
};
const pageRemove = {
  'battle/on-page/mode-fade': { 'mountModeFade/change': ['previous'] },
  'mapped/timeline': { 'mountTimeline/close': ['watch'] },
  'shared/loading-cover': { 'coverLoading/close': ['screen'] },
  'ui/music-player': { 'mountMusicPlayer/dispose': ['key', 'space', 'dock'] },
  'ui/lab': { openLab: ['lab', 'entry'] },
};
// Set과 Map, 통계·좌표·화면 요소 등 Three 장면과 이름이 겹치는 연산.
const collections = {
  'battle/precision-strike': 'item.struck',
  'battle/armory': 'jointed',
  'battle/argos-plans': 'ids', 'battle/argos/saved': 'chapters', 'battle/argos/chapters': 'state.chapters', 'battle/argos/unread': 'state.unreadChapters', 'battle/argos/radio': 'state.heard',
  'battle/argos/journey': 'state.empty state.scanned state.visited here waterSeen',
  'battle/batch': 'set.ground shared', 'battle/bridge-route': 'inspected', 'battle/command/keys': 'captured', 'battle/command/choices': 'command',
  'battle/contacts': 'edges', 'battle/decks': 'again broken', 'battle/deck-picture': 'seen', 'battle/driver-sight': 'seen', 'battle/driver-wrecks': 'gone.get(c.tile.id)',
  'battle/driving': 'done', 'battle/escort-draw': 'center', 'battle/field': 'again', 'battle/ford-effects': 'wake damp',
  'battle/ground-grid': 'found', 'battle/halts': 'fallen.get(tile.id) again crossed', 'shared/idle': 'keys pointers', 'shared/page-entry': 'cleanups', 'battle/lifetime': 'held',
  'battle/models': 'seen', 'battle/navigation-graph': 'cells', 'battle/navigation-maps/names': 'selected',
  'battle/operation-plan': 'ids', 'battle/own-places': 'broadcasts', 'battle/piece-paints': 'known', 'battle/road-net': 'seen', 'battle/roads/attackers': 'attackers', 'battle/rods': 'each.hit',
  'battle/ruin-book': 'hooks.fallen.get(tile.id) tile.replaced', 'battle/ruin-cut': 'cover swapped', 'battle/cut-ahead': 'shelf',
  'battle/ruin-merged': 'seen', 'battle/ruin-tiers': 'cover', 'battle/ruins': 'waiting again changed',
  'battle/scene': 'adopted sprites batches', 'battle/spawn-trace': 'seen', 'battle/sprites': 'live',
  'battle/street-shelf': 'laid materials geometries', 'battle/street-cuts': 'seen', 'battle/street-memory': 'again', 'battle/fallen-fixtures': 'field', 'battle/crushed-cars': 'field', 'battle/street-knock': 'field', 'battle/target-lock': 'rangeReleased',
  'render/three': 'lit', 'battle/unit-copy': 'sources submitted waiting issued parts',
  'battle/unit-warm': 'objects casters compiled', 'battle/units': 'compiled',
  'audio/index': 'this._demoTimers this._passes', 'audio/library': 'this._effects this._fading',
  'enemies/factory/prepared': 'group.users', 'enemies/factory/skin': 'once',
  'input/mode': 'listeners', arrivals: 'listeners', 'world/buildings': 'prepared',
};
const storage = {
  'shared/storage': 'cityStorage/setItem cityStorage/removeItem',
  'battle/argos-run': 'argosRun argosRun/save',
  'battle/argos/journal': 'journal journal/flush',
  'battle/argos/saved': 'keepArgos/persist readArgos',
  'battle/hints': 'useHint',
  'battle/operation-plan': 'saveOperation',
};
const confirm = {
  'shared/storage': 'battleStorage/commit',
  // 앱을 내릴 때와 전투 중 15초마다 이어 할 자리를 남긴다. 나머지는 페이지를 열거나 전투에서 나올 때다.
  'battle/on-page/kept': 'keepBattle dropBattle returnBattle',
  'battle/armory-storage': 'createArmoryStorage/mirror',
  'mapped/timeline': 'mountTimeline/event.click',
  'sound/ambience': 'event.click',
  // 소리 단추와 소리 창, FPS 표시 단추를 누를 때만 저장한다.
  'audio/mix': 'set setExploreSound', 'ui/frame-meter': 'chooseMeter', 'ui/music-player/keep': 'set', 'ui/panel': 'saveTargetModes',
  'ui/music-recovery': 'saveMapMusic takeMapMusic',
  // 음악 플레이어에 유튜브 주소를 더하거나 지울 때만 저장한다.
  'ui/youtube-link': 'write',
};
// 음악 파일 저장소. 플레이어를 붙일 때 읽고, 사용자가 파일을 더하거나 지울 때 쓴다.
const database = { 'ui/user-files': 'open open/db.onversionchange act storedFiles' };
const has = (list, key, name) => list[key]?.split(' ').includes(name);

function nonGraph(file, { target, op, path, expression }) {
  if (op === 'add' && /\.(?:copy|set|multiplyScalar)\([\s\S]*\)$/.test(target)) return true;
  if (op === 'add' && has(collections, file, target)) return true;
  if (op === 'add' && file === 'battle/crumble-grind' && target === '(b.cleared ??= new Set())') return true;
  if (op === 'attach' && target === 'audio' && file === 'battle/index') return true;
  if (file === 'effects/spawn' && ['run.layer', 'session.layer'].includes(target)) return true;
  if (file === 'battle/scene' && ['sprites','batches','super'].includes(target) &&
      ['adopt/group.add','adopt/group.remove','add','remove','draw'].includes(path)) return true;
  if (target.endsWith('.classList')) return true;
  // 음악 플레이어 곡 목록의 한 줄(화면 요소).
  if (op === 'remove' && file === 'ui/music-player/shelf' && path === 'playerShelf/take' && target === 'row') return true;
  return op === 'remove' && /\.remove\(\)$/.test(expression) &&
    /^(?:archive|shortcut|menu|canvas|anchor|hud|dialog|button|frame|command)$/.test(target);
}

// 각 행마다 감사 결과를 남긴다. 위반 목록을 따로 줄이거나 수치 한도를 두지 않는다.
export function classify(row) {
  const file = row.file.replace(/^game-(map|mode)\/src\//, '').replace(/\.[cm]?[jt]sx?$/, '');
  const { op, path, target } = row;
  const loading = !path || has(assembly, file, path);
  if (op === 'context') return file === 'audio/context' && ['gameAudioContext', 'musicAudioContext'].includes(path) ? '단일 장치' : '위반';
  if (op === 'reference') return target === 'indexedDB' && path ? has(database, file, path) ? '저장 경계' : '위반' : '참조';
  if (op === 'close') {
    if (pageClose[file]?.[path]?.includes(target)) return '화면·파일 종료';
    // 되살리지 못한 효과음 장치를 새로 만들며 앞 장치를 닫는다. 장치는 하나만 남는다.
    if (file === 'audio/context' && path === 'replace' && target.replaceAll('?', '') === 'old') return '단일 장치';
    // 문서를 떠날 때 효과음·음악 장치를 모두 닫아 다음 화면에 남기지 않는다.
    if (file === 'audio/context' && path === 'closeAudioContexts' && ['oldDevice', 'oldMusic'].includes(target.replaceAll('?', ''))) return '화면·파일 종료';
    if (/^(?:image|.*\.image|.*\.large|archive|command|navigation|closing|lifetime|roads|assets\.roads|large|dialog|stock)$/.test(target.replaceAll('?', ''))) return '화면·파일 종료';
    // 전투와 무장고의 준비를 마치고 걷는 로딩 막이다.
    if (/^battle\/on-(?:map|page)\//.test(file) && ['cover', 'waiting'].includes(target)) return '화면·파일 종료';
    // 무장고 저장소의 IndexedDB 연결을 닫는다. 장면 물체가 아니다.
    if (file === 'battle/armory-storage' && target === 'db') return '저장 경계';
    if (has(database, file, path) && target === 'db') return '저장 경계';
    return '위반';
  }
  if (['setItem','removeItem','deleteDatabase','store'].includes(op) || op === 'clear' && /Storage|indexedDB/.test(target)) {
    // 다른 도시나 끊긴 지도를 새로 열 때 한 번만 쓴다. 탭의 진입 기록 외에는 저장하지 않는다.
    if (file === 'shared/entry-pass' && target === 'page.sessionStorage' &&
        (['issue', 'goHome'].includes(path) && op === 'setItem' || ['take', 'restoreHome'].includes(path) && op === 'removeItem')) return '저장 경계';
    if (has(storage, file, path) && ['records','storage'].includes(target)) return '메모리 기록';
    return has(confirm, file, path) ? '저장 경계' : '위반';
  }
  if (op === 'clear' && !/(?:scene|group|root|parent|object3d|mesh)$/i.test(target)) return '목록 비우기';
  if (['new','clone'].includes(op)) return loading ? '초기화' : '위반';
  if (op === 'remove' && pageRemove[file]?.[path]?.includes(target)) return '화면·파일 종료';
  if (nonGraph(file, row)) return '장면 외 연산';
  if (loading) return '초기화';
  if (['removeFromParent','remove'].includes(op) && has(cleanup, file, path)) return '종료';
  return '위반';
}
