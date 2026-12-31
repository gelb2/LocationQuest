import { face } from './exterior-geometry.js';
import { lettering, paintCanvas } from './exterior-signs.js';

// Heights and panel spans are estimated from the November 2025 street views.
const boards = [
  [3, '소리숲 이비인후과', '#51645e', '#e5ede6'],
  [4, '오라클피부과의원', '#3087a1', '#e4f2f5'],
  [6, '365매일 한방병원', '#e2ae24', '#222951'],
  [7, '경희체화담한의원', '#315075', '#e9d28a'],
  [8, '광주시원비뇨의학과', '#cbdae1', '#24416b'],
  [9, '미켈란젤로병원', '#367e87', '#dbeee9'],
  [11, '톤즈의원 피부과', '#b86880', '#fff3ef'],
  [12, '광주웰니스내과의원', '#446384', '#edf4f4'],
];
const wrappedLevels = new Set([6, 7, 8, 9, 11]);
const cornerShare = .70;
const beltBoards = [
  [2, 'ASHLEY QUEENS 2F', '#aeb8bf', '#1c3038'],
  [4, '블리비의원', '#d1c2cb', '#55414f'],
  [11, '톤즈의원 피부과', '#b66d80', '#fff3ef'],
];
const rows = [...boards, ...beltBoards];

export const towerBoardSign = {
  width: 1024,
  height: 1024,
  alphaTest: .55,
  draw(paint, width = 1024, height = 1024) {
    const rowHeight = height / rows.length;
    paint.textAlign = 'center';
    paint.textBaseline = 'middle';
    rows.forEach(([level, label, background, ink], row) => {
      const top = row * rowHeight;
      paint.globalAlpha = .91;
      paint.fillStyle = background;
      paint.fillRect(0, top + 3, width, rowHeight - 6);
      paint.globalAlpha = 1;
      paint.fillStyle = ink;
      paint.font = '700 55px sans-serif';
      const center = top + rowHeight * .52;
      if (row < boards.length && wrappedLevels.has(level)) {
        paint.fillText(label, width * cornerShare * .5, center, width * cornerShare * .87);
        paint.fillText(label, width * (1 + cornerShare) * .5, center, width * (1 - cornerShare) * .85);
      } else {
        paint.fillText(label, width * .5, center, width * .88);
      }
    });
  },
};

export function towerBoardMaterial() {
  const material = lettering('GA Tower clinic panels', paintCanvas(towerBoardSign));
  material.alphaTest = towerBoardSign.alphaTest;
  material.roughness = .77;
  return material;
}

function boardUV(row, left, right) {
  const top = 1 - (row + .035) / rows.length;
  const bottom = 1 - (row + .965) / rows.length;
  return [[right, bottom], [left, bottom], [left, top], [right, top]];
}

export function towerBoards(batch, { sides, floor, floors }) {
  const { east, corner } = sides;
  boards.forEach(([level], row) => {
    const span = floors[level] - floors[level - 1];
    const bottom = floor + floors[level - 1] + span * .22;
    const top = bottom + span * (level === 6 || level === 11 ? .62 : .49);
    if (wrappedLevels.has(level)) {
      const eastStart = east.length * .66;
      const cornerEnd = corner.length - 1.13;
      face(batch, east, eastStart, east.length, bottom, top, .195, boardUV(row, cornerShare, .995));
      face(batch, corner, 0, cornerEnd, bottom, top, .195, boardUV(row, .005, cornerShare));
    } else {
      face(batch, corner, .2, corner.length - 1.13, bottom, top, .195, boardUV(row, .005, .995));
    }
  });
  beltBoards.forEach(([level], row) => {
    const bottom = floor + floors[level] - 1.07;
    face(batch, east, 2.5, east.length * .54, bottom, bottom + .84, .146,
      boardUV(boards.length + row, .005, .995));
  });
}
