export const fordDepth = 3.5;
export const fordTime = 1.5;
export const fordSpeed = .5;
export const mayFord = (wet, han, deck, manual, destination) => wet && !deck && (manual || !han && destination);
export const fordPhase = (phase, wet, dt) => Math.max(0, Math.min(1, phase + (wet ? dt : -dt) / fordTime));
export const fordBlend = phase => phase * phase * (3 - 2 * phase);
