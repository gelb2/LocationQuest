import stream from './river-source.json' with { type:'json' };

// Compressed stage coordinates retain the source river's bends.
const streamPath = stream.geo.map(([lat,lon])=>[(lat-37.4102)*48000,(lon-127.26327)*13400-9]);
export const river = [
  [-157, streamPath[0][1]], ...streamPath.filter(([x])=>x>-157 && x<157),
  [157, streamPath.at(-1)[1]],
];
export const mapCredit = stream.license;

export const width = 21;

export function riverZ(x) {
  const east = river.findIndex(point => point[0] >= x);
  if (east < 0) return river.at(-1)[1];
  if (east === 0) return river[0][1];
  const [x0, z0] = river[east - 1];
  const [x1, z1] = river[east];
  return z0 + (z1 - z0) * (x - x0) / (x1 - x0);
}

export const bridge = { x: -27, z: -9, length: 62, width: 8, ramp: 12 };
const halfSpan=bridge.length/2;
const riseStart=halfSpan-bridge.ramp;
const rampBreaks=[-halfSpan,-riseStart,riseStart,halfSpan].map(offset=>bridge.z+offset);
export const points = [
  { id:'market', title:'시장 쪽 입구', note:'차양 아래 표지에서 출발한다.', at:0 },
  { id:'bridge', title:'수변 보행교', note:'교량 중앙에서 수면과 양쪽 제방을 본다.', at:3 },
  { id:'park', title:'공원 산책로', note:'강을 따라 이어지는 산책로다.', at:6 },
  { id:'lawn', title:'잔디마당', note:'잔디마당에서 수변 쪽으로 돌아볼 수 있다.', at:9 },
];

export const trail = [
  [-105,-48], [-76,-43], [-27,-43], [-27,-9],
  [-27,24], [3,27], [43,36], [59,53], [76,64], [102,70],
];
export const northWalk = river.map(([x,z]) => [x,z-width-6]);
export const southWalk = river.map(([x,z]) => [x,z+width+6]);
export const parkPath = [[-27,24], [3,27], [43,36], [59,53], [76,64], [102,70], [132,74]];
export const terrace = [[-120,-80],[-35,-80],[-35,-62], [17,-61],[47,-49],[127,-47]];
export const lanes = [
  [[-150,-55],[-106,-49],[-56,-44],[-27,-43],[-6,-38],[68,-26],[149,-30]],
  [[-98,-95],[-91,-71],[-76,-43]],
];
export const parks = [
  { x:42,z:66,w:72,h:39 }, { x:-76,z:65,w:111,h:43 },
  { x:107,z:53,w:47,h:49 }, { x:38,z:-61,w:30,h:22 },
];
export const buildings = [
  {x:-130,z:-71,w:22,d:17,h:14,type:'market',color:'#83704b'},
  {x:-104,z:-70,w:22,d:16,h:11,type:'market',color:'#796456'},
  {x:-80,z:-70,w:21,d:20,h:13,type:'market',color:'#676769'},
  {x:-55,z:-73,w:20,d:23,h:21,type:'maison',color:'#807565'},
  {x:-18,z:-77,w:27,d:20,h:28,type:'maison',color:'#a29983'},
  {x:15,z:-82,w:22,d:22,h:35,type:'tower',color:'#9a8f7a'},
  {x:47,z:-84,w:18,d:23,h:27,type:'tower',color:'#726f5f'},
  {x:72,z:-71,w:22,d:22,h:22,type:'maison',color:'#999079'},
  {x:103,z:-66,w:27,d:27,h:31,type:'tower',color:'#8b8d80'},
  {x:134,z:-57,w:17,d:25,h:19,type:'maison',color:'#726e63'},
  {x:-142,z:73,w:19,d:17,h:9,type:'shed',color:'#766e55'},
  {x:105,z:87,w:17,d:11,h:7,type:'shed',color:'#74604a'},
];

export function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function nearPath(x,z,path,clearance) {
  return path.slice(1).some(([x1,z1],index)=>{
    const [x0,z0]=path[index];
    const dx=x1-x0,dz=z1-z0;
    const mix=Math.min(1,Math.max(0,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz)));
    return Math.hypot(x-x0-dx*mix,z-z0-dz*mix)<clearance;
  });
}

const random = seeded(7846);
export const trees = parks.flatMap(({x,z,w,h},area) => {
  const count = [25,37,24,11][area];
  return Array.from({ length:count }, () => {
    const px=x+(random()-.5)*w, pz=z+(random()-.5)*h;
    return { x:px,z:pz,size:2.2+random()*2.4,tint:Math.floor(random()*4) };
  }).filter(t => Math.abs(t.z-riverZ(t.x))>width+5
    && ![parkPath,northWalk,southWalk,trail].some(path=>nearPath(t.x,t.z,path,4.1+t.size*.38))
    && !(Math.abs(t.x-67)<8.8 && Math.abs(t.z-80)<6)
    && !buildings.some(b=>Math.abs(t.x-b.x)<b.w/2+2 && Math.abs(t.z-b.z)<b.d/2+2));
});
export const lights = [
  ...northWalk.filter((_,index)=>index%2===1).map(([x,z]) => [x,z-2.3]),
  ...southWalk.filter((_,index)=>index%2===0).map(([x,z]) => [x,z+2.3]),
  [-32,-29],[-32,12],[46,47],[76,69],
];
export const benches=[[-48,35],[6,36],[38,49],[66,57],[100,55],[118,65],[-72,47],[-114,48]];
export const routeLengths=trail.slice(1).reduce((dist,[x,z],i)=>[...dist,dist.at(-1)+Math.hypot(x-trail[i][0],z-trail[i][1])],[0]);
export const routeEnd=routeLengths.at(-1);
export function routePosition(distance) {
  const clamped=Math.max(0,Math.min(distance,routeEnd));
  const i=routeLengths.findIndex((end,index)=>index>0&&end>=clamped);
  const t=(clamped-routeLengths[i-1])/(routeLengths[i]-routeLengths[i-1]);
  return [
    trail[i-1][0]+(trail[i][0]-trail[i-1][0])*t,
    trail[i-1][1]+(trail[i][1]-trail[i-1][1])*t,
  ];
}
export function bridgeHeight(x,z) {
  if (Math.abs(x-bridge.x)>bridge.width/2+.2) return .28;
  const edgeDistance=halfSpan-Math.abs(z-bridge.z);
  return .28+4.2*Math.max(0,Math.min(1,edgeDistance/bridge.ramp));
}

export const routeProfile=[trail[0],...trail.slice(1).flatMap(([x1,z1],index)=>{
  const [x0,z0]=trail[index];
  if(z0===z1)return [[x1,z1]];
  const breaks=rampBreaks
    .map(z=>({z,at:(z-z0)/(z1-z0)}))
    .filter(({at})=>at>0&&at<1)
    .map(({at,z})=>[x0+(x1-x0)*at,z])
    .filter(([x])=>Math.abs(x-bridge.x)<=bridge.width/2);
  if(z1<z0)breaks.reverse();
  return [...breaks,[x1,z1]];
})].map(([x,z])=>[x,z,bridgeHeight(x,z)]);
