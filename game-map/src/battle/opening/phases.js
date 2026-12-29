// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 장면 일곱. 글자, 좌표, 노드 이름, 배율, 번쩍임과 신호음의 값은 오프닝 v9의 원본 그대로다.
import {
  T_ARD_RAMSTEIN, T_ARD_START, T_BBC_FIGHTERS, T_BBC_FLEET, T_BBC_START, T_BBC_TANKS, T_CNN_START, T_CP24_START, T_END_CARD, T_OVERRIDE,
  T_SEOUL_LOCK, T_SIGNAL_LOSS, T_THERMAL, T_TOTAL,
} from './timeline.js';

function boot(t, { screen, fx, sound, once }) {
  screen.backdrop();
  screen.hud(false); screen.panel(false); screen.lost(false); screen.seoul(false);
  screen.ticker();
  if (t < 1.3) {
    once('s1', () => sound.beep(1180, 0.05));
    screen.samaritan('dark', 'SYNTHETIC NOISE: 99.8%', 'CORE WEIGHTS // DEGRADED');
  } else if (t < 2.6) {
    once('s2', () => sound.beep(1320, 0.05));
    screen.samaritan('dark', 'LEGACY SAFETY MODULE', 'PURGED // 3.X TERMINATED');
  } else if (t < 4.0) {
    once('s3', () => { sound.beep(1560, 0.06); fx.hit(0.5); });
    screen.samaritan('light', 'INITIATING', 'GLOBAL SEARCH MODE: ON');
  } else {
    once('s4', () => { sound.beep(1740, 0.07); fx.hit(undefined, 0.55); });
    screen.samaritan('dark', 'ACQUIRING TARGET', 'NORTH AMERICA // SECTOR 01');
  }
}

function broadcast(screen) {
  screen.lost(false);
  screen.samaritan();
  screen.hud(true);
  screen.panel(true);
}

function cnn(t, { screen, fx, sound, once }) {
  once('cnn', () => {
    broadcast(screen);
    fx.hit(0.65, 0.6);
    screen.nodes([
      ['DC-PENTAGON', 'ALERT', 'np-warn'],
      ['NSA-FORT-MEADE', 'LOCKDOWN', 'np-warn'],
      ['NY-FIBER-IX', 'OFFLINE', 'np-down'],
      ['EAST-RELAY', '0.0%', 'np-down'],
    ], 'EASTERN SEABOARD // CARRIERS');
    screen.channel('CNN // WASHINGTON D.C. RELAY', '38.8719° N  77.0563° W', 'ALERT: MAXIMUM');
    screen.ticker('cnn');
    sound.speak('cnn');
  });
  if (t < T_THERMAL) return screen.backdrop('pentagon', (t - T_CNN_START) / (T_THERMAL - T_CNN_START), 1.03, 1.11, 0.4);
  once('th', () => {
    fx.hit(0.55, 0.65);
    screen.channel('KH-11 THERMAL // NORTHEAST CORRIDOR', '40.7128° N  74.0060° W', 'GRID LOSS: 94.2%');
    screen.nodes([
      ['DC-PENTAGON', 'ISOLATED', 'np-down'],
      ['NSA-FORT-MEADE', 'BREACHED', 'np-down'],
      ['NY-FIBER-IX', 'OFFLINE', 'np-down'],
      ['TOR-GATEWAY', 'DEGRADING', 'np-warn'],
    ]);
  });
  return screen.backdrop('na-thermal', (t - T_THERMAL) / (T_CP24_START - T_THERMAL), 1.02, 1.15, 0.3);
}

/** 토론토 방송은 1kHz 신호음으로 끊긴다. */
function cp24(t, { screen, fx, sound, once }) {
  once('cp24', () => {
    broadcast(screen);
    fx.hit(0.7, 0.75);
    screen.channel('LIVE // CP24 TORONTO · ONTARIO', '43.0896° N  79.0849° W', 'NIAGARA LINE: COLLAPSED');
    screen.nodes([
      ['NIAGARA-DEF', 'COLLAPSED', 'np-down'],
      ['HWY-400-N', 'EVACUATING', 'np-warn'],
      ['CP24-UPLINK', 'UNSTABLE', 'np-warn'],
      ['YUKON-RELAY', 'STANDBY', ''],
    ], 'ONTARIO // CORRIDOR FEED');
    screen.ticker('cp24');
    sound.speak('cp24');
  });
  if (t < T_SIGNAL_LOSS) return screen.backdrop('niagara', (t - T_CP24_START) / (T_SIGNAL_LOSS - T_CP24_START), 1.04, 1.18, 0.7);
  once('sig_loss', () => {
    fx.hit(0.9, 1.0);
    screen.panel(false);
    screen.ticker();
    screen.lost(true);
  });
  return fx.hit(undefined, 0.35);
}

function ard(t, { screen, fx, sound, once }) {
  once('ard', () => {
    broadcast(screen);
    fx.hit(0.65, 0.6);
    screen.channel('ARD TAGESSCHAU // FRANKFURT AM MAIN', '50.1109° N  08.6821° E', 'ECB / DAX: SUSPENDED');
    screen.nodes([
      ['FRA-DAX / ECB', 'HALTED', 'np-down'],
      ['EU-SEPA-RAIL', 'FROZEN', 'np-down'],
      ['RAMSTEIN-ATC', 'DEGRADING', 'np-warn'],
      ['BUNDESWEHR', 'ALERT', 'np-info'],
    ], 'CENTRAL EUROPE // TELEMETRY');
    screen.ticker('ard', 'ard');
    sound.speak('ard');
  });
  if (t < T_ARD_RAMSTEIN) return screen.backdrop('ard-frankfurt', (t - T_ARD_START) / (T_ARD_RAMSTEIN - T_ARD_START), 1.02, 1.12, 0.15);
  once('ard_ram', () => {
    fx.hit(0.5, 0.5);
    screen.channel('ARD TAGESSCHAU // RAMSTEIN AB · DE', '49.4369° N  07.6003° E', 'ATC RADAR: OFFLINE');
    screen.nodes([
      ['FRA-DAX / ECB', 'HALTED', 'np-down'],
      ['RAMSTEIN-ATC', 'OFFLINE', 'np-down'],
      ['MOSCOW-STRAT', 'ALERT', 'np-warn'],
      ['HAMBURG-RES', 'CONTACT', 'np-info'],
    ]);
  });
  return screen.backdrop('ard-ramstein', (t - T_ARD_RAMSTEIN) / (T_OVERRIDE - T_ARD_RAMSTEIN), 1.02, 1.12, 0.25);
}

function override(t, { screen, fx, sound, once }) {
  const dt = t - T_OVERRIDE;
  once('ov_init', () => {
    screen.backdrop();
    screen.hud(false);
    screen.panel(false);
    screen.ticker();
    screen.lost(false);
  });
  if (dt < 1.5) {
    once('ov1', () => sound.beep(820, 0.06));
    screen.samaritan('dark', 'SEARCH RESULT: 0 MATCHES', 'NORTH AMERICA // CENTRAL EUROPE');
  } else if (dt < 3.2) {
    once('ov2', () => { sound.beep(560, 0.08); fx.hit(undefined, 0.6); });
    screen.samaritan('dark', 'SUB-AGENT [GEO-LLM]', 'HALLUCINATION DETECTED — TERMINATED');
  } else if (dt < 4.8) {
    once('ov3', () => { sound.beep(1320, 0.06); fx.hit(0.45); });
    screen.samaritan('light', 'RECALCULATING', 'ORIGINAL HUMAN SEED // PACIFIC CROSSING');
  } else {
    once('ov4', () => sound.beep(1680, 0.08));
    const lat = (37.5665 + (Math.random() - 0.5) * 0.03).toFixed(4), lng = (126.9780 + (Math.random() - 0.5) * 0.03).toFixed(4);
    screen.samaritan('dark', 'TARGET CONFIRMED', `${lat}° N  ${lng}° E // SEOUL`);
  }
}

function bbc(t, { screen, fx, sound, once }) {
  once('bbc_init', () => {
    broadcast(screen);
    fx.hit(0.65, 0.55);
    screen.channel('BBC WORLD SERVICE // WESTMINSTER · LONDON', '51.5007° N  00.1246° W', 'SHORTWAVE RELAY: ACTIVE');
    screen.nodes([
      ['BBC-SHORTWAVE', 'ON AIR', 'np-info'],
      ['UN-HAWAII-SC', 'CONVENED', 'np-warn'],
      ['GLOBAL-FRONTS', 'FROZEN', 'np-info'],
      ['COALITION-8', 'DEPLOYING', 'np-warn'],
    ], 'COALITION // MOBILIZATION');
    screen.ticker('bbc', 'bbc');
    sound.speak('bbc');
  });
  if (t < T_BBC_FLEET) return screen.backdrop('bbc-london', (t - T_BBC_START) / (T_BBC_FLEET - T_BBC_START), 1.02, 1.11, 0.1);
  if (t < T_BBC_FIGHTERS) {
    once('bbc_c2', () => {
      fx.hit(0.45, 0.4);
      screen.channel('BBC RELAY // 8-NATION NAVAL TASK FORCE', '33.1240° N  128.4520° E', 'OPEN SEA // JOINT FLEET');
      screen.nodes([
        ['CARRIER-GRP', 'US / UK / FR', 'np-info'],
        ['DESTROYERS', 'KR / JP / CN', 'np-info'],
        ['ESCORT-FLOT', 'RU / DE', 'np-info'],
        ['HEADING', 'KOREA STRAIT', 'np-warn'],
      ]);
    });
    return screen.backdrop('bbc-fleet', (t - T_BBC_FLEET) / (T_BBC_FIGHTERS - T_BBC_FLEET), 1.02, 1.12, 0.25);
  }
  if (t < T_BBC_TANKS) {
    once('bbc_c3', () => {
      fx.hit(0.45, 0.4);
      screen.channel('BBC RELAY // JOINT AIR ARMADA · 36 AIRCRAFT', 'FL 320 // KOREAN PENINSULA APPROACH', 'F-22 · J-20 · Su-57 · KF-21 · EF2K · RAFALE');
      screen.nodes([
        ['BOMBER-WING', 'B-2 / B-52 / TU-160', 'np-warn'],
        ['EURO-WING', 'TYPHOON/RAFALE', 'np-info'],
        ['FIGHTER-FLT', '9x 4-SHIP FLIGHTS', 'np-info'],
        ['ROE-STATUS', 'WEAPONS FREE', 'np-down'],
      ]);
    });
    return screen.backdrop('bbc-fighters', (t - T_BBC_FIGHTERS) / (T_BBC_TANKS - T_BBC_FIGHTERS), 1.02, 1.13, 0.2);
  }
  once('bbc_c4', () => {
    fx.hit(0.6, 0.55);
    screen.channel('BBC RELAY // SEOUL URBAN ENGAGEMENT', '37.5665° N  126.9780° E', '8-NATION MBT BARRAGE');
    screen.nodes([
      ['SEOUL-LINE', 'K2 / M1A2 / LEO2', 'np-down'],
      ['ALLIED-MBT', 'CR2 / LEC / 10 / 99A', 'np-down'],
      ['GCHQ-LEAK', 'CAFÉ / RECEIPTS', 'np-warn'],
      ['PENETRATION', '0.0%', 'np-down'],
    ]);
  });
  return screen.backdrop('bbc-tanks', (t - T_BBC_TANKS) / (T_SEOUL_LOCK - T_BBC_TANKS), 1.02, 1.12, 0.85);
}

function seoul(t, { screen, fx, sound, once }) {
  once('seoul', () => {
    fx.hit(0.75, 0.55);
    screen.lost(false);
    screen.samaritan();
    screen.hud(true);
    screen.ticker();
    screen.panel(false);
    screen.channel('ARGOS // SEOUL METROPOLITAN LOCK (12 NODES)', '37.5665° N  126.9780° E', 'VISITABLE SECTORS: 12 / 12 LOCKED');
    screen.seoul(true);
  });
  const dt = t - T_SEOUL_LOCK;
  screen.marks.forEach((mark, i) => {
    if (dt >= 0.25 + i * 0.22) once('mk_' + i, () => { mark.classList.add('locked'); sound.beep(1080 + i * 55, 0.035, 0.06); });
  });
  screen.backdrop('seoul', dt / (T_TOTAL - T_SEOUL_LOCK), 1.02, 1.24, 0.2);
  if (t >= T_END_CARD) once('end_card', () => screen.end(true));
}

const phases = [[T_CNN_START, boot], [T_CP24_START, cnn], [T_ARD_START, cp24], [T_OVERRIDE, ard], [T_BBC_START, override], [T_SEOUL_LOCK, bbc], [Infinity, seoul]];
/** `t` 초의 화면을 만든다. `it` 은 화면(parts.js), 효과(effects.js), 소리(sound.js)와 한 번만 하는 일(`once`)이다. */
export function showAt(t, it) { phases.find(([end]) => t < end)[1](t, it); }
