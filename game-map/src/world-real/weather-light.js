// 정본: [날씨의 빛](../../../design/LIGHTING-EFFECTS-CANON.md#날씨의-빛)
// 흐림과 비가 시각의 빛을 어떻게 바꾸는지. 값은 화면에서 맞추는 어림값이다. 받은 빛은 고치지 않는다.

/** 해와 하늘빛의 배수, 색이 같은 밝기의 회색으로 가는 몫, 안개 짙기와 보이는 거리의 배수, 젖은 정도의 아래 값, 구름이 덮는 정도. */
const rules = {
  cloudy: { sun: .45, sky: 1.12, grey: .5, density: 1.5, far: .85, wet: 0, overcast: .75 },
  rain: { sun: .18, sky: 1.05, grey: .7, density: 2.2, far: .7, wet: .75, overcast: 1 },
};
const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const encoded = value => value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055;

/** `#rrggbb` 색을 밝기는 두고 `share` 만큼 회색으로 옮긴다. */
export function greyed(hex, share) {
  const code = Number.parseInt(hex.slice(1), 16), parts = [16, 8, 0].map(bits => linear(((code >> bits) & 255) / 255));
  const grey = .2126 * parts[0] + .7152 * parts[1] + .0722 * parts[2];
  return '#' + parts.map(value => Math.round(encoded(value + (grey - value) * share) * 255).toString(16).padStart(2, '0')).join('');
}

/** 날씨를 얹은 빛. 맑으면 받은 것을 그대로 돌려준다. */
export function weathered(profile, sky) {
  const rule = rules[sky];
  if (!rule) return profile;
  const grey = hex => hex && greyed(hex, rule.grey), { sun, air } = profile;
  return {
    ...profile,
    sun: { ...sun, intensity: sun.intensity * rule.sun },
    // 하늘빛을 키우는 것은 낮뿐이다. 밤은 더 밝아지지 않는다.
    sky: { ...profile.sky, intensity: profile.sky.intensity * (1 + (rule.sky - 1) * (profile.full ?? 0)), gradient: profile.sky.gradient.map(grey) },
    fog: grey(profile.fog),
    ...(profile.cloud && { cloud: grey(profile.cloud) }),
    // 공기 값은 밝기 표(JSON)를 그대로 가리키기도 하므로 새로 만든다.
    ...(air && { air: { ...air, color: grey(air.color), density: air.density * rule.density, far: air.far * rule.far, wet: Math.max(air.wet, rule.wet) } }),
    overcast: rule.overcast,
    ...(profile.key && { key: `${profile.key}:${sky}` }),
  };
}
