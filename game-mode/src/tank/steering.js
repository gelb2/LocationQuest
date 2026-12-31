import { motion, publish } from './state-port.js';
import * as THREE from '../compat/three.js';
import { rollPull } from './rock.js';

// ============================================================
// 8. TRACKED DIFFERENTIAL STEERING POLICY (Portable to LocationQuest)
//    Driver-Left track = sideSign +1 (+X), Driver-Right track = sideSign -1 (-X)
// ============================================================
class TrackedSteeringPolicy {
  constructor() {
    this.maxFwd = 8.4;
    this.maxRev = 4.6;
    this.pivotTrackSpd = 4.8;
    this.effTrackWidth = 10.2;
    this.accelRate = 5.4;
    this.brakeRate = 9.2;
    this.vL = 0;
    this.vR = 0;
    this.trackDistL = 0;
    this.trackDistR = 0;
    this.linearVel = 0;
    this.yawRate = 0;
    this.pitchAng = 0; this.pitchVel = 0;
    this.rollAng = 0;  this.rollVel = 0;
    this.modeLabel = '대기';
    this.isPivot = false;
  }
  reset() {
    this.vL = this.vR = this.linearVel = this.yawRate = 0;
    this.pitchAng = this.pitchVel = this.rollAng = this.rollVel = 0;
    this.modeLabel = '대기'; this.isPivot = false;
  }
  update(throttle, steer, dt) {
    let tgtL = 0, tgtR = 0;
    if (Math.abs(throttle) > 0.01) {
      const base = throttle > 0 ? throttle * this.maxFwd : throttle * this.maxRev;
      if (Math.abs(steer) > 0.01) {
        // 지도에서 스스로 몰 때는 steer 의 크기만큼만 꺾는다. 키와 원본 화면은 언제나 끝까지 꺾는다.
        const bend = motion.gradedSteer ? Math.min(1, Math.abs(steer)) : 1;
        const innerFactor = bend < 1 ? 1 - 0.92 * bend : 0.08;
        const outerFactor = 1 + 0.12 * bend;
        const turnLeft = steer > 0;
        if (throttle > 0) {
          tgtL = turnLeft ? base * innerFactor : base * outerFactor;
          tgtR = turnLeft ? base * outerFactor : base * innerFactor;
        } else {
          tgtL = turnLeft ? base * outerFactor : base * innerFactor;
          tgtR = turnLeft ? base * innerFactor : base * outerFactor;
        }
        this.modeLabel = turnLeft ? '차동 좌선회' : '차동 우선회';
      } else {
        tgtL = base; tgtR = base;
        this.modeLabel = throttle > 0 ? '정방향 직진' : '역방향 후진';
      }
      this.isPivot = false;
    } else if (Math.abs(steer) > 0.01) {
      tgtL = -steer * this.pivotTrackSpd;
      tgtR =  steer * this.pivotTrackSpd;
      this.modeLabel = steer > 0 ? '제자리 초신지 좌선회' : '제자리 초신지 우선회';
      this.isPivot = true;
    } else {
      this.modeLabel = (Math.abs(this.vL) > 0.15 || Math.abs(this.vR) > 0.15) ? '관성 제동' : '대기';
      this.isPivot = (this.vL * this.vR < -0.25);
    }

    const prevLin = this.linearVel;
    const approach = (cur, tgt) => {
      const sameDir = (cur * tgt > 0) && (Math.abs(tgt) > Math.abs(cur));
      const rate = sameDir ? this.accelRate : this.brakeRate;
      const diff = tgt - cur;
      const step = rate * dt;
      return Math.abs(diff) <= step ? tgt : cur + Math.sign(diff) * step;
    };
    this.vL = approach(this.vL, tgtL);
    this.vR = approach(this.vR, tgtR);

    this.linearVel = (this.vL + this.vR) * 0.5;
    this.yawRate = (this.vR - this.vL) / this.effTrackWidth;
    this.trackDistL += this.vL * dt;
    this.trackDistR += this.vR * dt;

    const linAccel = (this.linearVel - prevLin) / Math.max(0.008, dt);
    const tgtPitch = THREE.MathUtils.clamp(-linAccel * 0.0055, -0.042, 0.042);
    const tgtRoll = THREE.MathUtils.clamp(this.yawRate * (Math.abs(this.linearVel) * 0.007 + 0.025), -0.035, 0.035);
    this.pitchVel += ((tgtPitch - this.pitchAng) * 28.0 - this.pitchVel * 6.5) * dt;
    this.pitchAng += this.pitchVel * dt;
    this.rollVel += rollPull(tgtRoll, this.rollAng, this.rollVel) * dt;
    this.rollAng += this.rollVel * dt;

    return {
      vL: this.vL, vR: this.vR,
      linearVel: this.linearVel, yawRate: this.yawRate,
      isPivot: this.vL * this.vR < -0.25
    };
  }
}

export const steeringPolicy = new TrackedSteeringPolicy();
publish('steeringPolicy', steeringPolicy);
