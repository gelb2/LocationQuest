// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 시작을 예약한 때부터 종료 알림까지 한 자리를 쓴다. 반복음도 포함한다. 다른 소리에 밀려난 소리는 자리를 바로 내놓고 0.12초 동안 여분 자리에서 잦아든다.
export const MAX_EFFECT_SOURCES = 54;
/** 무전과 호위전차 연사의 시작·끝음이 전체 상한과 따로 쓰는 자리. */
export const KEPT_SOURCES = 6;
/** 밀려난 소리가 0.12초 동안 잦아드는 여분 자리. 전체 상한에 넣지 않는다. */
const FADING_SOURCES = 8;
export const EFFECT_GAP_MS = 50;
const families = {
  // 0.933초마다 세 발씩 나가고 한 발이 길게는 3.36초 울린다. 열두 자리면 앞 발의 꼬리를 자르지 않는다.
  main: [12, 'CannonBlast'],
  blast: [12, 'EnemyCannon MissileLaunch ImpactExplosion_weak ImpactExplosion_strong RodDescent RodImpact LosatShot Mortar120Shot CruiseLaunch HaropLaunch CruiseImpact'],
  // 호위전차의 포성과 착탄음은 우리 전차 주포의 자리를 쓰지 않는다. 함께 쓰면 주포의 울림이 잘리고 0.05초 안에 겹친 발은 빠진다.
  ally: [6, 'EscortCannon EscortImpact'],
  // 호위전차의 총이 먼저 난 작은 소리로 우리 총의 간격과 자리를 쓰면 우리 총소리가 빠진다. 전체 상한에도 이 7자리를 더해 두었다.
  allyGun: [7, 'EscortHmgShot EscortAGLShot EscortKashtanFire_loop EscortCramFire_loop'],
  // 공중폭발은 연사음과 자리를 다투지 않는다.
  burst: [6, 'AirburstMlrs FlakBurst SalvoRush SalvoBurst LocaasSplit'],
  // 처음 끼운 다섯 문이 함께 쏘면 중기관총 4, 유탄발사기 3, 화염방사기 7, 연사 반복음 2로 열여섯 자리를 쓴다.
  gun: [16, 'AGLShot FlameBurst AutocannonShot GatlingShot HmgShot EnemyMG JetStrafe KashtanFire_start KashtanFire_loop KashtanFire_end CramFire_start CramFire_loop CramFire_end MlrsShot Autocannon30Shot Flak20Shot'],
  hit: [8, 'ShellWhoosh BulletWhiz BulletHit_concrete BulletHit_ground BulletHit_metal CasingDrop_small CasingDrop_large CasingPile EndcapDrop'],
  debris: [8, 'VehicleCrush_small VehicleCrush_large BuildingChip BuildingCollapse_low BuildingCollapse_tall'],
  jet: [4, 'JetApproach_loop JetFlyby JetAway AS03Exit BombWhistle'],
  signal: [6, 'BreachLaunch HatchSound_open HatchSound_close WaterEnter WaterExit WaterWade'],
  // 예약 갈래(셋째 값). 전투가 붐벼 전체 자리가 차도 무전과 아군의 연사 시작·끝은 들린다.
  radio: [2, 'RadioSquelch_open RadioSquelch_close', true],
  allyCue: [4, 'EscortKashtanFire_start EscortKashtanFire_end EscortCramFire_start EscortCramFire_end', true],
  // 순항탄의 급강하음과 비행 반복음. 다른 무기의 자리를 쓰지 않는다.
  cruise: [6, 'CruiseDive CruiseFly_loop HaropLoiter_loop'],
  drive: [5, 'Drive_slow Drive_fast Drive_pivot Drive_synth'],
};

export class Polyphony {
  constructor() {
    this.groups = {};
    this.sounds = new Map();
    for (const [key, [limit, names, kept = false]] of Object.entries(families)) {
      const group = this.groups[key] = { active: 0, peak: 0, limit, kept };
      for (const name of names.split(' ')) {
        this.sounds.set(name, { group, active: 0, peak: 0, played: 0, last: -Infinity, request: 0 });
      }
    }
    this.active = this.peak = this.played = this.skippedCooldown = this.skippedLimit = 0;
    this.next = this.used = 0;
    this.slots = Array.from({ length: MAX_EFFECT_SOURCES + KEPT_SOURCES + FADING_SOURCES }, (_, index) => ({
      index,
      source: null, sound: null, gain: null, pan: null, synth: false, leaving: false,
      nodes: [], voice: { src: null, gain: null, name: '', priority: 0 },
    }));
    this.ended = event => this.finishSynth(event.currentTarget);
  }

  prepare(ctx) {
    if (this.ctx === ctx) return;
    if (this.used) throw new Error('재생 중인 오디오 장치를 바꿀 수 없습니다.');
    for (const slot of this.slots) {
      slot.gain = ctx.createGain();
      slot.pan = ctx.createStereoPanner?.();
    }
    this.ctx = ctx;
  }

  // 합성음은 한 효과에 쓰는 재생원 수를 모두 확보할 수 있을 때만 시작한다.
  permit(name, at, layers = 1, limit = MAX_EFFECT_SOURCES) {
    const sound = this.sounds.get(name);
    if (!sound) throw new Error('효과음 분류가 없습니다. ' + name);
    if (this.cooling(name, at)) {
      this.skippedCooldown++;
      return null;
    }
    // 잦아드는 소리가 여분 자리를 넘겨 쌓이면 빈 재생원이 모자랄 수 있다.
    if (this.blocked(name, layers, limit) || this.used + layers > this.slots.length) {
      this.skippedLimit++;
      return null;
    }
    sound.request = at;
    return sound;
  }

  cooling(name, at) { return at - this.sounds.get(name).last < EFFECT_GAP_MS / 1000 - 1e-9; }

  /** 새 소리를 막는 상한. 'sound'는 같은 이름, 'group'은 같은 갈래, 'all'은 전체 재생원이다. 자리가 있으면 빈 글. */
  blocked(name, layers, limit) {
    const sound = this.sounds.get(name), group = sound.group;
    // 주포가 쉬는 동안에도 가장 높은 우선순위인 첫 포성을 위한 자리를 남긴다.
    const main = this.sounds.get('CannonBlast');
    const reserved = sound !== main && !main.active ? 1 : 0;
    if (sound.active + layers > limit) return 'sound';
    if (group.active + layers > group.limit) return 'group';
    if (group.kept) return '';
    return this.active + layers > MAX_EFFECT_SOURCES - reserved ? 'all' : '';
  }

  /** 꼬리를 줄이는 소리는 이름·갈래·전체의 자리를 먼저 내놓는다. 재생원과 음량 노드는 끝날 때까지 쓴다. */
  leave(source) {
    for (const slot of this.slots) if (slot.source === source && !slot.leaving) {
      slot.leaving = true;
      if (!slot.sound.group.kept) this.active--;
      slot.sound.active--;
      slot.sound.group.active--;
      return;
    }
  }

  /** 재생원 자리가 하나도 없다. */
  get full() { return this.used === this.slots.length; }

  // permit부터 start까지 한 호출 안에서 실행한다. 장치의 일회용 재생원만 새로 연결한다.
  channel() {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[(this.next + i) % this.slots.length];
      if (!slot.source) return slot;
    }
    throw new Error('효과음 채널이 부족합니다.');
  }

  started(slot, sound, source, synth = false) {
    this.next = (slot.index + 1) % this.slots.length;
    slot.sound = sound;
    slot.source = source;
    this.used++;
    slot.synth = synth;
    sound.last = sound.request;
    sound.peak = Math.max(sound.peak, ++sound.active);
    sound.played++;
    const group = sound.group;
    if (!group.kept) this.peak = Math.max(this.peak, ++this.active);
    this.played++;
    group.peak = Math.max(group.peak, ++group.active);
  }

  release(slot, source) {
    if (slot.source !== source) return;
    this.used--;
    if (!slot.leaving) {
      if (!slot.sound.group.kept) this.active--;
      slot.sound.active--;
      slot.sound.group.active--;
    }
    slot.sound = slot.source = slot.voice.src = null;
    slot.synth = slot.leaving = false;
    slot.gain.gain.cancelScheduledValues(0);
    slot.gain.gain.value = 0;
    if (slot.pan) {
      slot.pan.pan.cancelScheduledValues(0);
      slot.pan.pan.value = 0;
    }
  }

  startSynth(sound, source, when, offset, duration) {
    const slot = this.channel();
    try {
      if (offset === undefined) source.start(when);
      else source.start(when, offset, duration);
    } catch (error) {
      source.disconnect();
      slot.gain.disconnect();
      slot.gain.gain.cancelScheduledValues(0);
      throw error;
    }
    this.started(slot, sound, source, true);
    source.onended = this.ended;
  }

  finishSynth(source) {
    for (const slot of this.slots) if (slot.synth && slot.source === source) {
      source.onended = null;
      source.disconnect();
      slot.gain.disconnect();
      this.release(slot, source);
      return;
    }
  }

  stopSynth() {
    for (const slot of this.slots) if (slot.synth) {
      slot.source.stop();
      this.finishSynth(slot.source);
    }
  }

  resetCooldown() {
    for (const sound of this.sounds.values()) sound.last = -Infinity;
  }

  snapshot() {
    const { active, peak, played, skippedCooldown, skippedLimit } = this;
    const groups = {}, sounds = {};
    for (const [name, group] of Object.entries(this.groups)) groups[name] = { ...group };
    for (const [name, entry] of this.sounds) if (entry.played) {
      sounds[name] = { peak: entry.peak, active: entry.active, played: entry.played };
    }
    return { limit: MAX_EFFECT_SOURCES, cooldownMs: EFFECT_GAP_MS,
      active, peak, played, skippedCooldown, skippedLimit, groups, sounds };
  }
}
