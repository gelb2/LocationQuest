import { argosDistrict, startCoordinates } from './districts.js';
import { transitAudio } from '../transit-audio.js';
import { journal } from './journal.js';
import { impactFeedback } from './impact.js';
import { argosHud, mountArchive } from './hud.js';
import { operationLog } from '../operation/log.js';
import { argosCopy, argosLine } from '../copy/argos.js';
import { strikeCopy } from '../copy/strike.js';
import { strikes } from '../breach.js';
import { fill } from '../../shared/copy/index.js';
import { createArgos } from './story.js';
import { places, sillimCenter } from './tables.js';
import { armory } from '../armory-state.js';
import { earnScrap, SCRAP } from '../scrap.js';
import { cityStorage } from '../../shared/storage.js';

const prefix = 'lq:argos-';
// 말풍선이 뜬 0.25초 뒤에 무전이 나오는 타격(2026-12-25 사용자 지시).
const paced = new Set(['escortDeploy', 'iffSpoof', 'rodsFromGod', 'precisionStrike']);
const emit = (name, detail) => window.dispatchEvent(new CustomEvent(prefix + name, { detail }));

export function openArgos({ covered = () => false, field, library, frame, city, query, position, gunPitch, random }) {
  const scope = new AbortController(), { signal } = scope;
  const sound = transitAudio(library), swam = [false, false, false, false];
  const view = argosHud(sound.radio);
  let storage = field.records, last, elapsed = 0, travelled = field.stats.driven, raised = false;
  try { storage ??= window.localStorage; } catch {}
  storage = cityStorage(storage, city.id);
  const reset = query.get('argos') === 'reset' && !window.history.state?.mapRecovery;
  const history = journal(storage, reset);
  view.record = (kind, text, was) => { if (history.append(kind, text, was) === 'news') { argos.unread.filed('news'); archive.unlock(); } };
  function checkpoint() {
    argos.persist();
    history.flush();
    storage?.flush?.();
  }
  window.addEventListener('pagehide', checkpoint, { signal });
  document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); }, { signal });
  const argos = createArgos({
    storage, reset, view, random, story: city.id === 'seoul',
    reboot: count => emit('reboot', { count }),
    euljiroReady: () => emit('euljiro-ready', {}),
    routePrinted: token => emit('route-printed', { token }),
  });
  addEventListener('lq:language', () => { argos.prime(); view.retell(); argos.retell(); }, { signal });
  const archive = mountArchive(argos, history, signal, on => { field.readingArchive = on; if (on) checkpoint(); });
  const display = document.getElementById('battle-display');
  const clearImpact = () => display.removeAttribute('data-impact');
  // 조각마다 같은 흔들림이 돈다. 늘 있는 상태 글의 것만 듣는다.
  for (const type of ['animationend', 'animationcancel']) display.addEventListener(type, event => {
    if (event.animationName === 'argos-impact' && event.target.matches('.field-status')) clearImpact();
  }, { signal });
  const impact = impactFeedback(argos.fieldLog, () => display.setAttribute('data-impact', ''),
    matchMedia('(prefers-reduced-motion: reduce)'));
  view.unlock = archive.unlock;
  const districtAt = city.id === 'seoul' ? argosDistrict(frame) : undefined;
  const sillim = city.id === 'seoul' ? frame.point(sillimCenter.lng, sillimCenter.lat) : undefined;
  const checkApproach = () => {
    if (sillim) argos.approachSillim(Math.hypot(position.x - sillim[0], position.z - sillim[1]));
  };
  let started = false, initialized = false;
  const handlers = {
    place: detail => {
      checkApproach(); argos.place(detail);
      // 한 바퀴에 장소마다 한 번만 온다(argos-run.js).
      if (!detail.reward) return;
      field.breach?.scan();
      if (places.get(detail.id)?.scanDurationMs) earnScrap(SCRAP.scan, field.stats);
      checkpoint();
    },
    loop: ({ count }) => { argos.loop(count); checkpoint(); armory.flush(); },
    'route-selected': detail => argos.routeSelected(detail),
    water: detail => argos.water(detail),
    route: ({ deviationM }) => {
      if (Number.isFinite(deviationM) && deviationM >= 0) argos.fieldLog(() => argosLine('deviation', { M: deviationM.toFixed(1) }), true);
    },
  };
  for (const [name, handle] of Object.entries(handlers)) {
    window.addEventListener(prefix + name, ({ detail }) => { if (started && detail && typeof detail === 'object') handle(detail); }, { signal });
  }
  const engagement = country => { if (started) argos.combat('FIRST_ENGAGEMENT', country); };
  const radio = trigger => country => { if (started) argos.combat(trigger, country); };
  field.argos = {
    engagement,
    hit(kind, source, calibre, country) {
      if (!started) return;
      impact.hit(field.clock, kind, source, calibre);
      if (kind === 'enemyShell' || kind === 'enemyRocket') argos.struck(country);
    },
    offset(out) { if (started) impact.offset(field.clock, out); },
    obstruction() {
      if (!started) return;
      argos.fieldLog(() => argosCopy().lines.obstruction, true);
      argos.combat('OBSTRUCTION_RAM');
    },
    dive: radio('AIR_STRIKE_INCOMING'),
    near: radio('CLOSE_RANGE_PANIC'),
    reinforce: radio('COALITION_REINFORCE'),
    collapse: () => { if (started) argos.combat('BUILDING_COLLAPSE'); },
    board(w, h) { if (started) argos.fieldLog(() => argosLine('board', { W: Math.round(w), H: Math.round(h) }), true); },
    kill(enemy, crushed) {
      if (!started) return;
      engagement(enemy.country);
      argos.hostileUnit(enemy.country, enemy.name);
      // 기종이 적힌 무전을 먼저 올려 몰살 무전보다 앞에 서게 한다.
      if (crushed && enemy.kind === 'heavy') argos.combat('TANK_CRUSH', enemy.country);
      else if (enemy.kind === 'air') argos.combat(enemy.isJet ? 'AIR_KILL' : 'HELI_DOWN', enemy.country);
      argos.killed(enemy.country);
    },
  };
  return {
    archive: archive.open,
    /** 작전 밖의 알림. 읽던 말풍선을 멈추고 끼어든다. */
    tell(text) { if (started) argos.notice(text); },
    /** 타격이 발동했다. 알림 문구가 있는 타격은 말풍선을 띄운다. */
    strike(name, picked) {
      if (!started) return;
      // 말풍선과 뒤따르는 무전은 언어를 바꿔도 같은 사건이다.
      if (name === 'cruiseSalvo' && random() < .5) name = 'cruiseSalvoGround';
      const note = () => strikeCopy(name).note, said = () => strikeCopy(name).radio;
      if (paced.has(name)) {
        if (said()) argos.pairRadio(said, {});
        argos.launched(note, picked);
        return;
      }
      if (note()) argos.notice(note);
      if (said()) argos.strikeRadio(said, {});
    },
    /** 피아식별 반전의 무전. 전투기와 지상군의 나라는 서로 다르다. 첫 무전은 발동 말풍선과 짝이다. */
    turned(line, jet, army, first) {
      if (started && argosCopy().breach.turned[line]) argos[first ? 'pairRadio' : 'strikeRadio'](() => [argosCopy().breach.turned[line]], () => {
        const { jets, armies, countries } = argosCopy().breach;
        return { JET: countries[jet], WING: jets[jet], ARMY: armies[army] };
      }, jet, army);
    },
    canFinish: argos.canFinish,
    deploy(operation) { argos.deploy(() => operationLog(operation), operation.fresh, operation.metres, operation.resortie); },
    start() {
      started = true;
      if (initialized) return;
      initialized = true;
      const [lat, lng] = startCoordinates(frame, position.x, position.z);
      argos.start(() => argosCopy().lines.start.map(line => fill(line, { LAT: lat, LNG: lng, SEED: field.seed })));
      travelled = field.stats.driven;
    },
    checkpoint,
    pause() { last = undefined; sound.pause(); },
    stop() { started = false; last = undefined; sound.stop(); archive.close(); checkpoint(); argos.hush(); impact.reset(); clearImpact(); },
    step(now, rate = 1) {
      if (!started) return;
      if (last !== undefined) elapsed += (now - last) * rate;
      last = now;
      argos.travel(field.stats.driven - travelled);
      travelled = field.stats.driven;
      const pitch = -gunPitch.rotation.x;
      if (pitch > .32 && !raised) { raised = true; argos.combat('MAIN_GUN_ELEVATE'); }
      else if (pitch < .26) raised = false;
      checkApproach();
      if (districtAt && field.tick % 15 === 0) {
        argos.district(districtAt(position.x, position.z));
      }
      const wet = field.ford.wet && !field.deckAt(position.x, position.z, position.y + .3);
      sound.step(wet);
      if (field.squad) for (let i = 0; i < field.squad.units.length; i++) {
        const { ford, live, root } = field.squad.units[i];
        if (live && swam[i] !== ford.wet) sound.splash(ford.wet, root.position);
        swam[i] = ford.wet;
      }
      impact.finish(field.clock);
      const aiming = field.breach?.aiming ?? -1;
      argos.aim(aiming >= 0, strikes[aiming]?.name);
      argos.step(elapsed, field.readingArchive || covered());
    },
    /** 카메라가 정해진 뒤 말풍선을 전차 위로 옮긴다. */
    follow(camera) { if (started) view.follow(camera, position); },
    talkBox: () => started ? view.talkBox() : null,
    dispose() { sound.stop(); clearImpact(); checkpoint(); scope.abort(); view.dispose(); field.argos = undefined; field.readingArchive = false; },
    test: {
      place(id, phase) { emit('place', { id, tier: places.get(id)?.tier, phase }); },
      approachSillim: argos.approachSillim,
      loop(count) { emit('loop', { count }); },
      routeSelected(stops, km) { emit('route-selected', { stops, km }); },
      water(kind, name) { emit('water', { kind, name }); },
      route(deviationM) { emit('route', { deviationM }); },
      district: argos.district,
      combat: argos.combat,
      hostileUnit: argos.hostileUnit,
    },
  };
}
