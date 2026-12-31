import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { haetaePair } from './samseong-plazas.js';
import { frameOf } from '../mapped/frame.js';
import { Parts } from './parts.js';
import { crowd } from './scenery.js';

export const bongeunsaKind = '봉은사';
export const jinyeomun = 'w382059900';
export const mireuk = '미륵대불';

// Exterior rings from seoul-261211.osm.pbf, in longitude and latitude.
const outlines = {
  'w338284128': [[127.057507, 37.514961], [127.0573824, 37.515148], [127.0577073, 37.5152842], [127.0578319, 37.5150972], [127.057507, 37.514961]],
  'w338284135': [[127.0573724, 37.5156975], [127.0571308, 37.5155921], [127.0572505, 37.5154196], [127.057492, 37.515525], [127.0573724, 37.5156975]],
  'w338324435': [[127.0577452, 37.5155984], [127.0575311, 37.5155049], [127.0576167, 37.5153814], [127.0578309, 37.5154749], [127.0577452, 37.5155984]],
  'w338324436': [[127.0572443, 37.5153847], [127.0571287, 37.5153342], [127.0572078, 37.5152202], [127.0573235, 37.5152707], [127.0572443, 37.5153847]],
  'w338324437': [[127.0567385, 37.5151111], [127.0566478, 37.5151845], [127.0567724, 37.5152812], [127.056863, 37.5152078], [127.0567385, 37.5151111]],
  'w338324438': [[127.0569982, 37.515348], [127.0569633, 37.5154033], [127.0570468, 37.5154364], [127.0570816, 37.5153811], [127.0569982, 37.515348]],
  'w338324439': [[127.0572243, 37.5149107], [127.0571519, 37.5150215], [127.0573764, 37.5151139], [127.0574488, 37.5150031], [127.0572243, 37.5149107]],
  'w338324442': [[127.0562541, 37.5150315], [127.0561415, 37.5151334], [127.0562871, 37.5152346], [127.0563997, 37.5151327], [127.0562541, 37.5150315]],
  [jinyeomun]: [[127.057856, 37.514392], [127.0578994, 37.514254], [127.0579847, 37.5142709], [127.058086, 37.5142909], [127.0580427, 37.5144289], [127.0579371, 37.514408], [127.057856, 37.514392]],
  'w458214049': [[127.0569823, 37.5158013], [127.0569991, 37.5157651], [127.0570735, 37.5157864], [127.0570567, 37.5158225], [127.0569823, 37.5158013]],
  'w458214050': [[127.056692, 37.5155717], [127.0567235, 37.5155169], [127.0568248, 37.515552], [127.0567919, 37.5156063], [127.056692, 37.5155717]],
  'w1343275372': [[127.0575379, 37.5158634], [127.0576076, 37.5156995], [127.057849, 37.5157932], [127.0577739, 37.515957], [127.0575379, 37.5158634]],
};

// The passage points from the temple courtyard to Bongeunsa-ro (OSM w382059901).
const passage = [[127.0579371, 37.514408], [127.0579847, 37.5142709]];
const shade = '#b3a693';
const timber = '#753b2c', green = '#245445';
const matte = { rough: .89 };
const eaves = 5.36;

export function bongeunsaPlan(plan, project, ground) {
  if (plan.thing === mireuk) {
    // OSM n3453489899: direction=130, measured clockwise from north.
    const bearing = 130 * Math.PI / 180;
    const axis = [Math.sin(bearing), -Math.cos(bearing)];
    const levels = Array.from({length: bays+1}, (_,i) => {
      const [u,v] = wallPoint(i), [a,b] = axis, [x,z] = plan.point;
      return ground(x+b*u+a*v,z-a*u+b*v)-ground(x,z);
    });
    return { ...plan, axis, levels };
  }

  const outline = outlines[plan.thing];
  if (!outline) return undefined;
  const ring = outline.map(spot => project(...spot));
  const { x, z, u, long, wide } = frameOf(ring);
  let axis = [-u[1], u[0]];
  const [back, front] = plan.thing === jinyeomun ? passage.map(spot => project(...spot)) : [[x, z - 1], [x, z]];
  if (axis[0] * (front[0] - back[0]) + axis[1] * (front[1] - back[1]) < 0) axis = axis.map(value => -value);
  const floor = ground(x, z), bottom = Math.min(floor, ...ring.map(spot => ground(...spot))) - floor - .35;
  return { ...plan, ring, point: [x, z], long, wide, axis, floor, bottom };
}

/** Find generic shells to hide where an OSM-based temple model is drawn. */
export function bongeunsaShells(plan, buildings) {
  if (!plan.ring) return [];
  const sourceId = 'osm/way/' + plan.thing.slice(1);
  const [x, z] = plan.point, [dx, dz] = plan.axis;
  return buildings.filter(item => {
    if (item.sourceId === sourceId) return true;
    const [ox, oz] = item.point;
    const east = ox - x, south = oz - z;
    return Math.abs(east * dz - south * dx) < plan.long && Math.abs(east * dx + south * dz) < plan.wide;
  });
}

export function jinyeomunPlaque(wide) {
  return { at: [0, 4.84, wide - 1.10], size: [2.85, .78] };
}

const granite = '#e6e4df', shadow = '#aeaead', jade = '#378674', cinnabar = '#953e32';

function verticalAO(parts, start, base, height, dark = .57) {
  for (let i = start; i < parts.color.length; i += 3) {
    const t = THREE.MathUtils.clamp((parts.position[i + 1] - base) / height, 0, 1);
    const factor = dark + (1 - dark) * t ** .55;
    for (let j = i; j < i + 3; j++) parts.color[j] *= factor;
  }
}

function lathe(parts, x, z, profile, hue, sides, angle = 0) {
  const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides, angle);
  if (angle) {
    const facets = geo.toNonIndexed();
    facets.computeVertexNormals();
    parts.add(facets, [x, 0, z], hue, matte);
  } else parts.add(geo, [x, 0, z], hue, matte);
}

function drawGate(parts, { long, wide, bottom }, roof, plain) {
  // 사진 10 표현값(m). 처마 끝에서 기둥까지 물리고 양쪽 방 사이로 계단을 낸다.
  const outer = long - 2.5, inner = 2.54, depth = wide - 2.5;
  const beam = (size, at, hue, soft = .025) => parts.box(size, at, hue, { soft, ...matte });
  const posts = [-outer, -inner, inner, outer];
  // 서울 타일의 통로 경사에 맞춰 바닥과 장대석 두 단을 함께 기울인다.
  const slope = .058;
  const paving = (size, at, hue) => {
    const start = parts.position.length;
    beam(size, at, hue, .022);
    const normal = new THREE.Vector3();
    for (let i = start; i < parts.position.length; i += 3) {
      parts.position[i+1] -= slope * parts.position[i+2];
      normal.fromArray(parts.normal, i);
      normal.z += slope * normal.y;
      normal.normalize().toArray(parts.normal, i);
    }
  };
  for (const sign of [-1, 1]) {
    const x = sign * (outer + inner) / 2, span = outer - inner;
    const count = plain ? 1 : 7;
    for (const [extra, low, high, hue] of [[1.18,bottom,.18,'#bfbcb5'],[.98,.18,.32,granite]]) {
      const length = (depth * 2 + extra) / count;
      for (let i = 0; i < count; i++) {
        paving([span + extra, high - low, length], [x, (low + high)/2, (i - (count-1)/2)*length], hue);
      }
    }
    // 통로 쪽은 뒤로 물린 어두운 목재 벽이다. 색판과 문살은 양쪽 방의 앞뒤에만 둔다.
    beam([span-.42,5,depth*2-.44],[x,2.5,0],'#49342b');
    for (const edge of [inner, outer]) {
      beam([.49,.58,depth*2+.6],[sign*edge,5.19,0],green);
    }
    for (const face of [-1, 1]) {
      const z = face * depth;
      beam([span,3.4,.18],[x,3.29,z-face*.12],'#469e98');
      beam([span,1.65,.19],[x,.825,z-face*.12],timber);
      if (!plain) {
        for (const y of [.68,1.64,4.78]) beam([span,.14,.23],[x,y,z],cinnabar);
        for (let i = -2; i <= 2; i++) {
          beam([.11,4.23,.2],[x+i*span/5,2.73,z],cinnabar);
          beam([span/5-.16,.65,.06],[x+i*span/5,1.17,z],'#754d38');
        }
      }
    }
    for (const px of posts) {
      const z = sign * depth, n = plain ? 6 : 24;
      const base = .32 - slope*z;
      beam([.95,.29,.95],[px,base+.11,z],granite,.085);
      lathe(parts,px,z,[[.44,base+.24],[.39,base+.35],[.35,1.52],[.37,1.61],[.32,1.65]],granite,n);
      // 사진 10: 바깥 기둥은 밝은 회색 돌기둥이다(나무색 붉은 칠은 양쪽 방 문틀에만 보인다).
      lathe(parts,px,z,[[.325,1.63],[.353,2.84],[.33,4.21],[.29,5.5]],'#cfccc4',n);
      lathe(parts,px,z,[[.34,4.67],[.35,4.76],[.337,5.18],[.45,5.5]],jade,n);
      if (!plain) for (const y of [4.73,4.95,5.15]) {
        lathe(parts,px,z,[[.34,y-.04],[.375,y],[.34,y+.04]],'#d6b071',20);
      }
    }
  }
  const rows = plain ? 1 : 9;
  for (let i = 0; i < rows; i++) {
    paving([4.16,.42,wide/rows],[0,-.11,(i+.5)*wide/rows],'#d8d4ca');
  }
  for (let i = 0; i < 7; i++) {
    const h = .10 + .145 * (i + 1);
    beam([4.08,h-bottom,.48],[0,(h+bottom)/2,-(i+.5)*.48],granite,.024);
  }
  beam([4.08,1.115-bottom,wide-3.36],[0,(1.115+bottom)/2,-(wide+3.36)/2],granite,.034);
  const edges = [];
  // 팔작지붕의 용마루 길이를 늘린 뒤 실제 외곽에 맞춰 깊이를 복원한다.
  const roofDepth = wide * .77;
  for (const side of [false, true]) for (const sign of [-1, 1]) {
    const reach = side ? depth : outer, edge = side ? outer : depth;
    const block = (x, y, out, w, h, d, hue) => beam(side ? [d,h,w] : [w,h,d],
      side ? [sign * (edge + out),y,x] : [x,y,sign * (edge + out)], hue);
    block(0,5.02,0,2*reach+.81,.32,.57,green);
    block(0,5.32,0,2*reach+.94,.28,.68,jade);
    block(0,5.83,-.18,2*reach+.9,.78,.65,green);
    const divisions = side ? [-depth,-depth/3,depth/3,depth] : posts;
    for (let bay = 0; bay < 3; bay++) {
      const count = !side && bay === 1 ? 5 : 4;
      for (let i = 0; i < count; i++) {
        const x = THREE.MathUtils.lerp(divisions[bay], divisions[bay+1], (i+.5)/count);
        if (plain) {
          block(x,5.58,.46,.39,.38,.85,jade);
          continue;
        }
        // 다포의 받침과 살미를 처마 쪽으로 내밀고 단청 끝을 드러낸다.
        block(x,5.27,.36,.42,.24,.13,green);
        block(x,5.27,.44,.21,.16,.05,cinnabar);
        block(x,5.27,.48,.09,.09,.05,'#e8bf79');
        for (let j = 0; j < 3; j++) {
          const y = 5.43+j*.15, out = .72+j*.06;
          block(x,y,out/2,.24,.16,out,j === 1 ? jade : '#275f50');
          block(x,y,out-.18,.46+j*.11,.11,.16,j === 1 ? green : jade);
          block(x,y,out,.14,.10,.04,j === 1 ? cinnabar : '#d6ad69');
        }
      }
    }
    // 한옥 지붕의 추녀 곡선에 맞춰 기와와 서까래 사이를 닫는다.
    const length = side ? roofDepth : long;
    const steps = plain ? 6 : 24;
    const fascia = (offset, y) => Array.from({length: steps + 1}, (_, i) => {
      const s = 2*i/steps - 1, h = eaves + y + .62 * Math.abs(s) ** 3;
      return side ? [sign*(long-offset),h,-sign*s*length] : [sign*s*length,h,sign*(roofDepth-offset)];
    });
    const first = parts.position.length;
    parts.skin([fascia(0,-.18),fascia(0,0)], '#393e43', matte);
    parts.skin([fascia(.18,-.38),fascia(.18,-.17)], green, matte);
    parts.skin([fascia(.18,-.38),fascia(.82,-.19)], jade, matte);
    edges.push([first,parts.position.length]);
  }
  const { at: [,y,z] } = jinyeomunPlaque(wide);
  beam([3.04,.94,1.16],[0,y,z-.634],'#573d29');
  beam([2.89,.81,.06],[0,y,z-.042],'#181c1a');
  verticalAO(parts, 0, 0, 3.5);
  const start = parts.position.length;
  roof(parts, long, roofDepth, eaves, plain, { rise: 4.5, gable: true });
  // 용마루와 추녀 장식까지 OSM 외곽에 맞춘다. 처마 마감도 같은 비율로 줄인다.
  const scale = [long, 1, wide], v = new THREE.Vector3();
  for (const axis of [0,2]) {
    let extent = 0;
    for (let i = start + axis; i < parts.position.length; i += 3) extent = Math.max(extent, Math.abs(parts.position[i]));
    scale[axis] /= extent;
  }
  for (const [first,last] of [...edges,[start,parts.position.length]]) {
    for (let i = first; i < last; i += 3) {
      v.fromArray(parts.normal,i);
      v.x /= scale[0];
      v.z /= scale[2];
      v.normalize().toArray(parts.normal,i);
      parts.position[i] *= scale[0];
      parts.position[i+2] *= scale[2];
    }
  }
}

const hipAndGable = new Set(['w338284128', 'w338284135', 'w338324435', 'w338324437']);

function drawHall(parts, { thing, long, wide, bottom }, roof, frame) {
  const pavilion = thing === 'w338284128', bell = thing === 'w338324439';
  const floor = pavilion ? 3 : .55, tall = pavilion ? 3.9 : Math.max(2.5, Math.min(4.3, wide * .42));
  const [halfFront, halfSide] = [long * .87, wide * .83];
  const bays = pavilion ? [7, 4] : thing === 'w338284135' ? [5, 4] : [3, 2];
  const base = (width, x) => parts.box([width, floor - bottom, 2 * halfSide], [x, (floor + bottom) / 2, 0], shade, matte);
  if (pavilion) {
    // Leave the mapped passage through the ground storey open.
    const gap = 2.25, wing = halfFront - gap;
    for (const side of [-1, 1]) base(wing, side * (gap + wing / 2));
    parts.box([2 * halfFront, .33, 2 * halfSide], [0, floor, 0], timber, matte);
  } else base(2 * halfFront, 0);

  frame(parts, halfFront, halfSide, floor, tall, bays);
  if (!bell) {
    parts.box([2 * halfFront - .38, tall - .32, 2 * halfSide - .38], [0, floor + (tall - .32) / 2, 0], pavilion ? timber : '#8a775f', matte);
    const bay = 2 * halfFront / bays[0];
    for (const side of [-1, 1]) for (let at = 0; at < bays[0]; at++) {
      const x = -halfFront + (at + .5) * bay;
      parts.box([bay * .76, tall * .62, .10], [x, floor + tall * .35, side * (halfSide - .13)], '#554433', matte);
      for (const slat of [-.24, 0, .24]) {
        parts.box([.065, tall * .62, .12], [x + slat * bay, floor + tall * .35, side * (halfSide - .09)], timber, matte);
      }
    }
  }
  roof(parts, long, wide, floor + tall + .36, true, { rise: Math.min(4.4, wide * .60), gable: hipAndGable.has(thing) });
}

// 사진 12 표현값. 반원 각 구간에서 실제 지면을 읽어 감실 하단을 정한다.
const bays = 20, radius = 14;
function wallPoint(i) {
  const a = (i / bays - .5) * Math.PI;
  return [radius * Math.sin(a), -radius * Math.cos(a)];
}

function courtyard(parts, plain, levels) {
  const top = Math.max(...levels) + 3.64;
  for (let i = 0; i < bays; i++) {
    const [x,z] = wallPoint(i), [u,v] = wallPoint(i+1);
    const angle = Math.atan2(z-v,u-x), width = Math.hypot(u-x,v-z);
    const point = (t,y,d) => [(x+u)/2+t*Math.cos(angle)+d*Math.sin(angle),y,(z+v)/2-t*Math.sin(angle)+d*Math.cos(angle)];
    const slab = (y,h,d,hue,w = width+.05,t = 0,offset = 0) =>
      parts.box([w,h,d],point(t,y,offset),hue,{ turn:[0,angle,0],soft:.038,...matte });
    const low = Math.min(levels[i],levels[i+1]) - .32;
    slab((low+top)/2,top-low,.39,'#929597');
    slab(top,.21,.68,granite);
    slab((low+top)/2,top-low,.59,granite,.22,-width/2);
    if (i === bays-1) slab((low+top)/2,top-low,.59,granite,.22,width/2);
    if (plain) continue;
    for (let row = 0; row < 9; row++) {
      const y = top - .77 - row*.68;
      if (y < Math.max(levels[i],levels[i+1])) break;
      slab(y,.098,.59,granite,width);
      // 5구씩 한 단. 머리와 어깨, 결가부좌 윤곽을 얕은 부조로 잇는다.
      for (let k = -2; k <= 2; k++) {
        const silhouette = [[.15,0],[.15,.09],[.077,.16],[.094,.28],[.05,.32],[.068,.41],[.018,.51]];
        parts.skin(silhouette.map(([w,h]) => [-1,0,1].map(s =>
          point(k*.37+s*w,y+.04+h,s ? .19 : .32))),granite,matte);
      }
    }
  }
  for (const sign of [-1,1]) {
    const x = sign*8.7, z = 5.4, n = plain ? 6 : 12;
    const carve = (profile,hue = granite) => lathe(parts,x,z,profile,hue,n);
    carve([[1.15,-1.29],[1.15,.27],[.93,.39],[.93,.59],[.61,.76],[.42,1.04],
      [.36,1.67],[.56,1.85],[.86,1.99],[.82,2.19],[.62,2.32]]);
    carve([[.61,2.3],[.55,2.75],[.65,3.24]],'#717375');
    for (let i = 0; i < 6; i++) {
      const a = i*Math.PI/3;
      lathe(parts,x+.59*Math.sin(a),z+.59*Math.cos(a),[[.13,2.25],[.1,2.76],[.13,3.25]],granite,6);
    }
    if (!plain) for (let i = 0; i < 8; i++) {
      const a = i*Math.PI/4, dx = Math.sin(a), dz = Math.cos(a);
      limb(parts,[[x+.42*dx,3.82,z+.42*dz],[x+.84*dx,3.47,z+.84*dz],
        [x+1.13*dx,3.49,z+1.13*dz],[x+1.14*dx,3.6,z+1.14*dz]],[.055,.08,.065,0]);
    }
    carve([[.64,3.19],[1.08,3.3],[1.12,3.41],[.8,3.48],[.41,3.9],[.27,4.08],
      [.39,4.17],[.18,4.29],[.25,4.5],[0,4.94]]);
  }
}

function pedestal(parts, plain) {
  // 사진 11 표현값. 팔각 기단의 앞면 중앙에 부조가 보이도록 반 칸 돌린다.
  const octagon = profile => lathe(parts,0,0,profile,granite,8,Math.PI/8);
  // 경사면을 따라 낮아지는 광장 앞쪽까지 석축을 내린다.
  octagon([[4.68,-1.07],[4.76,0],[4.76,.21],[4.53,.25],[4.53,.46],[4.29,.5],[4.29,.71],[4.05,.76],[4.05,.99],[0,.99]]);
  octagon([[1.74,.98],[1.74,1.21],[1.57,1.35],[1.57,4.64],[1.82,4.95]]);
  for (let i = 0; i < 8; i++) {
    const a = (i+.5)*Math.PI/4;
    lathe(parts,3.52*Math.sin(a),3.52*Math.cos(a),plain ?
      [[.53,.98],[.35,1.35],[.389,2.6],[.32,4.44],[.67,4.96]] :
      [[.59,.98],[.59,1.12],[.48,1.35],[.39,1.39],[.43,1.49],[.35,1.57],[.391,2.56],
       [.32,4.17],[.42,4.24],[.36,4.35],[.62,4.54],[.81,4.97]],granite,plain ? 8 : 24);
  }
  octagon([[0,4.87],[4.16,4.87],[4.44,5.18],[4.32,5.48],[4.19,5.62],[4.5,5.92],
    [4.51,6.45],[4.43,6.53],[0,6.53]]);
  if (!plain) {
    parts.box([1.98,3.36,.17],[0,2.98,1.49],shadow,{soft:.05,...matte});
    for (const s of [-1,1]) {
      parts.box([.16,3.48,.29],[s*1.03,2.99,1.56],granite,{soft:.045,...matte});
      stroke(parts,[[0,4.44,1.57],[s*.79,4.26,1.57],[s*.6,3.63,1.57],[s*.8,2.72,1.57],[0,1.69,1.57]],.067);
      limb(parts,[[s*.15,2.77,1.65],[s*.49,2.43,1.73],[s*.23,1.75,1.63]],[.21,.24,.14]);
      limb(parts,[[s*.26,3.46,1.67],[s*.53,3.15,1.71],[-s*.15,3.06+s*.09,1.99]],[.17,.15,.11]);
    }
    parts.ball([.79,1.18,.58],[0,3.03,1.63],granite,matte);
    parts.ball([.53,.69,.5],[0,3.88,1.69],granite,matte);
  }
  const n = plain ? 24 : 64;
  lathe(parts,0,0,[[3.22,6.51],[3.08,6.84],[2.74,7.44],[2.24,7.68],
    [2.53,7.87],[2.79,8.46],[2.58,9.05],[0,9.05]],'#d0cfcc',n);
  for (const up of [-1,1]) for (let i = 0; i < 16; i++) {
    const a = (i + (up+1)*.25)*Math.PI/8;
    const rows = plain ? [[0,.19,2.24],[.51,.22,2.95],[1,0,3.16]] :
      [[0,.13,2.27],[.14,.195,2.63],[.47,.214,2.94],[.79,.18,3.03],[.94,.1,3.13],[1,0,3.17]];
    // 잎 끝에서 대좌 안쪽으로 접어 윗면과 뒷면을 닫는다.
    rows.push([.95,.105,2.51],[.81,.18,2.36]);
    parts.skin(rows.map(([t,w,r]) => Array.from({length: plain ? 4 : 11},(_,j) => {
      const s = j/(plain ? 3 : 10)*2-1, b = a+w*s;
      const reach = r - .31*s*s - (up>0 ? .16*t : 0);
      return [reach*Math.sin(b),7.68+up*t*(up>0 ? 1.62 : 1.15),reach*Math.cos(b)];
    })).map(row => up>0 ? row : row.reverse()),granite,matte);
  }
}

function stroke(parts, path, radius, hue = granite) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  parts.add(new THREE.TubeGeometry(curve, 16, radius, 6), undefined, hue, matte);
}

// 굽은 팔과 손가락의 중심선을 따라 단면 반지름을 바꾼다.
function limb(parts, path, radii, n = 10) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
  const steps = n === 6 ? 5 : 14, frames = curve.computeFrenetFrames(steps,false);
  parts.skin(frames.normals.map((normal,i) => {
    const u = i/steps, center = curve.getPointAt(u);
    const f = u*(radii.length-1), k = Math.min(Math.floor(f),radii.length-2);
    const r = THREE.MathUtils.lerp(radii[k],radii[k+1],f-k);
    return Array.from({length:n+1},(_,j) => {
      const a = j*2*Math.PI/n;
      return center.clone().addScaledVector(normal,r*Math.cos(a))
        .addScaledVector(frames.binormals[i],r*Math.sin(a)).toArray();
    });
  }),granite,matte);
}

function figure(parts, plain) {
  // 사진 11 표현값. 발 9.05, 어깨 18.3, 정수리 21.45m. +Z 정면에서 오른손은 왼쪽에 보인다.
  const start = parts.color.length;
  const n = plain ? 14 : 64;
  const profile = (rings, hue = granite) => parts.skin(rings.map(([y,w,d,z = 0,pleat = 0]) =>
    Array.from({length:n+1},(_,i) => {
      const a = (i/n-.5)*2*Math.PI, r = 1+pleat*Math.cos(10*a);
      return [w*r*Math.sin(a),y,z+d*r*Math.cos(a)];
    })),hue,matte);
  profile([[9.04,1.69,1.06,0,.039],[9.65,1.59,1,0,.046],[11,1.52,.97,0,.036],
    [13.2,1.46,.91,0,.035],[15.16,1.42,.98],[16.6,1.58,1.02],[17.58,1.74,.91],
    [18.06,1.64,.83],[18.32,1.18,.7],[18.43,.63,.55]]);
  for (const s of [-1,1]) {
    parts.ball([1.01,.53,1.34],[s*.65,9.22,.69],granite,matte);
    limb(parts,[[s*1.03,17.77,0],[s*1.45,17.41,.04],[s*1.62,15.97,.42],
      s<0 ? [-1.4,16.21,1.42] : [1.07,15.67,1.42]],[.59,.64,.57,.32],plain ? 6 : 18);
    // 소매 끝 아래로 늘어지는 법의
    limb(parts,[[s*1.67,16.1,.31],[s*1.63,14.73,.38],[s*1.53,12.98,.22],
      [s*1.68,9.86,0],[s*1.56,9.68,0]],[.43,.36,.22,.16,0],plain ? 6 : 16);
    if (!plain) {
      for (let i = 0; i < 5; i++) parts.ball([.2-i*.013,.19,.31],[s*(.31+i*.17),9.18,1.29-i*.035],granite,matte);
      for (let i = 0; i < 3; i++) stroke(parts,[[s*(1.21+i*.17),15.99,1.14],
        [s*(1.31+i*.19),14.82,.73],[s*(1.2+i*.18),12.84,.54],[s*(1.34+i*.15),10.03,.43]],.078);
    }
  }
  if (!plain) {
    // 주름의 단면을 몸에 묻고, 아래쪽은 그늘지게 한다.
    for (const [y,sag,w] of [[10.58,1.68,1.27],[11.53,1.96,1.32],[12.57,1.81,1.29],
      [13.33,1.77,1.27],[14.48,1.35,1.22],[14.98,1.01,1.2],[16.29,1.52,1.19],
      [16.91,1.14,1.12],[17.38,.76,1],[17.71,.57,.93],[18.04,.29,.84]]) {
      const first = parts.color.length;
      parts.skin([[-.08,-.07],[0,.085],[.13,.063],[.36,-.12]].map(([h,d]) =>
        Array.from({length:31},(_,j) => {
          const s = j/15-1, level = y+sag*s*s, x = w*s;
          const depth = level>16.6 ? 1.02-.153*(level-16.6) : .96;
          return [x,level+h,depth*Math.sqrt(1-(x/1.5)**2)+d];
        })),granite,matte);
      for (let i = first; i < first+31*3; i++) parts.color[i] *= .65;
    }
  }
  verticalAO(parts,start,9.05,5,.73);
  parts.ball([.87,plain ? 1.54 : .99,.5],[-1.4,plain ? 16.95 : 16.61,1.53],granite,matte);
  parts.ball([1.38,.57,.78],[.56,15.7,1.52],granite,matte);
  parts.ball([.62,.64,.6],[.33,16.02,1.57],granite,matte);
  if (!plain) {
    for (let i = 0; i < 4; i++) {
      const x = -1.72+i*.19, tip = [17.55,17.76,17.82,17.72][i];
      limb(parts,[[x,16.82,1.55],[x,17.22,1.55],[x+.02,tip-.09,1.53],[x+.02,tip,1.51]],[.115,.102,.093,.084,0]);
      const z = 1.28+i*.16;
      limb(parts,[[.53,15.59,z],[.14,15.64,z],[-.18,15.75,z],[-.32,15.96,z]],[.13,.119,.09,0]);
    }
    limb(parts,[[-1.27,16.45,1.61],[-1.04,16.69,1.73],[-1.08,17.19,1.63]],[.21,.165,.112,0]);
    limb(parts,[[.96,15.78,1.6],[.7,15.96,1.9],[.18,15.99,1.91]],[.18,.143,.12,0]);
  }
  lathe(parts,0,0,[[.78,18.18],[.71,18.53],[.69,18.95],[.81,19.29]],granite,n);
  profile([[18.56,.27,.31,.36],[18.64,.53,.56,.25],[18.84,.72,.73,.15],
    [19.18,.82,.81,.12],[19.63,.85,.82,.1],[20.19,.84,.79,.08],[20.49,.76,.73,.06],[20.84,.42,.45]]);
  for (const s of [-1,1]) {
    parts.ball([.35,1.32,.48],[s*.816,19.24,.12],granite,matte);
    if (plain) continue;
    stroke(parts,[[s*.07,19.92,.918],[s*.33,20,.86],[s*.57,19.98,.71],[s*.7,19.88,.55]],.036,'#b6b4b0');
    stroke(parts,[[s*.13,19.65,.906],[s*.35,19.69,.848],[s*.61,19.63,.67]],.054);
    stroke(parts,[[s*.13,19.62,.916],[s*.35,19.61,.865],[s*.61,19.61,.67]],.023,'#888887');
    stroke(parts,[[0,19.03,.915],[s*.12,19.03,.917],[s*.28,19.07,.863]],.023,'#999995');
    parts.ball([.24,.086,.12],[s*.092,19.09,.9],granite,matte);
    parts.ball([.152,.14,.21],[s*.117,19.31,.957],granite,matte);
  }
  if (!plain) {
    parts.ball([.43,.112,.138],[0,18.976,.889],granite,matte);
    parts.ball([.146,.146,.14],[0,20.04,.895],granite,matte);
    profile([[19.25,.1,.11,.924],[19.34,.161,.182,.981],[19.48,.112,.128,.936],[19.9,.067,.06,.89]]);
  }
  lathe(parts,0,0,[[.84,20.24],[.85,20.48],[.72,20.8],[.51,21.04],[.39,21.43]],'#cecdc9',n);
  if (!plain) {
    const curl = new THREE.SphereGeometry(.091,7,5);
    for (let i = 0; i < 7; i++) {
      const r = [.84,.85,.81,.75,.65,.52,.4][i], count = Math.round(37*r);
      for (let j = 0; j < count; j++) {
        const a = 2*Math.PI*(j+i*.5)/count;
        parts.add(curl,[r*Math.sin(a),20.32+i*.139,r*Math.cos(a)],'#dedcd7',matte);
      }
    }
  }
}

function drawBuddha(parts, plain, levels) {
  // 서울시 자료값 23m. 광장부터 보개 상륜 끝까지. 나머지 치수는 사진 11·12 표현값.
  courtyard(parts,plain,levels);
  pedestal(parts,plain);
  verticalAO(parts,0,0,5);
  figure(parts,plain);
  parts.box([4.45,.36,4.45],[0,21.45,0],'#cdcbc6',{soft:.09,...matte});
  parts.box([4.69,.23,4.69],[0,21.702,0],granite,{soft:.055,...matte});
  lathe(parts,0,0,[[.38,21.8],[.28,22.14],[.34,22.23],[.23,22.31],[.29,22.55],[.21,22.8],[0,23]],granite,plain ? 8 : 20);
  if (!plain) {
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      parts.box([.19,.47,.19],[sx*2.21,21.97,sz*2.21],'#57776f',{soft:.05,turn:[sz*.21,0,-sx*.21],...matte});
      lathe(parts,sx*2.12,sz*2.12,[[.13,20.79],[.08,20.86],[.079,21.01],[.02,21.07],[.02,21.35]],'#555956',10);
    }
  }
}

export function assembleBongeunsa(group, plan, material, roof, frame) {
  const [x, z] = plan.point;
  const matrix = [new THREE.Matrix4().makeRotationY(Math.atan2(...plan.axis)).setPosition(x, plan.floor, z)];
  const { gate } = drawRules(), model = plain => {
    const parts = new Parts();
    if (plan.thing === mireuk) drawBuddha(parts, plain, plan.levels);
    else if (plan.thing === jinyeomun) {
      drawGate(parts, plan, roof, plain);
      // 해태 한 쌍: 진여문 앞 봉은사로 쪽(사진 08 앞쪽). 간격 12m·문에서 14m는 사진에서 잡은 표현값.
      haetaePair(parts, [0, 0, plan.wide + 14], 12, plain);
    }
    else drawHall(parts, plan, roof, frame);
    return parts.build({ compact: true });
  };
  if (plan.thing === mireuk || plan.thing === jinyeomun) {
    crowd(group, () => model(false), material, matrix, { range: [0, gate.impostor.m] });
    crowd(group, () => model(true), material, matrix, { range: [gate.impostor.m, gate.end.m] });
  } else crowd(group, () => model(true), material, matrix, { range: [0, gate.end.m] });
}
