import { argos as korean } from '../../shared/copy/ko.js';
import { fill, spokenPack } from '../../shared/copy/index.js';

export const argosCopy = () => spokenPack().argos ?? korean;
export const argosLine = (name, values) => fill(argosCopy().lines[name], values);
