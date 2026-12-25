// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 높은 곳에서 정해 둔 자리로 내려오는 비행.
import * as THREE from 'three';

const flightTime = 3400, smooth = part => part * part * part * (part * (part * 6 - 15) + 10);

export function cameraFlight({ orbit, close, reduced, roofAt, changed }) {
  let flight;
  /** Comes down over the neighbourhood to the shot that is already set. */
  function arrive() {
    if (reduced) return;
    const end = new THREE.Spherical().setFromVector3(close.position.clone().sub(orbit.target));
    flight = { end, from: new THREE.Spherical(Math.max(300, end.radius * 6), .62, end.theta + 1.15) };
    orbit.enabled = false;
  }
  function land() {
    if (!flight) return;
    const { end } = flight;
    flight = undefined;
    orbit.enabled = true;
    close.position.setFromSpherical(end).add(orbit.target);
    close.lookAt(orbit.target);
    orbit.update();
    changed();
  }
  function advance(now) {
    flight.start ??= now;
    const part = (now - flight.start) / flightTime;
    if (part >= 1) return land();
    const { from, end } = flight, eased = smooth(part), at = new THREE.Spherical(
      from.radius * (end.radius / from.radius) ** eased,
      THREE.MathUtils.lerp(from.phi, end.phi, smooth(Math.min(1, part * 1.04) ** 1.5)),
      THREE.MathUtils.lerp(from.theta, end.theta, eased));
    close.position.setFromSpherical(at).add(orbit.target);
    for (let lift = 0; lift < 40 && close.position.y < roofAt(close.position.x, close.position.z) + 5; lift++) close.position.y += 1;
    close.lookAt(orbit.target);
    changed();
  }
  return { arrive, land, advance, get flying() { return Boolean(flight); } };
}
