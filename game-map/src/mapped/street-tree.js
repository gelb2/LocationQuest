// 정본: [2D 지도와 핀](../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
// 기록된 가로수의 수종, 높이, 수관 폭과 시드를 2D와 3D가 함께 계산한다.
import { hashId, treeForm } from './spatial.js';

export const crownWidths = [.92, 1.05, 1.0, 1.2, .78, .96];

/** The kind of a recorded street tree from its species name (Seoul's street tree list). Others take a street tree's usual kinds. */
export function streetKind(tree) {
  const name = tree.speciesCode ?? '';
  if (/은행/.test(name)) return 4;
  if (/벚|살구|매화|꽃사과|자두|복숭아/.test(name)) return 3;
  if (/소나무|반송|금강송|향나무|주목|메타세쿼이아|잣나무|전나무|히말라야/.test(name)) return 0;
  if (/단풍|복자기|신나무|공작/.test(name)) return 5;
  if (/참나무|상수리|갈참|신갈|졸참|굴참/.test(name)) return 1;
  if (name && !/^TRE/.test(name)) return 1;
  return [1, 1, 5, 3, 4][(hashId(tree.id) >>> 8) % 5];
}

// 조각을 여는 동안에는 수종과 크기만 필요하다. 가지의 좌표는 정밀 모형을 요청할 때 계산한다.
export function streetMetrics(tree) {
  const form = treeForm(tree), seed = hashId(tree.id), variant = streetKind(tree);
  return { form, seed, variant, turn: seed % 628 / 100, spread: form.radius * crownWidths[variant] };
}
