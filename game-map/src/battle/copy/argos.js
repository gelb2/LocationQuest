import { argos as korean } from './ko.js';
import { fill, spokenPack } from './index.js';

export const argosCopy = () => spokenPack().argos ?? korean;
export const argosLine = (name, values) => fill(argosCopy().lines[name], values);
