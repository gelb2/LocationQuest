/** 휘고 일렁이는 천으로 그리는 종류. */
export const isCloth = kind => kind === 'wall-cloth' || kind === 'plaza-cloth' || kind === 'balloon';
/** 앞 줄에 적힌 판의 뒷면이나 옆면. 몸체는 앞 판이 가지고, 부서질 때 함께 떨어진다. */
export const isFace = kind => kind.endsWith('-face');
