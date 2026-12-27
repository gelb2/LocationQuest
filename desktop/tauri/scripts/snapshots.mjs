// 응답한 그림마다 실제 파일이 이번 실행에서 생겼는지, 화면 크기와 맞고 빈 그림이 아닌지 확인한다.
import { statSync } from 'node:fs';
import { join } from 'node:path';

export async function snapshots(events, out, began) {
  const pictures = events.filter(entry => entry.event === 'snapshot');
  if (!pictures.length) return;
  const { default: sharp } = await import('sharp');
  for (const shot of pictures) {
    const { name, width, height, scale } = shot;
    if (!/^[a-zA-Z0-9-]+$/.test(name)) throw new Error('창 그림 이름 오류');
    const file = join(out, name + '-window.tiff'), info = statSync(file);
    if (info.mtimeMs < began || !info.size) throw new Error(name + ' 그림이 갱신되지 않았습니다.');
    const input = sharp(file), meta = await input.metadata();
    if (meta.format !== 'tiff' || meta.width !== Math.round(width * scale) || meta.height !== Math.round(height * scale)) {
      throw new Error(name + ' 그림 크기 오류 ' + meta.width + '×' + meta.height);
    }
    const small = await input.resize(96, 54, { fit: 'inside' }).greyscale().raw().toBuffer();
    if (Math.max(...small) === Math.min(...small)) throw new Error(name + ' 그림이 비었습니다.');
    Object.assign(shot, { pixels: [meta.width, meta.height], bytes: info.size });
  }
}
