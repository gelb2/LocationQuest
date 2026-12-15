export const facadeSkirt = 1.2;
export const facadeGrid = { size: 128, width: 12, height: 9.6, rows: 3, columns: 5 };

export function facadeWindow(row, column) {
  return { x: column * 25 + 4, y: row * 42 + 6 };
}

/** Rows of windows follow the registered floors. Without a plausible number the height decides. */
export function storeys({ heightM, floors, registeredStoreys }) {
  const count = floors > 0 && (registeredStoreys || (heightM / floors > 2.4 && heightM / floors < 5.2)) ? floors : Math.max(1, Math.round(heightM / 3.2));
  return { count, height: heightM / count };
}
