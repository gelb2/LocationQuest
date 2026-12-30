import { aimRaycaster, aimTargetWorld, cursorNDC, lblPitchEl, slPitchEl } from '../input/pointer.js';
import { configurePlayerControls } from '../tank/drive-port.js';
import { dial, say, tint } from './dials.js';
import { keys, lblYawEl, slYawEl, telemetryEl } from './panel.js';

configurePlayerControls({
  keys, aimRaycaster, aimTargetWorld, cursorNDC,
  writeYaw: degrees => dial(slYawEl, lblYawEl, degrees),
  writePitch: degrees => dial(slPitchEl, lblPitchEl, degrees),
  writeTelemetry(text, color) {
    say(telemetryEl, text);
    tint(telemetryEl, color);
  },
});
