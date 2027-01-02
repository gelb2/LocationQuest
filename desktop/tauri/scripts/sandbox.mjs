// 샌드박스가 바깥 창 검사 폴더를 열지 않는다. 표준 출력으로 받은 그림은 실행 대본이 검사해서 쓴다.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function sandboxPicture() {
  const chunks = [];
  let length = 0;
  return {
    take({ data, offset }) {
      if (offset !== length || typeof data !== 'string' || data.length > 49152 ||
        !/^[a-zA-Z0-9+/]+=*$/.test(data) || length + data.length > 80 * 1024 * 1024) {
        throw new Error('샌드박스 그림 조각 순서나 크기 오류');
      }
      chunks.push(data);
      length += data.length;
    },
    async write(events, folder) {
      const event = name => events.find(row => row.event === name);
      if (!event('container')?.inside) throw new Error('샌드박스 컨테이너를 확인하지 못했습니다.');
      const saved = event('saved');
      if (!saved?.plan || saved.plan !== saved.chosen || !saved.argos || !(saved.driven > saved.from) || !event('cleared')?.count || !event('cleared').bytes) {
        throw new Error('샌드박스에서 진행 기록 저장과 검사 파일 정리를 확인하지 못했습니다.');
      }
      const picture = event('picture'), battle = event('sandbox');
      if (!length || picture?.length !== length || !battle) throw new Error('샌드박스 전투 그림이 빠졌습니다.');
      const bytes = Buffer.from(chunks.join(''), 'base64'), { default: sharp } = await import('sharp');
      const input = sharp(bytes), meta = await input.metadata();
      if (meta.format !== 'png' || meta.width !== battle.size[0] || meta.height !== battle.size[1]) {
        throw new Error('샌드박스 그림 크기가 게임과 다릅니다.');
      }
      const small = await input.resize(96, 54, { fit: 'inside' }).greyscale().raw().toBuffer();
      if (Math.max(...small) === Math.min(...small)) throw new Error('샌드박스 그림이 비었습니다.');
      writeFileSync(join(folder, 'sandbox.png'), bytes);
      picture.bytes = bytes.length;
    },
  };
}
