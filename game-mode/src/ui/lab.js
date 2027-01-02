// 시험실: /game-mode 한 페이지 안에서 소리를 하나씩 듣고 유닛을 하나씩 돌려 본다. 패널 맨 아래 버튼이나 L 키(또는 ?lab)로 연다.
// 새 음원·사운드 개선·추가 유닛은 이 페이지 안에서 시험한다. 새 유닛은 units 목록에 한 줄을 더하면 시험실에 나온다.
import * as THREE from '../compat/three.js';
import { late } from '../late.js';
import { field } from '../field/hook.js';
import { audio, AUDITION } from '../audio/index.js';
import { mixChanges } from '../audio/mix.js';
import { addEnemyInstance } from '../enemies/meshes.js';
import { tankRoot } from '../tank/hull.js';
import { labelOf, units as made } from '../enemies/units/index.js';
import { setAimMode, updateSlotVisuals } from '../input/pointer.js';
import { refBuildings } from '../world/buildings.js';
import { clearExhibit, escortExhibits, stepExhibit } from '../escort/exhibit.js';
import { resetTankPosition, setEnemyFire, setMainAutoAim } from './panel.js';

let staged = null;   // 전시 중인 유닛 { root, label }
let turn = true;     // 돌려 보기
let lab, note, soundBox, unitBox, frame = 0, last = 0;

/** 자동기계가 만든 기종 하나를 세운다. */
function shown(spec) {
  const kind = { tank: 'heavy', carrier: 'light', heli: 'air' }[spec.kind], flying = spec.kind === 'heli';
  const x = field.ready ? tankRoot.position.x : 0, z = 26 + (field.ready ? tankRoot.position.z : 0), y = field.ready ? field.height(x, z) : 0;
  if (!kind) { const jm = late.takeUnit('jet', spec); if (!jm) return; jm.root.position.set(x, y + 7, z); jm.root.visible = true; return jm.root; }
  addEnemyInstance({ kind, spec, x, y: y + (flying ? 7 : 0), z, rotY: Math.PI, stationary: true });
}
const units = [
  ...[...made.values()].map(spec => ({ id: spec.id, label: `${labelOf(spec)} (${spec.ko})`, show: () => shown(spec) })),
  // 지도 전투의 호위전차는 묶어 그리므로(battle/escort-draw.js) 낱개는 시안 페이지에서만 세운다.
  ...field.id === 'map' ? [] : escortExhibits,
];

function clearStage() {
  // 전시 유닛은 터뜨리지 않고 조용히 치운다(전멸 K 는 파괴 연출을 낸다).
  for (const e of late.enemies) { e.alive = e.root.visible = false; if (e.shadowMesh) e.shadowMesh.visible = false; }
  late.enemies.length = 0;
  clearExhibit();
  if (staged?.jet) { staged.jet.visible = false; staged = null; }
}
function showUnit(unit) {
  clearStage();
  resetTankPosition();
  setEnemyFire(false);
  document.querySelector('[data-cam="enemies"]').click();
  const made = unit.show();
  if (unit.still) document.querySelector('[data-cam="aerial"]').click();
  staged = unit.still ? {} : made?.isObject3D ? { jet: made, root: made } : { root: late.enemies[late.enemies.length - 1]?.root };
  if (staged.root) field.layer?.(staged.root);
  for (const b of lab.querySelectorAll('[data-unit]')) b.classList.toggle('active', b.dataset.unit === unit.id);
  note.textContent = `${unit.label}을(를) 전시했습니다. 적 반격은 꺼 두었습니다(V).`;
}

// 지도 화면의 보안 정책은 글로 적은 style 속성을 막는다. 같은 값을 스크립트로 적는다.
const ownStyles = root => { for (const el of root.querySelectorAll('[data-style]')) { el.style.cssText = el.dataset.style; delete el.dataset.style; } };
const tags = () => { for (const row of soundBox.children) row.querySelector('[data-kind="new"]').disabled = !audio.hasFile(row.dataset.sound); };

// 시안 페이지의 강하 전시는 창을 닫아도 이어진다. 지도 전투에서는 창을 연 동안만 돈다.
const spinning = () => lab.classList.contains('open') || field.id !== 'map' && Boolean(staged);
function stopSpin() { cancelAnimationFrame(frame); frame = 0; }
function spin(ts) {
  frame = 0;
  if (!spinning()) return;
  const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
  stepExhibit(ts, dt);
  if (turn && staged?.root && lab.classList.contains('open')) staged.root.rotation.y += dt * 0.5;
  frame = requestAnimationFrame(spin);
}
function updateSpin() { if (!spinning()) stopSpin(); else if (!frame) frame = requestAnimationFrame(spin); }

export function toggleLab(open = !lab.classList.contains('open')) {
  lab.classList.toggle('open', open);
  updateSpin();
  if (document.body.hasAttribute('data-battle')) {
    document.body.toggleAttribute('data-battle-lab', open);
    if (!open) {
      setEnemyFire(true);
      setMainAutoAim(true);
      setAimMode('auto');
      if (!late.stabilizerOn) document.getElementById('btn-stab').click();
      if (!refBuildings.visible) document.getElementById('btn-buildings').click();
      // 시험실에서 옮긴 부포는 저장하지 않는다. 무장고에 저장한 장착으로 돌아간다.
      late.restoreLoadout?.();
    }
    updateSlotVisuals();
  }
  if (open) { tags(); audio.unlock(); audio.lib.ensureAll().then(tags); }
}
/** 시험실의 화면과 키를 만든다. 돌려주는 함수가 모두 거둔다. */
export function openLab() {
  const listeners = new AbortController(), { signal } = listeners;
  lab = document.createElement('div');
  lab.id = 'lab'; lab.className = 'panel';
  lab.innerHTML = `
  <div class="lab-head"><b>소리·유닛 시험실</b><button type="button" id="lab-close" aria-label="닫기">닫기</button></div>
  <div><div class="sec-label">소리 크기</div>
    <div class="slider-row"><span>음악 <b id="lbl-mix-music"></b> <button type="button" id="mute-music" class="lab-mute">끄기</button></span><input id="mix-music" type="range" min="0" max="100" /></div>
    <div class="slider-row" data-style="margin-top:6px;"><span>효과음 <b id="lbl-mix-sfx"></b> <button type="button" id="mute-sfx" class="lab-mute">끄기</button></span><input id="mix-sfx" type="range" min="0" max="100" /></div></div>
  <div><div class="sec-label">소리 듣기 (원본 합성음과 새 소리를 번갈아)</div><div class="lab-sounds" id="lab-sounds"></div></div>
  <div><div class="sec-label">주행음·배경음</div><div class="btn-row" id="lab-loops"></div></div>
  <div><div class="sec-label">유닛 하나씩 보기</div><div class="btn-row" id="lab-units"></div>
    <div class="btn-row" data-style="margin-top:5px;"><button type="button" id="lab-turn" class="active">돌려 보기</button><button type="button" id="lab-clear">전시 치우기</button></div></div>
  <div id="lab-note" data-style="font-size:10.5px; color:#c7b89c; line-height:1.4;">소리 이름 옆 표시는 지금 쓰는 소리의 출처입니다.</div>`;
  ownStyles(lab);
  document.body.appendChild(lab);
  note = lab.querySelector('#lab-note');

  soundBox = lab.querySelector('#lab-sounds');
  for (const name of Object.keys(AUDITION)) {
    const row = document.createElement('div');
    row.className = 'lab-sound'; row.dataset.sound = name;
    row.innerHTML = `<span>${name}</span><button type="button" data-kind="orig">원본</button><button type="button" data-kind="new">새 소리</button>`;
    soundBox.appendChild(row);
  }
  soundBox.addEventListener('click', e => {
    const b = e.target.closest('button[data-kind]');
    if (!b || b.disabled) return;
    const name = b.closest('[data-sound]').dataset.sound;
    const what = audio.audition(name, b.dataset.kind);
    tags();
    note.textContent = `${name}: ${what ?? '재생할 소리가 없습니다'}`;
  });

  // 음악·효과음 크기와 끄기
  const mixUI = kind => {
    const range = lab.querySelector('#mix-' + kind), label = lab.querySelector('#lbl-mix-' + kind), mute = lab.querySelector('#mute-' + kind);
    const sync = () => {
      range.value = Math.round(audio.mix[kind] * 100); label.textContent = range.value + '%';
      mute.classList.toggle('active', audio.mix[kind + 'Mute']); mute.textContent = audio.mix[kind + 'Mute'] ? '켜기' : '끄기';
    };
    range.oninput = () => audio.setVolume(kind, range.value / 100, false);
    range.onchange = () => audio.setVolume(kind, range.value / 100);
    mute.onclick = () => audio.setMute(kind, !audio.mix[kind + 'Mute']);
    mixChanges.addEventListener('change', sync, { signal });
    sync();
  };
  mixUI('music'); mixUI('sfx');

  const loops = lab.querySelector('#lab-loops');
  for (const k of ['Drive_slow', 'Drive_fast', 'Drive_pivot']) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = `${k} (3초)`; b.onclick = () => audio.driveDemo(k); loops.appendChild(b);
  }
  for (const [kind, label] of [['orig', '원본 로파이 BGM'], ['new', '새 BGM (LoFiBGM)']]) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = () => { const on = audio.toggleLoFiBGM(kind); b.classList.toggle('active', on); note.textContent = `${label} ${on ? '켬' : '끔'}${!on && kind === 'new' && !audio.hasFile('LoFiBGM') ? ' (새 곡 파일이 없습니다)' : ''}`; };
    loops.appendChild(b);
  }

  unitBox = lab.querySelector('#lab-units');
  for (const u of units) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.unit = u.id; b.textContent = u.label; b.onclick = () => showUnit(u); unitBox.appendChild(b);
  }
  lab.querySelector('#lab-turn').onclick = function () { turn = !turn; this.classList.toggle('active', turn); };
  lab.querySelector('#lab-clear').onclick = () => { clearStage(); for (const b of unitBox.children) b.classList.remove('active'); note.textContent = '전시를 치웠습니다.'; };

  lab.querySelector('#lab-close').onclick = () => toggleLab(false);

  // 패널 맨 아래의 여는 버튼(원본 패널 구성은 그대로 두고 끝에만 더한다)
  const entry = document.createElement('div');
  entry.innerHTML = '<div class="sec-label">소리·유닛 시험실</div><div class="btn-row"><button type="button" id="btn-lab" data-style="flex:1;">시험실 열기 (L)</button></div>';
  ownStyles(entry);
  document.querySelector('.panel').appendChild(entry);
  document.getElementById('btn-lab').onclick = () => toggleLab();
  window.addEventListener('keydown', e => {
    if (document.getElementById('battle-hud')?.hidden) return;
    if (e.code === 'KeyL' && (!e.repeat || !document.body.hasAttribute('data-battle')) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) { e.preventDefault(); toggleLab(); }
  }, { signal });

  late.closeLab = () => { if (lab.classList.contains('open')) toggleLab(false); };
  if (new URLSearchParams(location.search).has('lab')) toggleLab(true);
  return () => {
    late.closeLab();
    late.closeLab = undefined;
    stopSpin();
    listeners.abort();
    if (staged?.jet) staged.jet.visible = false;
    staged = null;
    lab.remove();
    entry.remove();
  };
}
