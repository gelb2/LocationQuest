// 정본: [순항 미사일 살보](../../../design/BATTLE-CANON.md#순항-미사일-살보)
// Gemini Neon의 HT-01·HT-03 시안에서 가져온 색과 질감. 전투를 준비할 때 한 번만 만든다.
import * as T from 'three';

const TEX_SIZE = 256;

function faces() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const uvPt = (px, py) => [px / TEX_SIZE, 1 - py / TEX_SIZE];

  function pushVert(p, n, uv) {
    positions.push(p[0], p[1], p[2]);
    normals.push(n[0], n[1], n[2]);
    uvs.push(uv[0], uv[1]);
  }

  function pushTri(a, b, c, nA, nB, nC, uvA, uvB, uvC) {
    pushVert(a, nA, uvA);
    pushVert(b, nB, uvB);
    pushVert(c, nC, uvC);
  }

  function pushFlatQuad(a, b, c, d, uvA, uvB, uvC, uvD) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const n = [nx, ny, nz];
    pushTri(a, b, c, n, n, n, uvA, uvB, uvC);
    pushTri(a, c, d, n, n, n, uvA, uvC, uvD);
  }

  return { positions, normals, uvs, uvPt, pushTri, pushFlatQuad };
}

export function salvoGeometry() {
  const { positions, normals, uvs, uvPt, pushTri, pushFlatQuad } = faces();

  function rotZVec(v, cosA, sinA) {
    return [v[0] * cosA - v[1] * sinA, v[0] * sinA + v[1] * cosA, v[2]];
  }

  // 둘레를 따라 색 띠가 이어지도록 원의 양끝에서만 꼭짓점을 나눈다.
  const SEG = 12;
  const ANGLE_OFFSET = Math.PI / SEG;
  const profile = [
    { z:  0.500, r: 0.000, py:   1, smooth: false },
    { z:  0.468, r: 0.044, py:  13, smooth: true  },
    { z:  0.375, r: 0.106, py:  27, smooth: true  },
    { z:  0.310, r: 0.126, py:  41, smooth: false },
    { z:  0.285, r: 0.112, py:  45, smooth: false },
    { z:  0.240, r: 0.112, py:  57, smooth: false },
    { z:  0.220, r: 0.136, py:  62, smooth: false },
    { z:  0.060, r: 0.138, py:  84, smooth: true  },
    { z: -0.145, r: 0.126, py: 112, smooth: false },
    { z: -0.255, r: 0.108, py: 122, smooth: true  },
    { z: -0.355, r: 0.096, py: 132, smooth: false },
    { z: -0.380, r: 0.070, py: 136, smooth: false },
    { z: -0.440, r: 0.052, py: 144, smooth: true  },
    { z: -0.500, r: 0.000, py: 151, smooth: false },
  ];
  const segSlope = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const dz = profile[i + 1].z - profile[i].z;
    const dr = profile[i + 1].r - profile[i].r;
    const len = Math.hypot(-dz, dr) || 1;
    segSlope.push([-dz / len, dr / len]);
  }

  function ringSlopeNormal(stationIdx, segIdx) {
    if (stationIdx === 0) return [0, 1];
    if (stationIdx === profile.length - 1) return [0, -1];
    if (!profile[stationIdx].smooth) return segSlope[segIdx];
    const a = segSlope[stationIdx - 1];
    const b = segSlope[stationIdx];
    const nr = a[0] + b[0];
    const nz = a[1] + b[1];
    const len = Math.hypot(nr, nz) || 1;
    return [nr / len, nz / len];
  }
  const cosT = [];
  const sinT = [];
  for (let k = 0; k <= SEG; k++) {
    const theta = ANGLE_OFFSET + (k / SEG) * Math.PI * 2;
    cosT.push(Math.cos(theta));
    sinT.push(Math.sin(theta));
  }
  for (let i = 0; i < profile.length - 1; i++) {
    const st0 = profile[i];
    const st1 = profile[i + 1];
    const sn0 = ringSlopeNormal(i, i);
    const sn1 = ringSlopeNormal(i + 1, i);
    const v0 = 1 - st0.py / TEX_SIZE;
    const v1 = 1 - st1.py / TEX_SIZE;
    for (let k = 0; k < SEG; k++) {
      const u0 = k / SEG;
      const u1 = (k + 1) / SEG;
      const uMid = (u0 + u1) * 0.5;
      const c0 = cosT[k], s0 = sinT[k];
      const c1 = cosT[k + 1], s1 = sinT[k + 1];
      const p00 = [st0.r * c0, st0.r * s0, st0.z];
      const p01 = [st0.r * c1, st0.r * s1, st0.z];
      const p10 = [st1.r * c0, st1.r * s0, st1.z];
      const p11 = [st1.r * c1, st1.r * s1, st1.z];
      const n00 = [sn0[0] * c0, sn0[0] * s0, sn0[1]];
      const n01 = [sn0[0] * c1, sn0[0] * s1, sn0[1]];
      const n10 = [sn1[0] * c0, sn1[0] * s0, sn1[1]];
      const n11 = [sn1[0] * c1, sn1[0] * s1, sn1[1]];
      if (i === 0) {
        pushTri(p00, p10, p11, [0, 0, 1], n10, n11, [uMid, v0], [u0, v1], [u1, v1]);
      } else if (i === profile.length - 2) {
        pushTri(p00, p10, p01, n00, [0, 0, -1], n01, [u0, v0], [uMid, v1], [u1, v0]);
      } else {
        pushTri(p00, p10, p11, n00, n10, n11, [u0, v0], [u0, v1], [u1, v1]);
        pushTri(p00, p11, p01, n00, n11, n01, [u0, v0], [u1, v1], [u1, v0]);
      }
    }
  }

  function addLoftedPod(rings, uvBox) {
    const [xMin, yMin, xMax, yMax] = uvBox;
    const uvTL = uvPt(xMin, yMin);
    const uvTR = uvPt(xMax, yMin);
    const uvBR = uvPt(xMax, yMax);
    const uvBL = uvPt(xMin, yMax);
    const r0 = rings[0];
    pushFlatQuad(r0[0], r0[1], r0[2], r0[3], uvTR, uvTL, uvBL, uvBR);
    const segCount = rings.length - 1;
    for (let i = 0; i < segCount; i++) {
      const pxA = xMin + ((xMax - xMin) * i) / segCount;
      const pxB = xMin + ((xMax - xMin) * (i + 1)) / segCount;
      const uA0 = uvPt(pxA, yMin), uB0 = uvPt(pxB, yMin);
      const uB1 = uvPt(pxB, yMax), uA1 = uvPt(pxA, yMax);
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) & 3;
        pushFlatQuad(
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][kn],
          rings[i][kn],
          uA0, uB0, uB1, uA1
        );
      }
    }
    const rL = rings[rings.length - 1];
    pushFlatQuad(rL[0], rL[3], rL[2], rL[1], uvTL, uvBL, uvBR, uvTR);
  }

  function makeSidePodRings(signX) {
    const makeRect = (z, xIn, xOut, halfY) => {
      const xA = signX > 0 ? xOut : -xIn;
      const xB = signX > 0 ? xIn : -xOut;
      return [
        [xA,  halfY, z],
        [xB,  halfY, z],
        [xB, -halfY, z],
        [xA, -halfY, z],
      ];
    };
    return [
      makeRect( 0.210, 0.106, 0.144, 0.024),
      makeRect( 0.115, 0.106, 0.184, 0.046),
      makeRect(-0.095, 0.104, 0.180, 0.044),
      makeRect(-0.195, 0.100, 0.136, 0.022),
    ];
  }
  addLoftedPod(makeSidePodRings( 1), [12, 168, 116, 242]);
  addLoftedPod(makeSidePodRings(-1), [12, 168, 116, 242]);

  function makeSpineRings(signY, zFront, zRear, yPeak, halfTop) {
    const makeTrap = (z, yBase, yOuter, wBase, wOuter) => {
      if (signY > 0) {
        return [
          [ wOuter, yOuter, z],
          [-wOuter, yOuter, z],
          [-wBase,  yBase,  z],
          [ wBase,  yBase,  z],
        ];
      }
      return [
        [ wBase,  -yBase,  z],
        [-wBase,  -yBase,  z],
        [-wOuter, -yOuter, z],
        [ wOuter, -yOuter, z],
      ];
    };
    return [
      makeTrap(zFront,         0.112, yPeak - 0.028, 0.026, halfTop * 0.65),
      makeTrap(zFront - 0.085, 0.114, yPeak,         0.040, halfTop),
      makeTrap(zRear  + 0.080, 0.110, yPeak - 0.006, 0.036, halfTop * 0.92),
      makeTrap(zRear,          0.102, yPeak - 0.036, 0.022, halfTop * 0.60),
    ];
  }
  addLoftedPod(makeSpineRings( 1, 0.230, -0.220, 0.172, 0.023), [12, 186, 116, 222]);
  addLoftedPod(makeSpineRings(-1, 0.185, -0.205, 0.160, 0.020), [12, 168, 116, 208]);
  const finUV0 = uvPt(138, 160);
  const finUV1 = uvPt(138, 246);
  const finUV2 = uvPt(206, 246);
  const finUV3 = uvPt(206, 160);
  for (let f = 0; f < 4; f++) {
    const ang = Math.PI * 0.25 + f * Math.PI * 0.5;
    const cA = Math.cos(ang);
    const sA = Math.sin(ang);
    const tRoot = 0.014;
    const tTip = 0.0065;
    const T0 = rotZVec([0.092,  tRoot, -0.055], cA, sA);
    const T1 = rotZVec([0.236,  tTip,  -0.215], cA, sA);
    const T2 = rotZVec([0.218,  tTip,  -0.355], cA, sA);
    const T3 = rotZVec([0.082,  tRoot, -0.335], cA, sA);
    const B0 = rotZVec([0.092, -tRoot, -0.055], cA, sA);
    const B1 = rotZVec([0.236, -tTip,  -0.215], cA, sA);
    const B2 = rotZVec([0.218, -tTip,  -0.355], cA, sA);
    const B3 = rotZVec([0.082, -tRoot, -0.335], cA, sA);
    pushFlatQuad(T0, T1, T2, T3, finUV0, finUV1, finUV2, finUV3);
    pushFlatQuad(B0, B3, B2, B1, finUV0, finUV3, finUV2, finUV1);
    pushFlatQuad(T0, B0, B1, T1, finUV0, finUV0, finUV1, finUV1);
    pushFlatQuad(T1, B1, B2, T2, finUV1, finUV1, finUV2, finUV2);
    pushFlatQuad(T2, B2, B3, T3, finUV2, finUV2, finUV3, finUV3);
  }

  function addEmitterBox(cx, cy, cz, hx, hy, hz, rotZ, uvRect, skipFace) {
    const cA = Math.cos(rotZ);
    const sA = Math.sin(rotZ);
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const pt = (x, y, z) => rotZVec([x, y, z], cA, sA);
    const [uMin, vMin, uMax, vMax] = uvRect;
    const aUV = uvPt(uMin, vMin);
    const bUV = uvPt(uMin, vMax);
    const cUV = uvPt(uMax, vMax);
    const dUV = uvPt(uMax, vMin);
    if (skipFace !== '+x') {
      pushFlatQuad(pt(x1, y1, z1), pt(x1, y0, z1), pt(x1, y0, z0), pt(x1, y1, z0), aUV, bUV, cUV, dUV);
    }
    if (skipFace !== '-x') {
      pushFlatQuad(pt(x0, y1, z0), pt(x0, y0, z0), pt(x0, y0, z1), pt(x0, y1, z1), aUV, bUV, cUV, dUV);
    }
    if (skipFace !== '+y') {
      pushFlatQuad(pt(x0, y1, z0), pt(x0, y1, z1), pt(x1, y1, z1), pt(x1, y1, z0), aUV, bUV, cUV, dUV);
    }
    if (skipFace !== '-y') {
      pushFlatQuad(pt(x0, y0, z1), pt(x0, y0, z0), pt(x1, y0, z0), pt(x1, y0, z1), aUV, bUV, cUV, dUV);
    }
    if (skipFace !== '+z') {
      pushFlatQuad(pt(x0, y1, z1), pt(x0, y0, z1), pt(x1, y0, z1), pt(x1, y1, z1), aUV, bUV, cUV, dUV);
    }
    if (skipFace !== '-z') {
      pushFlatQuad(pt(x1, y1, z0), pt(x1, y0, z0), pt(x0, y0, z0), pt(x0, y1, z0), aUV, bUV, cUV, dUV);
    }
  }
  const orangeGlowUV = [222, 162, 250, 200];
  const visorGlowUV = [222, 214, 250, 250];
  addEmitterBox( 0.184, 0, 0.010, 0.010, 0.015, 0.068, 0, orangeGlowUV, '-x');
  addEmitterBox(-0.184, 0, 0.010, 0.010, 0.015, 0.068, 0, orangeGlowUV, '+x');
  for (let k = 0; k < 4; k++) {
    addEmitterBox(0.104, 0, -0.305, 0.014, 0.018, 0.032, k * Math.PI * 0.5, orangeGlowUV, '-x');
  }
  addEmitterBox(0, 0.171, 0.115, 0.018, 0.009, 0.034, 0, visorGlowUV, '-y');

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(uvs), 2));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
