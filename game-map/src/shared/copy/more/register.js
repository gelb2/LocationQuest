// 정본: [네 언어](../../../../../design/BATTLE-CANON.md#네-언어)
import { registerLanguageLoaders } from '../index.js';

registerLanguageLoaders('battle', {
  en: () => import('../en.js'),
  ja: () => import('../ja.js'),
  de: () => import('../de.js'),
});
