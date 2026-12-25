import { argos as korean } from '../../shared/copy/ko.js';
import { fill, language, spokenPack } from '../../shared/copy/index.js';
import { memoriesIn, withTalks } from './talks.js';

export const argosCopy = () => withTalks(spokenPack().argos ?? korean, language());
export const argosLine = (name, values) => fill(argosCopy().lines[name], values);
/** 이동 중의 기억의 번호와 짝인 방송. */
export const argosMemories = () => memoriesIn(argosCopy());
