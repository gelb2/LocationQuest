// 정본: [네 언어](../../../../design/BATTLE-CANON.md#네-언어)
// 제로데이 소설. zero-day.json 은 사용자가 쓴 한국어 원고라 고치지 않는다. 옮긴 판은 장과 줄이 원고와 하나씩 맞는다.
import ko from './zero-day.json' with { type: 'json' };
import en from './zero-day.en.json' with { type: 'json' };
import ja from './zero-day.ja.json' with { type: 'json' };
import de from './zero-day.de.json' with { type: 'json' };
import { language } from '../../shared/copy/index.js';

export const editions = { ko, en, ja, de };
/** 고른 언어의 열한 장. */
export const zeroDay = () => editions[language()];
