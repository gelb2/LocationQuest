// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 시작을 예약한 때부터 종료 알림까지 한 자리를 쓴다. 반복음과 감쇠 중인 소리도 포함한다.
export const MAX_EFFECT_SOURCES = 35;
export const EFFECT_GAP_MS = 50;
const families = {
  blast: [13, 'CannonBlast EnemyCannon MissileLaunch ImpactExplosion_weak ImpactExplosion_strong RodDescent RodImpact LosatShot Mortar120Shot'],
  // 호위전차의 포성과 착탄음은 우리 전차 주포의 자리를 쓰지 않는다. 함께 쓰면 주포의 울림이 잘리고 0.05초 안에 겹친 발은 빠진다.
  ally: [5, 'EscortCannon EscortImpact'],
  // 호위전차의 총이 먼저 난 작은 소리로 우리 총의 간격과 자리를 쓰면 우리 총소리가 빠진다. 전체 상한에도 이 7자리를 더해 두었다. 더하지 않으면 피격음과 적 포성이 더 빠진다.
  allyGun: [7, 'EscortHmgShot EscortAGLShot EscortKashtanFire_loop EscortCramFire_loop'],
  // 공중폭발은 연사음과 자리를 다투지 않는다.
  burst: [6, 'AirburstMlrs FlakBurst SalvoRush SalvoBurst'],
  gun: [8, 'AGLShot FlameBurst AutocannonShot GatlingShot HmgShot EnemyMG JetStrafe KashtanFire_start KashtanFire_loop KashtanFire_end CramFire_start CramFire_loop CramFire_end MlrsShot Autocannon30Shot Flak20Shot'],
  hit: [8, 'ShellWhoosh BulletWhiz BulletHit_concrete BulletHit_ground BulletHit_metal CasingDrop_small CasingDrop_large CasingPile EndcapDrop'],
  debris: [8, 'VehicleCrush_small VehicleCrush_large BuildingChip BuildingCollapse_low BuildingCollapse_tall'],
  jet: [4, 'JetApproach_loop JetFlyby JetAway BombWhistle'],
  signal: [6, 'BreachLaunch RadioSquelch_open RadioSquelch_close HatchSound_open HatchSound_close WaterEnter WaterExit WaterWade'],
  drive: [5, 'Drive_slow Drive_fast Drive_pivot Drive_synth'],
};

export class Polyphony {
  constructor() {
    this.groups = {};
    this.sounds = new Map();
    for (const [key, [limit, names]] of Object.entries(families)) {
      const group = this.groups[key] = { active: 0, peak: 0, limit };
      for (const name of names.split(' ')) {
        this.sounds.set(name, { group, active: 0, peak: 0, played: 0, last: -Infinity, request: 0 });
      }
    }
    this.active = this.peak = this.played = this.skippedCooldown = this.skippedLimit = 0;
    this.next = 0;
    this.slots = Array.from({ length: MAX_EFFECT_SOURCES }, (_, index) => ({
      index,
      source: null, sound: null, gain: null, pan: null, synth: false, leaving: false,
      nodes: [], voice: { src: null, gain: null, name: '', priority: 0 },
    }));
    this.ended = event => this.finishSynth(event.currentTarget);
  }

  prepare(ctx) {
    if (this.ctx === ctx) return;
    if (this.active) throw new Error('재생 중인 오디오 장치를 바꿀 수 없습니다.');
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
    if (this.blocked(name, layers, limit)) {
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
    if (group.active + layers > group.limit - (group === main.group ? reserved : 0)) return 'group';
    return this.active + layers > MAX_EFFECT_SOURCES - reserved ? 'all' : '';
  }

  /** 꼬리를 줄이는 소리는 이름과 갈래의 자리를 먼저 내놓는다. 재생원 자리는 끝날 때까지 쓴다. */
  leave(source) {
    for (const slot of this.slots) if (slot.source === source && !slot.leaving) {
      slot.leaving = true;
      slot.sound.active--;
      slot.sound.group.active--;
      return;
    }
  }

  // permit부터 start까지 한 호출 안에서 실행한다. 장치의 일회용 재생원만 새로 연결한다.
  channel() {
    for (let i = 0; i < MAX_EFFECT_SOURCES; i++) {
      const slot = this.slots[(this.next + i) % MAX_EFFECT_SOURCES];
      if (!slot.source) return slot;
    }
    throw new Error('효과음 채널이 부족합니다.');
  }

  started(slot, sound, source, synth = false) {
    this.next = (slot.index + 1) % MAX_EFFECT_SOURCES;
    slot.sound = sound;
    slot.source = source;
    slot.synth = synth;
    sound.last = sound.request;
    sound.peak = Math.max(sound.peak, ++sound.active);
    sound.played++;
    this.peak = Math.max(this.peak, ++this.active);
    this.played++;
    const group = sound.group;
    group.peak = Math.max(group.peak, ++group.active);
  }

  release(slot, source) {
    if (slot.source !== source) return;
    this.active--;
    if (!slot.leaving) {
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
