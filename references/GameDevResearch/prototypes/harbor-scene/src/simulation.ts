export type BoatState = { x: number; z: number; heading: number; speed: number; time: number; paused: boolean; auto: boolean };
export const initialState = (): BoatState => ({ x: 0, z: 0, heading: 0, speed: 2, time: 0, paused: false, auto: true });
export function step(s: BoatState, seconds: number, steer = 0, throttle = 0): void {
  if (s.paused || !Number.isFinite(seconds) || seconds <= 0) return;
  const dt = Math.min(seconds, 0.05);
  s.time += dt;
  if (steer || throttle) s.auto = false;
  s.speed = Math.max(0, Math.min(5, s.speed + throttle * dt * 2));
  s.heading += (s.auto ? 0.18 : steer * 0.8) * dt;
  s.x += Math.sin(s.heading) * s.speed * dt;
  s.z += Math.cos(s.heading) * s.speed * dt;
  if (Math.abs(s.x) > 24 || Math.abs(s.z) > 24) {
    s.x = Math.max(-24, Math.min(24, s.x)); s.z = Math.max(-24, Math.min(24, s.z));
    s.heading += Math.PI;
  }
}
