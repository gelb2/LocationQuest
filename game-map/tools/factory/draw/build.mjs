// 정본: [담장과 옹벽](../../../../design/RENDERING-STRATEGY-CANON.md#담장과-옹벽)
// 화면 코드만 짧게 빌드한다(지도 자료는 복사하지 않는다). 전후 그림에 쓴다.
//   node tools/factory/draw/build.mjs <game-map 폴더> <출력 폴더>
import { build } from 'vite';
const [root, outDir] = process.argv.slice(2);
await build({ root, configFile: false, base: '/game-map/', publicDir: false, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
