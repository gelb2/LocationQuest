// 기록: [게임 모드 계획](../records/GAME-MODE-PLAN-20261219.md)
// 게임 모드 시안(HT-03)의 Three.js 판. `npm run build:game-mode` 가 public/game-mode 로 내보낸다.
import { drawRules } from '../verification/draw-rules/vite.mjs';

export default { base: '/game-mode/', plugins: [drawRules()], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } };
