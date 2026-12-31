import { closeAudioContexts } from '../../../../game-mode/src/audio/context.js';
import { mountMusicPlayer } from '../../../../game-mode/src/ui/music-player.js';
import { saveMapMusic, takeMapMusic } from '../../../../game-mode/src/ui/music-recovery.mjs';
import { clearSoundtrack, soundtrackStats } from '../../../../game-mode/src/ui/soundtrack.js';
import { keepOnePanel } from '../panels.js';

export function battleMusic(stage, signal) {
  const recovery = takeMapMusic(history.state);
  const player = mountMusicPlayer(stage, { collapsed: true, bounded: true, recovery, recoverErrors: true });
  keepOnePanel(player, document.body, signal);
  let leaving, save = true;
  document.addEventListener('visibilitychange', () => {
    leaving = document.hidden && history.state?.mapRecovery ? player.snapshot() : undefined;
  }, { signal, capture: true });
  return {
    ready: player.soundtrack().catch(console.error),
    stop() { save = false; },
    sync: player.syncPlayback,
    stats: soundtrackStats,
    close() {
      if (save) saveMapMusic(history.state, leaving ?? player.snapshot());
      try { player.dispose(); }
      finally { clearSoundtrack(); closeAudioContexts(); }
    },
  };
}
