import { useHint } from '../hints.js';
import { configurePlayerCopy } from '../player-copy.js';
import { argosCopy } from './argos.js';
import { lands } from './ticker.js';

configurePlayerCopy({
  turnedLines: () => argosCopy().breach.turned,
  lands,
  useTargetHint: records => useHint('battle-hint-target', records),
});
