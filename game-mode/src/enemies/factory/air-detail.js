// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [외곽선 자료](../../../README.md#외곽선-자료)
import { Box3, Euler, Matrix4, Ray, Vector3 } from 'three';
import { ball, box, cable, flip, join, lathe, loft, mix, pixels, rod, tube, unseen } from './kit.js';

const { PI, sin, cos, hypot, max } = Math;
const axis = n => n * PI / 180;
const polar = (a, r) => [cos(a) * r, sin(a) * r];
const point = (a, r, z) => [...polar(a, r), z];

function wheel({ radius: r, width: w }, put) {
  put(lathe([[-w*.5,r*.82],[-w*.50,r*.93],[-w*.38,r*.99],[-w*.21,r],[w*.21,r],[w*.38,r*.99],[w*.50,r*.93],[w*.5,r*.82]], 22, 'x'), 'rubber');
  for (const side of [1, -1]) {
    const half = line => lathe(line.map(([x,b]) => [side*x,b]).sort(([x],[y])=>x-y), 18, 'x');
    put(half([[w*.47,r*.80],[w*.49,r*.73],[w*.39,r*.64],[w*.39,r*.51],[w*.55,r*.40],[w*.58,r*.28],[w*.54,0]]), 'steel');
    put(half([[w*.53,r*.23],[w*.69,r*.23],[w*.71,r*.18],[w*.72,0]]), 'gun');
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3, [y,z]=polar(a,r*.32);
      put(tube(r*.040,r*.040,w*.057,6,'x'), 'steel', [side*w*.565,y,z]);
    }
  }
}

function strut({ end, r }, put) {
  const at = t => end.map(q => q*t);
  const span = hypot(...end);
  put(rod(at(0),at(.52),r,18),'steel');
  put(rod(at(.43),at(.92),r*.59,16),'brightMetal');
  put(rod(at(.47),at(.58),r*1.12,18),'gun');
  put(rod(at(.89),at(1),r*.94,16),'steel');
  put(rod([-.075,0,0],[.075,0,0],r*.82,16),'gun',at(.93));
  put(rod(at(.14),[end[0]*.63,end[1]*.32,end[2]-.20],r*.32,12),'steel');
  put(rod([end[0]*.63,end[1]*.32,end[2]-.20],at(.72),r*.31,12),'steel');
  put(cable([[-r,0,0],[-r*1.9,end[1]*.37,end[2]*.4], [end[0]-r*.6,end[1]*.74,end[2]], at(.98)],r*.13,8,5),'pad');
  if (span > .8) put(rod(at(.04), at(.26),r*1.12,18),'paint');
}

function pod({ radius: r, length: l, rows }, put) {
  const tip = l / 2, end = -tip;
  put(lathe([[end,r*.78],[end+.07,r*.94],[end+.24,r],[tip-.10,r],[tip,r*.91],[tip-.014,r*.83],[tip-.16,r*.83]],30),'podMetal');
  const spacing = r * 1.47 / max(...rows);
  const hole = spacing * .37;
  // 관 하나가 3화소가 안 되면 앞을 밝은 면으로 막고 구멍마다 검은 네모를 얹는다. 구멍이 1화소가 안 되면 섞인 색의 면 하나만 남긴다.
  const far = pixels(hole*2) < 1, flat = !far && pixels(hole*2.44) < 3, half = hole * .79, holes = [];
  if (far || flat) put(tube(r*.82,r*.82,.02,26),far ? 'duct' : 'podMetal',[0,0,tip-.03]);
  else put(tube(r*.82,r*.82,.08,26),'bore',[0,0,tip-.22]);
  for (const z of [end+.24, -l*.18, tip-.16]) put(lathe([[z-.025,r],[z-.015,r*1.023],[z+.017,r*1.023],[z+.025,r]],32),'gun');
  for (const [j,n] of rows.entries()) for (let i = 0; i < n && !far; i++) {
    const x = (i-(n-1)/2)*spacing, y = (j-(rows.length-1)/2)*spacing*.86;
    if (flat) { holes.push(loft([0,.004].map(z=>[[x-half,y-half,z],[x+half,y-half,z],[x+half,y+half,z],[x-half,y+half,z]]),{caps:[false,true],sides:false})); continue; }
    put(lathe([[tip-.14,hole*1.22],[tip-.02,hole*1.22],[tip,hole],[tip-.02,hole*.89],[tip-.14,hole*.89]],8),'podMetal',[x,y,0]);
  }
  if (flat) put(join(holes),'bore',[0,0,tip-.018]);
  for (const s of [-1,1]) put(box(r*.75,.12,l*.43,.026),'steel',[s*r*.36,r*.9,-l*.07]);
}

function store({ radius: r, length: l, tail = true }, put) {
  put(lathe([[-.50*l,r*.55],[-.49*l,r*.86],[-.45*l,r],[-.32*l,r],[.26*l,r],[.34*l,r*.92],[.43*l,r*.68],[.49*l,r*.34],[.5*l,0]], 18), 'podMetal');
  for (const z of [-l*.26,l*.21]) put(tube(r*1.012,r*1.012,l*.022,18,'z',{open:pixels(r)<Infinity}),'steel',[0,0,z]);
  if (tail) for (let i=0;i<4;i++) {
    const a=PI*i/2;
    const plan = [[r,-l*.23],[r*2.24,-l*.34],[r*2.17,-l*.45],[r,-l*.45]];
    put(loft([-.013,.013].map(y => plan.map(([x,z]) => [x,y,z]))),'gun',undefined,[0,0,a]);
  }
}

function sensor({ size: [x,y,z], lenses }, put) {
  put(ball(1,25,[x,y,z]),'paint');
  const rim = [[-.09,.98],[-.02,1],[.012,.89],[.012,.76],[-.025,.74]];
  for (const [dx,dy,r,mode='optic'] of lenses) {
    const front = z * Math.sqrt(max(.03,1-(dx/x)**2-(dy/y)**2));
    put(lathe(rim.map(([f,v])=>[f*r*3,v*r]),22),'gun',[dx,dy,front]);
    put(ball(r*.76,16,[1,1,.35]),mode,[dx,dy,front-.018]);
    put(tube(r*.21,r*.21,.008,12),'lens',[dx+r*.15,dy+r*.13,front+.014]);
  }
  put(tube(x*.68,x*.63,y*.24,24,'y'),'steel',[0,y*.86,0]);
}

function intake({ width: w, height: h, depth: d, skew = .24, low = .76, outline }, put) {
  if (outline) {
    // 나셀 맨 앞 단면의 둘레를 그대로 따르는 입술과 덕트.
    const lip = (z, k) => outline.map(([x,y])=>[x*k,y*k,z]);
    put(loft([lip(-.06,1.03),lip(0,1.02),lip(.009,.97),lip(-.052,.93)],{caps:[false,false],crease:.36}),'paint');
    put(loft([lip(-.052,.93),lip(-d*.42,.84),lip(-d*.6,.78)],{caps:[false,false],crease:.45}),'ductWall');
    put(loft([lip(-d*.6,.79),lip(-d*.56,.79)]),'bore');
    for (let i=-2;i<=2;i++) put(box(w*.05,h*.42,.07,.012),'gun',[i*w*.1,0,-d*.5],[.44,0,0]);
    return;
  }
  const ring = (z, k) => [[-w*.5,h*.5],[w*.5,h*.5],[w*(.5-skew),-h*.5],[-w*.5*low,-h*.5]]
    .map(([x,y])=>[x*k,y*k,z]);
  const lip = [ring(-.06,1.105),ring(0,1.05),ring(.009,.98),ring(-.052,.93)];
  put(loft(lip,{caps:[false,false],crease:.36}),'paint');
  put(loft([ring(-.052,.93),ring(-d*.42,.84),ring(-d,.61)],{caps:[false,false],crease:.45}),'ductWall');
  put(box(w*.72,h*.77,.066,.015),'bore',[0,-h*.035,-d*.46]);
  const z=-d*.38;
  for (let i=-3;i<=3;i++) put(box(w*.069,h*.54,.076,.014),'gun',[i*w*.083,-h*.026,z],[.44,0,0]);
  put(box(w*.49,.033,.065,.008),'steel',[0,0,z+.04]);
}

function roundIntake({ radius: r, depth: d, squash = .93 }, put) {
  const sleeve = lathe([[-d,r*.72],[-.12,r*.94],[-.026,r], [0,r*.96], [0,r*.82], [-.07,r*.78], [-d*.57,r*.68]], 26);
  put(sleeve.scale(1,squash,1), 'nozzle');
  const inside = lathe([[-d*.51,0],[-d*.51,r*.71],[-d*.12,r*.76]], 20);
  put(inside.scale(1,squash,1),'ductWall');
  put(tube(r*.67,r*.67,.016,20).scale(1,squash,1),'bore',[0,0,-d*.40]);
  put(tube(r*.16,r*.23,d*.30,16),'steel',[0,0,-d*.31]);
  for (let i=0;i<6;i++) {
    const a = i*PI/3;
    put(rod(point(a,r*.14,-d*.27),point(a,r*.73,-d*.31),r*.047,7),'gun');
  }
}

function curvedIntake({ width: w, height: h, depth: d, chin = false }, put) {
  const arc = Array.from({ length: 13 }, (_, i) => {
    const a = i * PI / 12;
    return chin ? [cos(a) * w / 2, -sin(a) * h] : [sin(a) * w, cos(a) * h / 2];
  });
  const lip = (z, k) => arc.map(([x,y]) => [x * k, y * k, z]);
  put(loft([lip(-.10,1.08),lip(0,1),lip(.012,.92),lip(-.052,.91)], { caps: [false,false], crease: .40 }), 'paint');
  put(loft([lip(-.052,.91),lip(-d*.35,.83),lip(-d*.82,.61)], { caps: [false,false], crease: .45 }), 'ductWall');
  put(loft([lip(-d*.84,.62),lip(-d*.82,.62)]), 'bore');
  put(rod(arc[0].concat(-.04), arc.at(-1).concat(-.04), .028, 10), 'steel');
}

function roundNozzle({ radius: r, length: l }, put) {
  put(lathe([[-l,r*.77],[-l*.73,r*.85],[0,r],[l*.18,r*.91],[l*.23,r*.68]],32),'nozzle');
  put(lathe([[-l,r*.72],[-l*.55,r*.66],[-l*.16,r*.59],[l*.26,r*.48],[l*.3,0]],28),'duct');
  // 조각 하나가 3화소가 안 되면 바탕의 원통만 남긴다.
  for (let i=0;i<15 && pixels(r*PI/7.5)>=3;i++) {
    const a=i*2*PI/15, half=PI/15*.89;
    const ring = (z,k,width) => [-width,0,width].map(t=>point(a+t,r*k,z));
    const lip = loft([
      [...ring(-l,.82,half*.67), ...ring(-l,.76,half*.67).reverse()],
      [...ring(-l*.53,.93,half), ...ring(-l*.53,.86,half).reverse()],
      [...ring(-.02,1.021,half), ...ring(-.02,.935,half).reverse()],
      [...ring(l*.17,.95,half*.72), ...ring(l*.17,.85,half*.72).reverse()],
    ],{crease:.43});
    put(lip,i%4===0?'podMetal':'nozzle');
    put(rod(point(a,r*.7,-l*.91),point(a,r*.57,l*.12),.026,8),'gun');
    put(rod(point(a,r*1.02,-.02),point(a,r*1.02,.14),.019,8),'steel');
  }
}

function flatNozzle({ width: w, height: h, length: l }, put) {
  for (const side of [-1,1]) {
    const y=side*h*.5;
    const plan = [[-w/2,l*.55],[w/2,l*.55],[w*.48,-l*.34],[w*.44,-l*.48],[-w*.44,-l*.48],[-w*.48,-l*.34]];
    put(loft([y-.036,y+.036].map(v=>plan.map(([x,z])=>[x,v-side*z*.082,z]))),'nozzle');
    for (let i=0;i<11;i++) {
      const x = w*(i-5)/12, z = -l*.48 + (i%2 ? .057 : 0) + absEdge(x,w)*.08;
      const flat = [[x-w*.04,-l*.31],[x+w*.04,-l*.31],[x+w*.038,z+.018],[x-w*.019,z]];
      put(loft([y-.045,y+.047].map(v=>flat.map(([a,b])=>[a,v-side*b*.082,b]))),i%3?'nozzle':'podMetal');
      put(box(w*.035,.045,l*.70,.009),'duct',[x,y*.82,l*.06],[side*.08,0,0]);
    }
    put(box(.073,.07,l*.74,.014),'steel',[0,y+side*.068,l*.06],[side*.08,0,0]);
    put(box(.083,h,.91*l,.023),'duct',[side*w*.461,0,l*.04]);
    put(box(.088,h*.62,l*.67,.02),'nozzle',[side*w*.497,0,l*.14],[0,-side*.08,0]);
  }
  put(box(w*.85,h*.70,.074,.013),'bore',[0,0,l*.44]);
}
const absEdge = (x,w) => Math.abs(x)*2/w;

export function airRig(yard, frame, { radius, hub, tail }, angles) {
  const [r,h] = hub;
  const put = (g,mat,at,rot) => yard.add(g,mat,{frame,at,rot,thin:true});
  put(lathe([[-h*.85,r*.45],[-h*.64,r*1.29],[-h*.4,r*1.25],[-h*.16,r*.88],[0,r*.79],[h*.38,r*.88],[h*.65,r*.56],[h*.73,0]],24,tail?'x':'y'),'steel');
  for (const a of angles) {
    const to = tail ? [a,0,PI/2] : [0,a,0], turn = (x,y,z) => tail ? [-y,x*cos(a)-z*sin(a),x*sin(a)+z*cos(a)] : [x*cos(a)+z*sin(a),y,-x*sin(a)+z*cos(a)];
    const reach=radius*(tail ? .22 : .13), span=max(r*.58,reach*.13);
    const here=(x,y,z)=>turn(r*.46+x,y,z);
    put(box(reach,span*.60,span*1.52,.018),'gun',here(reach*.5,0,0),to);
    put(box(reach*.72,span*.27,span*1.40,.018),'steel',here(reach*.47,span*.34,0),to);
    put(rod(here(-r*.12,-h*.73,-span*.49),here(reach*.86,-span*.43,-span*.26),span*.135,12),'steel');
    put(rod(here(reach*.28,-span*.16,span*.50),here(reach,span*.26,span*.30),span*.13,10),'brightMetal');
    for (const x of [0,reach*.35,reach*.88]) {
      put(tube(span*.32,span*.32,span*.86,14,'y'),'steel',here(x,0,0),to);
      put(tube(span*.16,span*.16,span*1.1,10,'y'),'gun',here(x,0,0),to);
    }
    put(ball(span*.27,12), 'steel', here(reach*.83,-span*.36,-span*.26));
    put(cable([here(0,-h*.46,span*.35),here(reach*.38,-h*.66,span*.40),here(reach*.81,-span*.32,span*.36)],span*.08,6,4),'pad');
  }
}

// 조립과 정비 때 나뉘는 판의 둘레에서만 이음선과 체결구를 그린다.
function panel({ size:[w,h], radius: r = .04, bolts = [3,2], vent }, put) {
  // 판 둘레의 틈이 4분의 1화소가 안 되면 판은 외피와 구별되지 않는다. 남는 단계에서도 겉면만 그린다.
  if (!vent && pixels(h*.035)<.25) return;
  const face = pixels(.019)<1 ? {caps:[false,true],sides:false} : {};
  const loop = [[-w/2+r,-h/2], [w/2-r,-h/2],[w/2,-h/2+r],[w/2,h/2-r],
    [w/2-r,h/2],[-w/2+r,h/2],[-w/2,h/2-r],[-w/2,-h/2+r]];
  // 살 사이가 3화소가 안 되는 흡입 격자는 판 위에 살의 겉면만 얹고, 1.5화소가 안 되면 살을 하나로 모은다.
  if (vent && pixels(h/vent) < 3) {
    const flat = (loop,z) => loft([-.013,z].map(z=>loop.map(([x,y])=>[x,y,z])),{caps:[false,true],sides:false}), bars = pixels(h/vent) < 1.5 ? 1 : vent;
    put(flat(loop,.012),'panelEdge');
    for (let i=0;i<bars;i++) { const y=mix(-h*.39,h*.39,(i+.5)/bars), t=h*.3/bars; put(flat([[-w*.45,y-t],[w*.45,y-t],[w*.45,y+t],[-w*.45,y+t]],.025),'gun'); }
    return;
  }
  put(loft([-.013,.006].map(z=>loop.map(([x,y])=>[x,y,z])),face),'panelEdge');
  if (!vent) put(loft([.005,.013].map(z=>loop.map(([x,y])=>[x*.97,y*.93,z])),face),'paint');
  for (const [axis,count] of bolts.entries()) for (let i=0;i<count;i++) for (const s of [-1,1]) {
    const t=mix(-.37,.37,(i+.5)/count);
    const at=axis?[s*w*.461,h*t,.017]:[w*t,s*h*.436,.017];
    const head = (z, r) => Array.from({ length: 6 }, (_, i) => point(i * PI / 3, r, z));
    put(loft([head(0, .009), head(.006, .007)], { caps: [false, true] }), 'fastener', at);
  }
  if (vent) for (let i=0;i<vent;i++) {
    const y = mix(-h*.39,h*.39,(i+.5)/vent);
    put(box(w*.90,h*.59/vent,.031,.008),'gun',[0,y,.015],[-.35,0,0]);
  }
}

/** 그림자를 드리우는 부품과 그 재질. */
const casts = { wheel: 'rubber', strut: 'steel', pod: 'podMetal', store: 'podMetal', sensor: 'paint' };
const build = { wheel, strut, pod, store, sensor, intake, roundIntake, curvedIntake, roundNozzle, flatNozzle, panel };

/** 정비판을 지나는 광선으로 가까운 외피를 찾아 판과 체결구를 함께 구부린다. */
function panelSurface(skin, { at, rot, size }) {
  const matrix = new Matrix4().makeRotationFromEuler(new Euler(...rot.map(axis)));
  matrix.setPosition(...at);
  const inverse = matrix.clone().invert(), normal = new Vector3(0,0,1).transformDirection(matrix);
  const zone = new Box3().setFromPoints([-1,1].flatMap(x => [-1,1].flatMap(y =>
    [-.43,.43].map(z => new Vector3(x*size[0]/2, y*size[1]/2, z).applyMatrix4(matrix)))));
  const triangles = [], scratch = [new Vector3(),new Vector3(),new Vector3()];
  const extent = new Box3(), ray = new Ray(), point = new Vector3(), hit = new Vector3(), axes = new Vector3();
  for (const { geo } of skin) {
    const p = geo.attributes.position;
    for (let i=0;i<p.count;i+=3) {
      scratch.forEach((v,j)=>v.fromBufferAttribute(p,i+j));
      if (!zone.intersectsBox(extent.setFromPoints(scratch))) continue;
      axes.subVectors(scratch[1],scratch[0]).cross(point.subVectors(scratch[2],scratch[0])).normalize();
      if (axes.dot(normal) > .37) triangles.push(scratch.map(v=>v.clone()));
    }
  }
  const cached = new Map();
  function depth(x,y) {
    const key = x.toFixed(4) + ',' + y.toFixed(4);
    if (cached.has(key)) return cached.get(key);
    point.set(x,y,0).applyMatrix4(matrix);
    ray.origin.copy(point).addScaledVector(normal,.43);
    ray.direction.copy(normal).negate();
    let near=-Infinity;
    for (const [a,b,c] of triangles) if (ray.intersectTriangle(a,b,c,false,hit)) {
      const d=hit.applyMatrix4(inverse).z;
      if (d>=-.43 && d>near) near=d;
    }
    cached.set(key,near);
    return near;
  }
  const center = depth(0,0);
  if (!Number.isFinite(center)) return null;
  for (const x of [-.48,.48]) for (const y of [-.48,.48]) {
    const edge=depth(x*size[0],y*size[1]);
    if (!Number.isFinite(edge) || Math.abs(edge-center)>.19) return null;
  }
  return geometry => {
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++) {
      const d=depth(p.getX(i),p.getY(i));
      p.setZ(i,p.getZ(i)+(Number.isFinite(d)?d:center)+.007);
    }
    geometry.computeVertexNormals();
  };
}

export function airFittings(yard, list, skin) {
  for (const fitting of list) {
    const { part, at, rot = [0,0,0], on: frame = 'body', two } = fitting;
    // 개별 부품의 UV와 법선은 작업대가 만든다. 한 재질은 제자리에서 한 메쉬로 잇는다.
    const project = part === 'panel' ? panelSurface(skin, fitting) : undefined;
    if (project === null) continue;
    const materials = new Map();
    build[part](fitting, (geo, mat, p = [0,0,0], rot = [0,0,0]) => {
      if (unseen(geo)) return;
      // 두 면을 모두 그리는 재질은 드로우콜을 따로 쓴다. 중간과 먼 모형은 안쪽 면만 뒤집어 다른 부품과 함께 그린다.
      if (yard.tier && mat === 'ductWall') { flip(geo); geo.attributes.normal.array.forEach((v, i, all) => { all[i] = -v; }); mat = 'ductInside'; }
      if (!materials.has(mat)) materials.set(mat, []);
      materials.get(mat).push(geo.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...p));
    });
    for (const [mat, parts] of materials) {
      const geo = join(parts);
      project?.(geo);
      for (const s of two ? [1,-1] : [1]) yard.add(geo,mat,{
        frame, at:[at[0]*s,at[1],at[2]], rot:[axis(rot[0]),s*axis(rot[1]),s*axis(rot[2])],
        scale:s<0?[-1,1,1]:undefined, thin: fitting.thin ?? !['wheel', 'roundNozzle', 'flatNozzle'].includes(part), cast: casts[part] === mat, loose:fitting.loose,
      });
    }
  }
}
