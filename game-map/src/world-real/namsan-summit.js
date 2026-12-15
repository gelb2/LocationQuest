// 정본: [남산 정상 부위 · 정상 시설](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#정상-시설)
import * as THREE from 'three';
import { bakeVerticalAO, chiseled, lofted, seeded, turnedProfile } from './mesh-utils.js';

const stone = '#bdb6a8', red = '#a83a2c', paint = ['#2f8a72', '#2b5f8e', '#b0372a'];
const [green, blue, vermilion] = paint, gold = '#d9b24a', ivory = '#f4f4f2';
const tile = '#4a4e51', channel = '#3a3d40', white = '#d6d2c6', iron = '#8c9094';
const silver = '#c9ccce', glass = '#4d5c63', dark = '#1c1c1c';
const rock = { rough: .9 }, metal = { metal: .6, rough: .3 }, lacquer = { rough: .6 };
const series = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const tau = Math.PI * 2;
// Write the repeated lock, flagstone and masonry faces straight into Parts.
// This avoids allocating a BufferGeometry and six vertices per small face.
const tint = new THREE.Color(), normal = new THREE.Vector3(), tangent = new THREE.Vector3();
function quad(p, a, b, c, d, color, { rough = .62, metal = 0, glow = 0 } = {}) {
  const start = p.position.length / 3;
  normal.set(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
  tangent.set(d[0]-a[0], d[1]-a[1], d[2]-a[2]);
  normal.cross(tangent).normalize();
  tint.set(color);
  for (const point of [a, b, c, d]) {
    p.position.push(...point);
    p.normal.push(normal.x, normal.y, normal.z);
    p.color.push(tint.r, tint.g, tint.b);
    p.finish.push(rough, metal, glow);
  }
  p.index.push(start, start+1, start+2, start, start+2, start+3);
}
function box(p, size, at, color, finish, yaw = 0) {
  // Narrow rails and slats have square edges. Reserve the bevels for larger stone and metal parts.
  if (Math.min(...size) <= .12) return p.add(new THREE.BoxGeometry(...size).rotateY(yaw), at, color, finish);
  return p.box(size, at, color, { soft: .08, turn: [0, yaw, 0], ...finish });
}
const pin = (p, a, b, r, color, finish) => p.add(lofted(new THREE.LineCurve3(new THREE.Vector3(...a), new THREE.Vector3(...b)), () => r, 1, 5), null, color, finish);

// Stroke paths on the stone face use the same opaque batch as the rest of the structure.
const letters = {
  남: ['11 15 55','80 85','82 A2','27 87 8A 2A 27'],
  산: ['41 32 15','32 65','80 87','83 A3','28 2A 9A'],
  케: ['01 41 49','05 45','46 66','60 6A','90 9A'],
  이: ['31 52 58 39 18 12 31','80 8A'],
  블: ['20 24 84 80','22 82','05 A5','26 86 88 28 2A 8A'],
  카: ['11 61 69','15 65','80 8A','84 A4'],
  팔: ['11 61', '14 64', '21 24', '51 54', '80 85', '82 A2', '26 86 88 28 2A 8A'],
  각: ['11 61 65', '80 86', '83 A3', '27 87 8A'],
  정: ['11 61', '41 33 15', '33 65', '53 83', '80 86', '47 67 88 89 6A 4A 29 28 47'],
  봉: ['20 24 84 80', '22 82', '54 56', '06 A6', '47 67 88 89 6A 4A 29 28 47'],
  수: ['50 52 14', '52 94', '06 A6', '56 5A'],
  대: ['11 51', '11 19 59', '70 7A', '75 95', '90 9A'],
};
function marker(p, name, x, y, z) {
  const small = name === '팔각정', scale = small ? .49 : 1;
  const front = z + (small ? .237 : .34);
  if (small) {
    p.add(chiseled(1.6, .9, .43, 8, { rough: .35 }), [x, y+.45, z], stone, rock);
    box(p, [1.51, .64, .07], [x, y+.48, z+.19], dark, { rough: .42 });
  } else p.add(chiseled(3.3, 1.25, .64, 8, { rough: .45 }), [x, y + .55, z], stone, { ...rock, glow: .24 });
  name.split('').forEach((letter, i) => {
    for (const path of letters[letter]) {
      const pts = path.split(' ').map(code => [x + scale*((i-1)*.88 + (parseInt(code[0], 16)-5)*.068), y + (small ? .48 : .555) + (5-parseInt(code[1], 16))*(small ? .042 : .071)]);
      for (let j = 1; j < pts.length; j++) {
        const [a, b] = pts[j - 1], [c, d] = pts[j], angle = Math.atan2(d - b, c - a);
        const stroke = small ? .022 : .038, u = Math.cos(angle)*stroke, v = Math.sin(angle)*stroke;
        quad(p, [a-u+v, b-v-u, front], [c+u+v, d+v-u, front], [c+u-v, d+v+u, front], [a-u-v, b-v+u, front], small ? '#f4f4f2' : dark, { glow: small ? .68 : 0 });
      }
    }
  });
}

function radial(yaw) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  return (x, y, z) => [cos*x + sin*z, y, cos*z - sin*x];
}

function terrace(p) {
  const angle = tau/16, half = 6.5*Math.sin(angle), run = 6.5*Math.cos(angle);
  const rand = seeded(305), joint = new THREE.Color('#7d776b').multiplyScalar(.14);
  const shade = k => new THREE.Color(stone).multiplyScalar(k*(.94+.12*rand()));
  p.add(turnedProfile([[6.45,-1.4],[6.45,.87],[6.4,.9],[0,.9]], 8, [.14,.32]).rotateY(angle), null, stone, rock);
  const blocks = faces(.86, .28, false);
  for (let i = 0; i < 8; i++) {
    const at = radial(i*tau/8);
    quad(p, at(-half,-1.4,run), at(half,-1.4,run), at(half,.89,run), at(-half,.89,run), joint, rock);
    for (let row = -4; row < 3; row++) {
      const y = (row+.5)*.3;
      for (let x = -half-(row%2 ? .45 : 0); x < half; x += .9) {
        const l = Math.max(-half,x), r = Math.min(half,x+.9);
        const face = blocks[Math.floor(rand()*blocks.length)];
        const points = face.map(([u,v,d]) => at((l+r)/2+u*(r-l)/.9, y+v, run+d-.06));
        const color = shade(.14+.18*Math.max(0,(row+1)/3));
        quad(p, ...points, color, rock);
        quad(p, points[3], points[2], at(r,y+.15,run-.09), at(l,y+.15,run-.09), color, rock);
      }
    }
  }
  for (const side of [-1,1]) {
    for (let row = 0; row < 2; row++) for (let j = -2; j <= 2; j++) {
      const face = blocks[Math.floor(rand()*blocks.length)];
      quad(p,...face.map(([u,v,d]) => [j*.9+u,v-.15-row*.3,side*(7.56+d)]),shade(.18),rock);
    }
    for (let i = 0; i < 4; i++) {
      const h = (i+1)*.225, z = side*(7.43-.4*i);
      box(p, [4.5,h+.54,.37], [0,(h-.62)/2,z], shade(.15), rock);
      for (let j = -2; j <= 2; j++) {
        const block = chiseled(.87,.22,.42,10*i+j+3,{ rough:.4 });
        // The riser and tread remain visible above the continuous mortar bed.
        const groups = block.groups, indices = block.index.array;
        block.setIndex([2,side > 0 ? 4 : 5].flatMap(k => Array.from(indices.slice(groups[k].start,groups[k].start+groups[k].count))));
        p.add(bakeVerticalAO(block,.14,.32), [j*.9,h-.11,z], shade(1), rock);
      }
    }
    for (const x of [-2.4,2.4]) {
      const cheek = chiseled(.3,1.75,1.72,side+4,{ rough:.24 });
      const v = cheek.attributes.position;
      for (let j = 0; j < v.count; j++) if (v.getY(j) > 0) v.setY(j,v.getY(j)-side*v.getZ(j)*.54);
      cheek.computeVertexNormals();
      p.add(bakeVerticalAO(cheek,.14,.32),[x,-.17,side*6.79],shade(1),rock);
    }
  }
}

// Split the painted face into coloured bands and a pointed flower at the end.
function dancheong(p, at) {
  const colors = [blue, ivory, vermilion, gold];
  for (let j = 0; j < 4; j++) {
    const u = j*.1;
    quad(p, at(u,-1), at(u+.1,-1), at(u+.1,1), at(u,1), colors[j], lacquer);
  }
  quad(p, at(.4,0), at(.63,-1), at(.84,0), at(.63,1), vermilion, lacquer);
  quad(p, at(.84,0), at(.63,-1), at(1,0), at(.63,1), ivory, lacquer);
}

function brackets(p, at, x, z) {
  const local = (u,y,v) => at(x+u,y,z+v);
  for (let j = 0; j < 3; j++) {
    const y = 4.32+j*.195, reach = .36+j*.24, span = .35+j*.14;
    // Flared ends on the transverse arms and the projecting arms. The next
    // course covers their tops. Paint the outward faces in their own plane.
    for (const cross of [true,false]) {
      const pt = (u,h,v) => cross ? local(u,y+h,reach-.23+v) : local(v,y+h,u);
      const l = cross ? -span : -.24, r = cross ? span : reach;
      const edge = (u,k) => [pt(u+k*.11,0,-.1),pt(u+k*.11,0,.1),pt(u,.2,.1),pt(u,.2,-.1)];
      const a = edge(l,1), b = edge(r,-1);
      for (let k = 0; k < 4; k++) {
        const n = (k+1)%4;
        quad(p,a[k],b[k],b[n],a[n],green,lacquer);
      }
      quad(p,...b,ivory,lacquer);
      if (cross) quad(p,...a,ivory,lacquer);
      for (const side of [-1,1]) {
        dancheong(p, (u,h) => pt((cross ? side : 1)*(r-.35+.28*u),.105+.087*h,cross ? .104 : side*.104));
      }
      // Small bearing blocks over the shoulders of each cheomcha.
      if (cross) for (const side of [-1,1]) {
        const center = side*(span-.1);
        const foot = (u,h,v) => pt(center+u,.18+h,v);
        for (const sign of [-1,1]) {
          quad(p,foot(-.08,0,sign*.1),foot(.08,0,sign*.1),foot(.11,.09,sign*.12),foot(-.11,.09,sign*.12),gold,lacquer);
          quad(p,foot(sign*.08,0,-.1),foot(sign*.08,0,.1),foot(sign*.11,.09,.12),foot(sign*.11,.09,-.12),vermilion,lacquer);
        }
      }
    }
  }
}

// Scalloped borders run under the beams and turn down beside each post.
function border(p, at, count) {
  for (let i = 0; i < count; i++) {
    const point = (u,v,d = 0) => at(.2*i+u,v,d);
    quad(p,point(0,0),point(.2,0),point(.2,.13),point(0,.13),green,lacquer);
    quad(p,point(0,.13),point(.2,.13),point(.14,.18),point(.06,.18),ivory,lacquer);
    quad(p,point(.04,.07,.006),point(.1,.01,.006),point(.16,.07,.006),point(.1,.13,.006),vermilion,lacquer);
  }
}

function pavilion(p, markerY) {
  const eighth = Math.PI/8;
  terrace(p);
  const post = turnedProfile([[.24, 0], [.24, .09], [.18, .16], [.18, 3.44], [.22, 3.5], [.22, 3.6]], 12);
  for (const count of [8, 4]) for (let i = 0; i < count; i++) {
    const a = tau * (i + .5) / count, r = count === 8 ? 5.2 : 2.1, x = r * Math.sin(a), z = r * Math.cos(a);
    p.add(post, [x, .9, z], red, lacquer);
    brackets(p,radial(a),0,r);
  }
  // Octagonal ceiling with the red ribs slightly below the green panels.
  p.add(turnedProfile([[0,4.94],[5.22,4.94],[5.22,5]],8).rotateY(eighth),null,green,lacquer);
  for (let j = -8; j <= 8; j++) {
    const u = .6*j, l = Math.min(4.8,6.78-Math.abs(u));
    for (const yaw of [0,Math.PI/2]) {
      const at = radial(yaw), y = yaw ? 4.91 : 4.92;
      quad(p,at(-l,y,u-.05),at(l,y,u-.05),at(l,y,u+.05),at(-l,y,u+.05),vermilion,lacquer);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = tau*i/8, at = radial(a);
    for (const x of [-.665,.665]) brackets(p,at,x,4.8);
    // A concave slope with a cubic sweep at either end of each eave, as on the hanok hips.
    const half = 7.1 * Math.sin(eighth), run = 7.1 * Math.cos(eighth);
    const roof = (s, t, h = 0) => at(half*s*(1-t), 5.2 + 3.4*(.38*t+.62*t*t) + .6*Math.abs(s)**3*(1-t)**2+h, run*(1-t));
    const steps = series(8, j => j / 7), across = series(19, j => j / 9 - 1);
    p.skin(steps.map(t => across.map(s => roof(s, t))), channel, rock);
    p.skin([0, .32, .65, 1].map(t => across.filter((_, j) => j%2 === 0).map(s => roof(s, t, -.21))), paint[0], rock);
    border(p,(u,v,d) => at(u-1.8,4.02-v,4.96+d),18);
    for (const dir of [-1,1]) border(p,(u,v,d) => at(dir*(1.85-v),3.89-u,4.94+d),5);
    box(p,[4.13,.36,.34],at(0,4.18,4.8),green,lacquer,a);
    for (const side of [-1,1]) {
      dancheong(p,(u,h) => at(side*(.94+u*.88),4.18+h*.153,4.974));
      for (let j = 0; j < 2; j++) {
        const y = 4.01+j*.33;
        quad(p,at(-1.99,y,4.8+side*.18),at(1.99,y,4.8+side*.18),at(1.99,y+.026,4.8+side*.18),at(-1.99,y+.026,4.8+side*.18),j ? gold : ivory,lacquer);
      }
    }
    for (let j = 0; j < 3; j++) p.skin([j,j+1].map(k => across.map(s => roof(s,0,-.07*k))),paint[j],lacquer);
    for (let j = 0; j < 18; j++) {
      const s = j / 9 - 1, hip = j === 0;
      p.skin([-1, 0, 1].map(edge => steps.map(t => roof(s + edge*(hip ? .064 : .038), t, edge ? .004 : hip ? .22 : .078))), tile, rock);
      const mid = s + 1/18;
      const eave = (u,t,h) => roof(mid+u/half,t,h);
      // Square upper ends over the recessed round rafter noses.
      const corner = (u,v) => eave(u,0,-.29+v);
      quad(p,corner(-.08,-.08),corner(.08,-.08),corner(.08,.08),corner(-.08,.08),green,lacquer);
      for (const side of [-1,1]) quad(p,corner(.08*side,-.08),corner(.08*side,.08),eave(.08*side,.1,-.21),eave(.08*side,.1,-.37),ivory,lacquer);
      quad(p,corner(-.08,-.08),corner(.08,-.08),eave(.08,.1,-.37),eave(-.08,.1,-.37),green,lacquer);
      dancheong(p,(u,h) => eave(h*.068,.083-.076*u,-.375));
      quad(p,eave(-.15,.088,-.4),eave(.15,.088,-.4),eave(.15,.29,-.4),eave(-.15,.29,-.4),vermilion,lacquer);
      const nose = eave(0,.087,-.51);
      pin(p,nose,eave(0,.31,-.51),.1,green,lacquer);
      for (const [r,t,color] of [[.1,.086,green],[.069,.085,ivory]]) {
        const disc = series(8,k => eave(r*Math.cos(tau*k/8),t,-.51+r*Math.sin(tau*k/8)));
        p.flat(disc.slice(2).flatMap((b,k) => [...disc[0],...disc[k+1],...b]),color,lacquer);
      }
    }
  }
  p.add(turnedProfile([[.36, 0], [.38, .09], [.22, .18], [.32, .36], [.29, .52], [.15, .64], [.19, .71], [0, 1]], 16), [0, 8.6, 0], channel, rock);
  marker(p, '팔각정', -4.22, markerY, 6.19);
}

function beacon(p, x) {
  const sill = 1.8, lintel = 2.7;
  const radius = y => .24 + .81*Math.sqrt(Math.max(0, 1-(Math.max(0, y-2)/1.56)**2));
  const at = (a, y, inset = 0) => [x + Math.sin(a)*(radius(y)-inset), 1.4+y, Math.cos(a)*(radius(y)-inset)];
  const levels = [...series(10, i => i*.18), sill, 2, 2.18, 2.36, 2.53, lintel, 2.88, 3.06, 3.24, 3.4, 3.5, 3.56];
  const gap = y => Math.asin(.225/radius(y));
  for (let j = 1; j < levels.length; j++) {
    const lo = levels[j-1], hi = levels[j], middle = (lo+hi)/2;
    const open = lo >= sill && hi <= lintel;
    const n = Math.round((tau-(open ? 2*gap(middle) : 0))*radius(middle)/.45);
    // The inset lining bridges the staggered seams without crossing the opening.
    const lining = y => {
      const a = gap(Math.min(y, lintel));
      return series(9, k => at(a+(tau-2*a)*k/8, y, .048));
    };
    // A single inner course backs the entire straight section below the sill.
    const top = lo === 0 ? sill : hi;
    if (lo === 0 || lo >= sill) p.skin([lining(lo), lining(top)], '#5f5c57', rock);
    if (lo === 0 || lo >= lintel) {
      const lip = y => at(gap(Math.min(y, lintel)), y, .048);
      const other = y => [2*x-lip(y)[0], ...lip(y).slice(1)];
      quad(p, other(lo), lip(lo), lip(top), other(top), '#5f5c57', rock);
    }
    const angle = (k, y) => open ? gap(y)+(tau-2*gap(y))*k/n : tau*(k+(j%2)*.5)/n;
    for (let k = 0; k < n; k++) {
      const edge = (y, margin) => {
        const a = angle(k, y), b = angle(k+1, y), inset = margin ? 0 : .009;
        return [at(a+margin, y, inset), at(b-margin, y, inset)];
      };
      quad(p, ...edge(lo, 0), ...edge(hi, 0).reverse(), '#a6a198', rock);
      const pad = Math.min(.011, (hi-lo)*.1), seam = .011/radius(middle);
      quad(p, ...edge(lo+pad, seam), ...edge(hi-pad, seam).reverse(), '#5f5c57', rock);
    }
    if (open) for (const side of [-1, 1]) {
      const jamb = y => [x+side*.225, 1.4+y, .55];
      quad(p, at(side*gap(lo), lo), at(side*gap(hi), hi), jamb(hi), jamb(lo), channel, rock);
    }
  }
  for (const y of [sill, lintel]) quad(p, at(-gap(y), y), at(gap(y), y), [x+.225, 1.4+y, .55], [x-.225, 1.4+y, .55], channel, rock);
  quad(p, [x-.225, 1.4+sill, .55], [x+.225, 1.4+sill, .55], [x+.225, 1.4+lintel, .55], [x-.225, 1.4+lintel, .55], dark, rock);
  const cap = new THREE.LatheGeometry([[.44, 3.51], [.24, 3.56], [.16, 3.59], [0, 3.6]].map(([r,y]) => new THREE.Vector2(r,y)), 16);
  p.add(bakeVerticalAO(cap, .88), [x, 1.4, 0], '#5f5c57', rock);
}

function beacons(p) {
  const rand = seeded(16);
  p.add(bakeVerticalAO(chiseled(16.9, 4.28, 6.8, 16, {rough: .28})), [0, -.86, 0], '#76716a', rock);
  for (const side of [-1, 1]) for (const cross of [false, true]) {
    const width = cross ? 6.9 : 17;
    for (let j = -3; j < 3; j++) for (let start = -width/2; start < width/2-.05;) {
      const w = Math.min(width/2-start, .57 + rand()*.6), mid = start+w/2;
      const at = (u, v, d) => cross ? [side*(8.39+d), v, u] : [u, v, side*(3.34+d)];
      const y = j*1.4/3;
      const face = [[-.49, .09], [-.37, .015], [.36, .02], [.49, .13], [.47, .36], [.32, .45], [-.4, .44], [-.49, .32]]
        .map(([u, v]) => at(mid+w*u, y+v+rand()*.018, .105+rand()*.012));
      p.flat(face.flatMap((b, k) => [...at(mid, y+.24, .122), ...b, ...face[(k+1)%8]]), '#76716a', rock);
      start += w;
    }
  }
  // Recess the mortar bed below the uneven capstones and the rear wall.
  const rubble = '#76716a', mortar = new THREE.Color(rubble).multiplyScalar(.53).getHex();
  quad(p, [-8.5, 1.34, -3.45], [-8.5, 1.34, 3.45], [8.5, 1.34, 3.45], [8.5, 1.34, -3.45], mortar, rock);
  const flags = faces(.88, .1, true);
  for (let row = 0; row < 9; row++) {
    for (let left = -8.5; left < 8.49;) {
      const w = Math.min(8.5-left, .66+rand()*.56);
      const face = flags[Math.floor(rand()*flags.length)];
      const shade = new THREE.Color(rubble).multiplyScalar(.75+rand()*.25).getHex();
      quad(p, ...face.map(([a,b,c]) => [left+w*(.5+a/.91), 1.36+c, -3.45+(row+.5+b/.89)*6.9/9]), shade, rock);
      left += w;
    }
  }
  box(p, [17, 1.4, .5], [0, 2.1, -3.15], mortar, rock);
  // Sample the chipped faces on both sides. Each row closes without a sliver at the end.
  const blocks = faces(.65, .46, false);
  for (let row = 0; row < 3; row++) {
    let left = -8.5;
    for (let n = 26 + row%2; n > 0; n--) {
      const remaining = 8.5-left;
      const width = THREE.MathUtils.clamp(.5+rand()*.3, Math.max(.5, remaining-.8*(n-1)), Math.min(.8, remaining-.5*(n-1)));
      const face = blocks[Math.floor(rand()*blocks.length)], depth = .19+rand()*.04;
      const shade = new THREE.Color(rubble).multiplyScalar(.65+rand()*.35).getHex();
      const side = sign => face.map(([a,b,c]) => [left+width*(.5+a/.69), 1.4+(row+.5)*1.4/3+b, -3.15+sign*(depth+c)]);
      const front = side(1), back = side(-1);
      quad(p, ...front, shade, rock);
      quad(p, ...back.reverse(), shade, rock);
      if (row === 2) quad(p, front[3], front[2], back[1], back[0], shade, rock);
      left += width;
    }
  }
  for (let i = -2; i <= 2; i++) beacon(p, i*3.25);
  box(p, [17.8, 1.55, .52], [0, -.775, 3.54], rubble, rock);
  balustrade(p);
  marker(p, '봉수대', -5, 0, 3.99);
}

function balustrade(p) {
  // Through cuts share the same front, back and reveals as the stone slab.
  const outline = new THREE.Shape();
  outline.moveTo(-1.1, 0).lineTo(1.1, 0).lineTo(1.1, 1.5).lineTo(-1.1, 1.5).closePath();
  for (let i = 0; i < 4; i++) {
    const x = (i-1.5)*.5;
    const arch = new THREE.Path();
    arch.moveTo(x-.195, .13).lineTo(x+.195, .13).lineTo(x+.195, .72);
    arch.absarc(x, .72, .195, 0, Math.PI).closePath();
    const circle = new THREE.Path();
    circle.absarc(x, 1.13, .16, 0, tau);
    outline.holes.push(arch, circle);
  }
  const panel = new THREE.ExtrudeGeometry(outline, { depth: .18, bevelEnabled: false, curveSegments: 5 });
  bakeVerticalAO(panel, .38, .85);
  const cap = turnedProfile([[.19, 0], [.23, .06], [.15, .13], [.1, .16], [0, .24]], 4).rotateY(Math.PI/4);
  const leaves = faces(.15, .085, false);
  for (let i = 0; i <= 7; i++) {
    const x = (i-3.5)*2.5;
    box(p, [.3, 1.5, .3], [x, .75, 3.61], white, rock);
    p.add(cap, [x, 1.5, 3.61], white, rock);
    if (i === 7) break;
    p.add(panel, [x+1.25, 0, 3.52], white, rock);
    for (let j = 0; j < 16; j++) {
      const u = x+.25+j*2/15, a = j*Math.PI/4;
      const y = 1.409+.046*Math.sin(a);
      const leaf = leaves[j].map(([dx,dy,dz]) => [u+dx, y+dy+dx*.42*Math.cos(a), 3.622+dz]);
      p.flat(leaf.flatMap((v,k) => [...v, ...leaf[(k+1)%4], u,y,3.785]), white, rock);
    }
  }
}

const frame = '#4a5054', glazing = { rough:.18, metal:.4 };

function cabin(p, x, s, line) {
  const h = line(s), at = (u,y,z) => [x+u,h+y,s+z];
  for (const [height,y] of [[.3,-2.05],[.3,-4.35]]) {
    box(p,[2.4,height,4.2],at(0,y,0),frame,{ ...metal,soft:.13 });
  }
  box(p,[2.36,2.04,4.16],at(0,-3.2,0),glass,glazing);
  for (const side of [-1,1]) {
    for (const end of [true,false]) {
      const half = end ? 1.2 : 2.1, depth = end ? 2.1 : 1.2;
      const face = (u,y,d) => end ? at(u,y,side*d) : at(side*d,y,u);
      for (let j = 0; j <= 3; j++) {
        const u = (half-.07)*(2*j/3-1);
        box(p,[.12,2.12,.12],face(u,-3.2,depth-.06),frame,metal);
        if (j === 3) continue;
        const v = u+2*(half-.07)/3;
        quad(p,face(u+.05,-2.26,depth-.012),face(v-.05,-2.26,depth-.012),
          face(v-.05,-2.32,depth-.012),face(u+.05,-2.35,depth-.012),'#b9bcbe',glazing);
        quad(p,face(u+.05,-2.26,depth-.014),face(v-.05,-2.26,depth-.014),
          face(v-.05,-2.82,depth-.014),face(u+.05,-3.14,depth-.014),'#6a7980',glazing);
      }
      for (const y of [-2.19,-4.21]) {
        box(p,end ? [2.4,.07,.07] : [.07,.07,4.2],face(0,y,depth-.035),silver,metal);
      }
    }
    for (const u of [-1.13,1.13]) box(p,[.08,2.16,.06],at(u,-3.2,side*2.075),silver,metal);
    box(p,[1.9,.08,1.25],at(0,-1.87,side*1.14),iron,metal);
  }
  // The curved hanger rises from one side of the roof to a sloping bogie.
  const arm = new THREE.Shape();
  arm.moveTo(-1,-1.89);
  arm.lineTo(-.25,-.13);
  arm.lineTo(.05,-.13);
  arm.quadraticCurveTo(-.72,-1.68,.75,-1.68);
  arm.lineTo(.75,-1.89);
  arm.closePath();
  const rib = new THREE.ExtrudeGeometry(arm,{depth:.32,curveSegments:6,bevelSegments:1,bevelThickness:.022,bevelSize:.022});
  p.add(bakeVerticalAO(rib),at(0,0,-.16),frame,metal);
  const wheel = turnedProfile([[0,-.06],[.14,-.06],[.17,-.04],[.15,0],[.17,.04],[.14,.06],[0,.06]],12).rotateZ(Math.PI/2);
  for (const z of [-.96,-.32,.32,.96]) {
    const y = line(s+z)+.15;
    p.add(wheel,[x,y,s+z],frame,metal);
    pin(p,[x-.27,y,s+z],[x+.27,y,s+z],.07,silver,metal);
  }
  for (const dir of [-1,1]) {
    const rail = z => [x+dir*.19,line(s+z)+.15,s+z];
    pin(p,rail(-1.19),rail(1.19),.11,frame,metal);
    for (const z of [-.86,.86]) pin(p,rail(z),at(dir*.14,-.23,0),.085,frame,metal);
  }
}

function stationSign(p, at) {
  [...'남산케이블카'].forEach((letter,i) => {
    for (const path of letters[letter]) {
      const pts = path.split(' ').map(code => [(5-parseInt(code[0],16))*.115,10.9-i*1.38+(5-parseInt(code[1],16))*.107]);
      for (let j = 1; j < pts.length; j++) {
        const [x,y] = pts[j-1], [u,v] = pts[j], angle = Math.atan2(v-y,u-x);
        const a = .078*Math.cos(angle), b = .078*Math.sin(angle);
        quad(p,at(x-a+b,y-b-a),at(u+a+b,v+b-a),at(u+a-b,v+b+a),at(x-a-b,y-b+a),blue,metal);
      }
    }
  });
}

function station(p, plan, ground) {
  const { ring, length, low, point: [x, z], axis: [dx, dz], floor } = plan;
  const wall = '#c4b59c', roof = '#2f3436', trim = '#237354';
  const panels = faces(1.19,.59,false), rand = seeded(604);
  const seam = new THREE.Color('#7d776b').multiplyScalar(.6);
  const shape = new THREE.Shape(ring.map(([u, v]) => new THREE.Vector2(u, -v)));
  for (const [base, top, color] of [[-10, 4.2, wall], [11.4, 12.55, wall], [12.55, 12.77, trim]]) {
    const slab = new THREE.ExtrudeGeometry(shape, { depth: top-base-.08, bevelSize: .08, bevelThickness: .04, bevelSegments: 1 }).rotateX(-Math.PI/2);
    p.add(bakeVerticalAO(slab), [0, base+.04, 0], color, rock);
  }
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i-1], [c, d] = ring[i], w = Math.hypot(c-a, d-b), yaw = Math.atan2(b-d, c-a);
    const spot = (t, y) => [a+(c-a)*t, y, b+(d-b)*t];
    const open = Math.min(b, d) > 8;
    // The GIS ring runs with the exterior to the right.
    const face = (u,y,offset) => [a+(c-a)*u/w+(d-b)*offset/w,y,b+(d-b)*u/w-(c-a)*offset/w];
    const clad = (lo,hi,offset) => {
      const cols = Math.ceil(w/1.2), rows = Math.round((hi-lo)/.6);
      const width = w/cols, height = (hi-lo)/rows;
      quad(p,face(0,lo,offset),face(w,lo,offset),face(w,hi,offset),face(0,hi,offset),seam,rock);
      for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
        const block = panels[Math.floor(rand()*panels.length)];
        const color = new THREE.Color(wall).multiplyScalar(.32+.14*(lo+row*height+6)/19+.045*rand());
        quad(p,...block.map(([x,y,z]) => face(
          (col+.5+.49*Math.sign(x)+(x-.59*Math.sign(x))*.16)*width,
          lo+(row+.5+.48*Math.sign(y)+(y-.285*Math.sign(y))*.25)*height,offset+z-.06)),color,rock);
      }
    };
    clad(-6,4.2,.1);
    clad(11.5,12.55,.1);
    const strip = (bottom, top, depth, color, finish = rock) =>
      box(p, [w, top-bottom, depth], spot(.5, (bottom+top)/2), color, finish, yaw);
    strip(12.55, 13.34, .78, trim, metal);
    strip(13.29, 13.4, 1.05, trim, metal);
    strip(3.76, 3.98, .42, ivory);
    if (open) {
      strip(10.99, 11.65, .78, wall);
      strip(11.18, 11.32, .81, roof);
      for (const t of [.045, .955]) box(p, [.8, 7.1, .76], spot(t, 7.72), wall, rock, yaw);
      strip(3.95, 4.28, .52, roof);
    } else {
      const entrance = Math.max(a,c) < -4 && w > 10;
      clad(4.2,6.1,.26);
      clad(7.87,11.5,.26);
      if (Math.max(a,c) < -6 && w > 3) {
        box(p,[2.2,10,.68],spot(.5,7),wall,rock,yaw);
        stationSign(p,(u,y) => face(w/2-u,y,.36));
      }
      strip(4.15, 6.1, .49, wall);
      strip(6.1, 7.87, .19, glass, glazing);
      strip(7.87, 11.5, .49, wall);
      strip(5.94, 6.1, .62, roof);
      const bays = Math.ceil(w/3);
      for (let j = 0; j <= bays; j++) box(p, [j && j < bays ? .09 : .48, 1.83, .41], spot(j/bays, 6.99), wall, rock, yaw);
      if (entrance) {
        // The slope buries a door at the rear. Meet the path beside the sign.
        const center = w-3.25;
        const door = (u,y,depth) => face(center+u,y,depth);
        box(p,[5.8,3.4,.46],door(0,1.76,.04),'#547574',{ ...glazing, glow: 1.05 },yaw);
        for (const u of [-2.13, -.71, .71, 2.13]) {
          box(p,[1.29,.39,.05],door(u,2.95,.29),channel,metal,yaw);
          box(p,[1.29,.08,.07],door(u,1.05,.29),silver,metal,yaw);
          box(p,[1.29,.21,.07],door(u,.21,.29),iron,metal,yaw);
          const h = u - Math.sign(u)*.51;
          pin(p,door(h,.85,.39),door(h,1.54,.39),.027,silver,metal);
          for (const y of [.85,1.54]) pin(p,door(h,y,.27),door(h,y,.39),.027,silver,metal);
        }
        for (let j = -2; j <= 2; j++) box(p,[.12,3.46,.16],door(1.42*j,1.76,.28),frame,metal,yaw);
        box(p,[5.8,.11,.15],door(0,2.6,.28),iron,metal,yaw);
        // The upper station has a timber landing, dark fluted fascia and a sheltered exit.
        box(p,[6.3,.15,1.75],door(0,3.55,.82),roof,metal,yaw);
        box(p,[5.9,1.95,.14],door(0,4.6,.38),channel,rock,yaw);
        for (let i = -18; i <= 18; i++) box(p,[.06,1.9,.1],door(i*.16,4.61,.48),tile,metal,yaw);
        for (const u of [-2.1,0,2.1]) box(p,[1.65,.06,.09],door(u,3.46,1.54),ivory,{ glow: 1.5 },yaw);
        box(p,[6.3,.29,3.2],door(0,-.14,1.65),roof,rock,yaw);
        for (let i = 0; i < 20; i++) {
          box(p,[6.3,.06,.154],door(0,.03,.13+i*.16),i%3 ? '#95745b' : '#80604a',rock,yaw);
        }
        for (const u of [-2.75,-1.4,0,1.4]) {
          pin(p,door(u,.06,2.93),door(u,.96,2.93),.042,silver,metal);
          pin(p,door(u,.06,2.93),door(u,.11,2.93),.19,iron,metal);
          if (u < 1) box(p,[1.4,.09,.035],door(u+.7,.9,2.93),red,lacquer,yaw);
        }
        for (const u of [-2.94,2.94]) box(p,[.22,6.6,.22],door(u,.1,1.43),iron,metal,yaw);
        // Turn uphill outside the projecting sign wall, where the grade meets the steps.
        for (let j = 0; j < 7; j++) {
          const top = .06-(j+1)*.18, height = 2.55+top;
          const step = chiseled(.33,height,1.4,40+j,{ rough:.22 }).rotateY(yaw);
          p.add(bakeVerticalAO(step,.24,.65),door(3.31+j*.32,top-height/2,2.46),stone,rock);
        }
        const rail = (u,y,d) => pin(p,door(u,y,d),door(u,y+1,d),.046,iron,metal);
        for (const u of [-3,0,1.6]) rail(u,.06,1.63);
        for (const u of [1.6,3.15,4.27,5.39]) rail(u,.06-Math.max(0,u-3.15)*.18/.32,3.16);
        const path = [[-3,.28],[-3,1.63],[1.6,1.63],[1.6,3.16],[3.15,3.16],[5.39,3.16]];
        const hand = ([u,d]) => door(u,1.06-Math.max(0,u-3.15)*.18/.32,d);
        for (let k = 1; k < path.length; k++) pin(p,hand(path[k-1]),hand(path[k]),.054,iron,metal);
      }
    }
  }
  for (const z of [-5, -2]) {
    box(p, [3.6, .59, 2.2], [-1, 13.06, z], iron, metal);
    for (const x of [-1.86, -.14]) p.add(turnedProfile([[.74, 0], [.69, .09], [.59, .09], [.57, .02], [0, .02]], 12), [x, 13.35, z], roof, metal);
  }
  // Two recessed platforms, with the cables tangent to the tops of the sheaves.
  box(p, [8.7, 7.16, .36], [0, 7.8, -5.4], roof, rock);
  box(p, [1.81, .32, 15.9], [0, 4.36, 2.74], wall, rock);
  const wheel = turnedProfile([[1.31, -.14], [1.46, -.14], [1.5, -.1], [1.46, 0], [1.5, .1], [1.46, .14], [1.31, .14], [1.31, -.14]], 24).rotateZ(Math.PI/2);
  for (const side of [-1, 1]) {
    const lane = side*2.35;
    p.add(wheel, [lane, 9.34, 6], iron, metal);
    pin(p, [lane-.61, 9.34, 6], [lane+.61, 9.34, 6], .23, silver, metal);
    for (let i = 0; i < 8; i++) pin(p, [lane, 9.34, 6], [lane, 9.34+1.34*Math.cos(i*tau/8), 6+1.34*Math.sin(i*tau/8)], .08, iron, metal);
    for (const x of [lane-.52, lane+.52]) box(p, [.18, 2.15, .38], [x, 10.36, 6], roof, metal);
    box(p, [2.7, .12, 16], [lane, 4.28, 2.8], roof, metal);
    for (const edge of [-1, 1]) {
      const x = lane+edge*1.39;
      box(p, [.12, .25, 16], [x, 4.43, 2.8], silver, metal);
      for (let k = 0; k < 6; k++) pin(p, [x, 4.5, 10.5-k*3], [x, 5.55, 10.5-k*3], .052, iron, metal);
      for (const y of [5, 5.55]) pin(p, [x, y, -4.5], [x, y, 10.5], .054, silver, metal);
    }
  }

  const line = s => cableHeight(plan, s);
  const support = length*.32, base = ground(x+dx*support, z+dz*support)-floor-1;
  const level = line(support);
  const leg = (i, j, t) => [i*(2.4-1.5*t), base+(level-base)*t, support+j*(2.4-1.5*t)];
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    pin(p, leg(i, j, 0), leg(i, j, 1), .14, iron, metal);
    for (let k = 0; k < 8; k++) {
      const a = k/8, b = (k+1)/8;
      pin(p, leg(i, j, a), leg(-i, j, b), .072, iron, metal);
      pin(p, leg(i, j, a), leg(i, -j, b), .072, iron, metal);
      if (i > 0) pin(p, leg(i, j, a), leg(-i, j, a), .065, iron, metal);
    }
  }
  box(p, [7, .42, 1.9], [0, level-.21, support], iron, metal);
  for (const side of [-1, 1]) {
    const u = side*2.35;
    if (plan.landing !== undefined) {
      pin(p, [u, 10.8, 6], [u, level, support], .05, roof, metal);
      pin(p, [u, level, support], [u, plan.landing, length], .05, roof, metal);
    } else pin(p, [u, 10.8, 6], [u, low, length], .05, roof, metal);
    cabin(p,u,side < 0 ? 23 : length-23,line);
  }
}

// Keep the upper span and its pylon. The lower station stands on a different height tile.
export function cableHeight({ low, landing, length }, s) {
  const support = length * .32;
  const upper = distance => 10.8 + (low - 10.8) * (distance - 6) / (length - 6);
  if (landing === undefined || s <= support) return upper(s);
  return upper(support) + (landing - upper(support)) * (s - support) / (length - support);
}

export function summitPlan(plan, data, ground, cable) {
  const buildings = data.structures.buildings;
  const find = id => buildings.find(item => item.id.split(':')[0] === id);
  if (plan.kind === '팔각정') {
    plan.plaza = find('osm/relation/16474080');
    plan.walls = data.street.fences.filter(item => item.role === 'city_wall').map(item => item.path);
    plan.floor += .26;
    plan.markerY = ground(plan.point[0]-4.22, plan.point[1]+6.19)-plan.floor+.1;
  } else if (plan.kind === '봉수대') {
    const item = find('osm/way/378371654');
    if (item) {
      plan.point = item.point;
      const [[a, b], [c, d]] = item.ring, n = Math.hypot(a-c, b-d);
      plan.axis = [(d-b)/n, (a-c)/n];
      plan.floor = ground(...item.point) + 1.42;
    }
  } else {
    const [[ax, az], [x, z]] = cable, length = Math.hypot(ax-x, az-z), dx = (ax-x)/length, dz = (az-z)/length;
    const item = find('gis_buildings/11140000194840');
    const local = ([u, v]) => [(u-x)*dz-(v-z)*dx, (u-x)*dx+(v-z)*dz];
    const ring = item?.ring.map(local) ?? [[-4.6, -10], [4.6, -10], [4.6, 10], [-4.6, 10], [-4.6, -10]];
    const floor = item?.baseY ?? ground(x, z);
    let low = ground(ax, az)+12-floor;
    for (let i = 1; i < 40; i++) {
      const t = i/40, terrain = ground(x+(ax-x)*t, z+(az-z)*t)-floor;
      low = Math.max(low, 10.8+(terrain+8-10.8)/t);
    }
    if (data.manifest.namsanTower) plan.landing = 80.87 + 17.6 - floor;
    Object.assign(plan, { pin: plan.point, point: [x, z], axis: [dx, dz], floor, length, low, ring,
      removed: [item, find('osm/way/304260844')].filter(Boolean).map(b => b.id) });
  }
  return plan;
}

export function summitSubject(plan) {
  const { kind, floor, axis = [0, 1], point, pin } = plan;
  const subject = { name: plan.name, point: pin ?? point, floor, toRoad: axis, reach: 32, sun: 30, narrow: 1.35 };
  if (kind === '팔각정') return { ...subject, ideal: 12, wide: 32, target: [0, 0, 4.04], shown: [[0, 0, 9.6], [-7, 0, 5.8], [7, 0, 5.8], [-4.22, 6.19, .6]], away: [21, 23, 25], up: [2, 3, 5] };
  if (kind === '봉수대') return { ...subject, ideal: 12, wide: 28, target: [0, 0, 2.5], shown: [[-6.5, 0, 5], [6.5, 0, 5], [-5, 4, .6], [8.9, 3.6, 1.74]], away: [20, 22, 24], up: [2, 3, 4] };
  // Keep the original shot pin on the cable. Director offsets are along, out and up from that pin.
  const u = point[0]-pin[0], v = point[1]-pin[1], [dx, dz] = axis;
  const spot = (a, b, h) => [a+u*dz-v*dx, b+u*dx+v*dz, h];
  return { ...subject, ideal: 32, wide: 56, target: spot(0, 10, 7), shown: [spot(0, 0, 13.4), spot(-5, 10, 4), spot(5, 10, 4), spot(-2.35, 23, 3)], away: [37, 40, 46], up: [6, 10, 14] };
}

export function drawSummit(p, plan, ground) {
  if (plan.kind === '팔각정') {
    pavilion(p, plan.markerY);
    surroundings(p, plan, ground);
  } else if (plan.kind === '봉수대') beacons(p);
  else station(p, plan, ground);
}

// Keep only the exposed corners of a dressed face. Full blocks under the ground
// or behind the existing city wall would cost 128 triangles per stone.
function faces(width, height, horizontal) {
  return series(19, i => {
    const at = chiseled(width, height, horizontal ? width : .18, i+1, { rough: horizontal ? .3 : 1 }).attributes.position;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      let best = -Infinity, result;
      for (let j = 0; j < at.count; j++) {
        const x = at.getX(j), y = at.getY(j), z = at.getZ(j);
        // The widest vertices are halfway down. Only sample the raised, chipped top.
        if (horizontal && y <= 0) continue;
        const score = a*x + (horizontal ? b*z+y : b*y+z);
        if (score > best) { best = score; result = horizontal ? [x, z, y] : [x, y, z]; }
      }
      return result;
    });
  });
}

export function onSummitPlaza(x, z) {
  return Math.hypot(x, z) < 12.5 || (x > 6 && z > -3 && z < 16 && x < 24 && z < 19 - x * .25);
}

function pave(p, height, rand) {
  const flags = faces(.6, .078, true);
  const colors = series(13, i => new THREE.Color('#a7a39b').multiplyScalar(.29*(.94+i*.01)).getHex());
  const joint = new THREE.Color('#8a867f').multiplyScalar(.21).getHex();
  // The two plazas share a seam. Sample the four corners so the thin paving follows the hillside.
  for (let j = -21; j < 28; j++) for (let i = -19; i < 48; i++) {
    const x = (i+.5)*.6, z = (j+.5)*.6;
    if (!onSummitPlaza(x, z)) continue;
    if (Math.hypot(x, z) < 5.3) continue;
    const corner = (u, v, h) => [x+u, height(x+u, z+v)+.105+h, z+v];
    quad(p, corner(-.3, -.3, 0), corner(-.3, .3, 0), corner(.3, .3, 0), corner(.3, -.3, 0), joint, rock);
    const face = flags[Math.floor(rand()*flags.length)];
    quad(p, ...face.map(([u,v,h]) => corner(u, v, h)).reverse(), colors[Math.floor(rand()*colors.length)], rock);
  }
}

const locks = ['#d8b23a', '#c43a3a', '#3b6fb6', '#e07ab0', '#4fa36a', '#8a8f96', '#f0f0ec', '#2d2d2d'];
function padlock(p, rand, at) {
  const tilt = (rand()-.5)*.045;
  if (tilt > .0205) p.skin([.022, .013].map(r => [at(-r, .032), at(-r, .04+r), at(r, .04+r), at(r, .032)]), iron, metal);
  quad(p, at(-.034+tilt, -.04), at(.034+tilt, -.04), at(.033, .038), at(-.033, .038), locks[Math.floor(rand()*8)], metal);
}

function deck(p, start, end, y, rand, trees, height) {
  const [x, z] = start, dx = end[0]-x, dz = end[1]-z, width = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
  const at = (u, h, v = 0) => [x+(u*dx-v*dz)/width, y+h, z+(u*dz+v*dx)/width];
  const rail = (size, u, h, v, color, finish) => box(p, size, at(u, h, v), color, finish, yaw);
  for (let i = 0; i <= 4; i++) {
    const u = .2 + (width-.4)*i/4;
    rail([.18, .18, 4], u, -.31, 2, '#7a5a3c', rock);
    for (const side of [.22, 3.78]) {
      const [a, , b] = at(u, 0, side), drop = y-height(a, b)+.18;
      if (drop > .3) rail([.21, drop, .21], u, -drop/2, side, '#7a5a3c', rock);
    }
  }
  rail([width, .23, 4], width/2, -.13, 2, '#7a5a3c', rock);
  for (let j = 0; j < 28; j++) {
    const b = j*.14;
    quad(p, at(0, 0, b), at(0, 0, b+.135), at(width, 0, b+.135), at(width, 0, b), '#8a6848', rock);
  }
  rail([width, .55, .14], width/2, .275, 0, '#7a5a3c', rock);
  for (let u = 0; u < width; u += .14) {
    quad(p, at(u, .01, .072), at(u+.13, .01, .072), at(u+.13, .54, .072), at(u, .54, .072), '#8a6848', rock);
  }
  for (const h of [.55, 1.22]) rail([width, .06, .11], width/2, h, 0, iron, metal);
  const bays = Math.ceil(width/2);
  for (let j = 0; j <= bays; j++) rail([.075, 1.25, .1], width*j/bays, .625, 0, iron, metal);
  for (let u = -.7; u < width; u += .14) for (const side of [-1, 1]) {
    const a = Math.max(0, u), b = Math.min(width, u+.7), h = v => .9+side*(v-u-.35);
    quad(p, at(a, h(a)), at(b, h(b)), at(b, h(b)+.012), at(a, h(a)+.012), iron, metal);
  }
  for (let u = .035; u < width; u += .07) for (let j = 0; j < 10; j++) {
    if (rand() < .13) continue;
    const h = .58+j*.07+rand()*.018, depth = .06+rand()*.06;
    padlock(p, rand, (s, t) => at(u+s, h+t, depth));
  }
  for (let k = 0; k < trees; k++) {
    const u = width/2 + (k-(trees-1)/2)*1.67;
    p.add(turnedProfile([[.60, 0], [.61, .17], [.01, 2.96]], 12), at(u, 0, 1), channel, metal);
    for (let j = 0; j < 42; j++) {
      const h = .05+j*.07, r = .7*(1-h/3), n = Math.ceil(tau*r/.07);
      for (let i = 0; i < n; i++) {
        const a = tau*(i+rand()*.35)/n, c = Math.cos(a), s = Math.sin(a);
        padlock(p, rand, (v, t) => at(u+r*c-v*s, h+t, 1+r*s+v*c));
      }
    }
  }
  for (const side of [-1, 1]) {
    const u = width/2+side*1.36;
    for (let i = 0; i < 4; i++) {
      rail([2.28, .075, .13], u, .48, 2.45+i*.14, '#f4f4f2', metal);
      rail([2.28, .12, .07], u, .58+i*.14, 2.44-i*.04, '#f4f4f2', metal);
    }
    for (const a of [-.91, .91]) for (const b of [2.46, 2.87]) rail([.065, .48, .065], u+a, .24, b, '#f4f4f2', metal);
  }
}

// Follow the five-metre sections of old-town.js. Dress both exposed faces
// over its continuous core, keeping its gaps and its path for the camera.
function rampart(p, path, height, rand) {
  const stones = faces(.57, .375, false);
  const colors = series(13, i => new THREE.Color('#a19a8c').multiplyScalar(.34*(.94+i*.01)).getHex());
  const granite = colors[6], joint = new THREE.Color('#7d776b').multiplyScalar(.3).getHex();
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i-1], dx = path[i][0]-x, dz = path[i][1]-z;
    const length = Math.hypot(dx, dz), n = Math.max(1, Math.round(length/5)), w = length/n;
    for (let j = 0; j < n; j++) {
      const a = x+dx*(j+.5)/n, b = z+dz*(j+.5)/n;
      if (Math.hypot(a, b) > 112) continue;
      const y = height(a, b), yaw = Math.atan2(-dz, dx);
      const at = (u, v, d) => [a+(u*dx-d*dz)/length, y+v, b+(u*dz+d*dx)/length];
      box(p, [w+.09, .31, 1.8], at(0, 2.445, 0), granite, rock, yaw);
      box(p, [w-.26, .9, 1.02], at(0, 3.05, 0), granite, rock, yaw);
      box(p, [w-.09, .22, 1.29], at(0, 3.39, 0), granite, rock, yaw);
      for (const side of [-1, 1]) {
        // Mortar stands proud of the existing fortress core, behind the dressed faces.
        for (const [edge, lo, hi, depth] of [[w/2, -.6, 2.6, .91], [w/2-.145, 2.6, 3.3, .52]]) {
          const d = side*depth;
          quad(p, at(-edge, lo, d), at(edge, lo, d), at(edge, hi, d), at(-edge, hi, d), joint, rock);
        }
        for (let row = -2; row < 8; row++) {
          const parapet = row >= 6, edge = w/2-(parapet ? .16 : 0);
          const bottom = .2+row*.4;
          for (let start = -edge-(row%2 ? .3 : 0); start < edge-.03; start += .6) {
            const left = Math.max(-edge, start), right = Math.min(edge, start+.6);
            const face = stones[Math.floor(rand()*stones.length)];
            const points = face.map(([u, v, d]) => at((left+right)/2+u*(right-left)/.6, bottom+.2+v, side*((parapet ? .46 : .85)+d)));
            quad(p, ...points, colors[Math.floor(rand()*colors.length)], rock);
          }
        }
      }
    }
  }
}

// Bench seats and planting boxes share the summit mesh. The long side faces the path.
function restArea(p, height) {
  for (const x of [12, 16, 20]) {
    const z = 11.5, y = height(x, z) + .14;
    for (const dx of [-.76, .76]) {
      const foot = height(x + dx, z) + .1;
      box(p, [.09, y + .42 - foot, .52], [x + dx, (foot + y + .42) / 2, z], channel, metal);
      box(p, [.07, .54, .07], [x + dx, y + .63, z + .24], channel, metal);
    }
    for (let i = 0; i < 4; i++) {
      box(p, [2, .06, .112], [x, y + .44, z - .2 + .13 * i], '#976945', rock);
      box(p, [2, .095, .05], [x, y + .58 + .1 * i, z + .18], '#835735', rock);
    }
    const bed = height(x + 1.62, z) + .14;
    box(p, [1, .66, .84], [x + 1.62, bed + .17, z], stone, rock);
    box(p, [.88, .05, .72], [x + 1.62, bed + .5, z], '#453822', rock);
    for (const dx of [-.24, 0, .24]) {
      p.ball([.48, .42, .53], [x + 1.62 + dx, bed + .64, z], dx ? '#496225' : '#728b39', rock);
    }
  }
}

function surroundings(p, { point: [x, z], floor, walls, plaza }, ground) {
  const local = ([a, b]) => [a-x, b-z], height = (a, b) => ground(x+a, z+b)-floor, rand = seeded(1555991263);
  pave(p, height, rand);
  restArea(p, height);
  for (const path of walls) rampart(p, path.map(local), height, rand);
  deck(p, [-6, -13], [6, -13], height(0, -10)+.17, rand, 3, height);
  if (!plaza) return;
  // Use the long outer edges of the plaza footprint; keep the entrance clear.
  const ring = plaza.ring.map(local);
  for (const i of [1, 12]) {
    if (!ring[i+1]) continue;
    const [a, b] = ring[i], [c, d] = ring[i+1];
    const length = Math.hypot(c-a, d-b), ux = (c-a)/length, uz = (d-b)/length;
    const edge = t => [(a+c)/2+t*ux+3.9*uz, (b+d)/2+t*uz-3.9*ux];
    deck(p, edge(-4), edge(4), Math.max(plaza.baseY-floor+.2, height(...edge(-4))+.12, height(...edge(4))+.12), rand, 0, height);
  }
}
