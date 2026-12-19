// 벽 무늬 24장과 때 마스크를 화면 밖에서 그린다. 화면에서 그리면 휴대전화가 몇 초 굳는다.
import { KINDS, synthesize, synthesizeGrime } from './texture-synth.js';

self.onmessage = ({ data: size }) => {
  const layer = size * size * 4, color = new Uint8Array(layer * KINDS.length), data = new Uint8Array(layer * KINDS.length);
  KINDS.forEach((kind, index) => { const sheet = synthesize(kind.name, size); color.set(sheet.color, index * layer); data.set(sheet.data, index * layer); });
  const grime = synthesizeGrime(size);
  self.postMessage({ size, color, data, grime }, [color.buffer, data.buffer, grime.buffer]);
};
