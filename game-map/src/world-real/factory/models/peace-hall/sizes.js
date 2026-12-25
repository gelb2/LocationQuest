// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 층의 높이. 문턱에서 잰 미터다.

export const podium = 1.9;
export const foot = -podium - 4;
// 줄띠의 높이(문턱에서 미터).
export const levels = [foot, 8.2, 14.1, 19.5, 29.2, 34.1, 46.3, 59.2], wingLevels = [foot, 8.2, 14.1, 19.5, 28.9];
export const set = i => .24 * Math.min(i, 6);
