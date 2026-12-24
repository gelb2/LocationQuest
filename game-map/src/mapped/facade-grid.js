export const facadeSkirt = 1.2;
export const facadeGrid = { size: 128, width: 12, height: 9.6, rows: 3, columns: 5 };

export function facadeWindow(row, column) {
  return { x: column * 25 + 4, y: row * 42 + 6 };
}

/** 기단의 높이. 비탈을 가리려고 3m까지 올린 기단이 낮은 건물의 문과 창을 덮으면(남는 벽 1m 미만) 벽 높이의 3분의 1로 낮춘다. */
export const baseTop = (heightM = .6, wallM) => wallM - heightM < 1 ? Math.min(heightM, wallM / 3) : heightM;

/** Rows of windows follow the registered floors. Without a plausible number the height decides. */
export function storeys({ heightM, floors, registeredStoreys }) {
  const count = floors > 0 && (registeredStoreys || (heightM / floors > 2.4 && heightM / floors < 5.2)) ? floors : Math.max(1, Math.round(heightM / 3.2));
  return { count, height: heightM / count };
}
