import { hashId } from '../mapped/spatial.js';
import { pixelFace } from '../lighting.js';
import { polygonPath } from './projection.js';
import { paintPixelContacts } from './contact-layer.js';
import { fillSurface, worldPattern } from './surfaces.js';
import { paintDampShore, projectedBank } from './shore-material.js';
import { roadLift } from '../mapped/bridge-approach.js';
import { traceRoadApproach } from './road-approach.js';

const plus = 0.28;
export function pixelTerrain(ctx, data, camera, ground, dusk, materials, banks, contacts, approach) {
  const { project, canvas } = camera;
  const grid = data.elevation;
  const texture = name => worldPattern(ctx, materials[name], camera);
  const opacity = dusk ? .34 : .63;
  ctx.fillStyle = dusk ? '#34434b' : '#bac9b9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const soilExtent = new Path2D();
  const cells = [];
  for (let r = 0; r < grid.rows-1; r++) {
    for (let c = 0; c < grid.cols-1; c++) cells.push([c,r]);
  }
  cells.sort(([a,b],[c,d]) => a+b-c-d);
  for (const [c,r] of cells) {
    const i = r*grid.cols+c;
    const [nw,ne,sw,se] = [i,i+1,i+grid.cols,i+grid.cols+1].map(index => grid.heights[index]);
    const x = grid.origin[0] + c*grid.pitch;
    const z = grid.origin[1] + r*grid.pitch;
    const next = grid.pitch;
    const points = [project(x,z,nw),project(x+next,z,ne),project(x+next,z+next,se),project(x,z+next,sw)];
    if (!inFrame(points, canvas)) continue;
    const grain = hashId(c+','+r) % 11 / 160;
    const light = (ne+se-nw-sw - (se+sw-ne-nw)*0.6)/grid.pitch;
    const soil = (nw+ne+sw+se)/4 > 27 ? '#91a580' : '#bab491';
    ctx.fillStyle = pixelFace(soil, Math.max(.26, Math.min(.85, .55 + light*.74 + grain)), dusk);
    ctx.beginPath();
    points.forEach(([px,py],index) => index ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 0.85;
    ctx.stroke();
    soilExtent.moveTo(...points[0]);
    for (const point of points.slice(1)) soilExtent.lineTo(...point);
    soilExtent.closePath();
    if(camera.scale > .19){
      const spread=Math.max(0,Math.round(camera.scale*12));
      for(let spot=0;spot<4;spot++){
        const seed=hashId(c+','+r+','+spot);
        const dx=(seed%71)/71*next;
        const dz=((seed>>>20)%71)/71*next;
        const [px,py]=project(x+dx,z+dz,ground(x+dx,z+dz)+.1);
        ctx.fillStyle=spot%2?'#f3e5a432':'#344e3e42';
        ctx.fillRect(Math.round(px), Math.round(py),Math.max(1,spread*(spot%3)/4),1);
      }
    }
  }
  if (camera.scale > .16) {
    fillSurface(ctx, texture('soil'), opacity, soilExtent);
    fillSurface(ctx, texture('stones'), opacity * .47, soilExtent);
  }
  const grass = texture('grass'), patches = texture('grassPatches');
  for (const item of data.surface.green) {
    polygonPath(ctx, item, project, (x,z) => ground(x,z)+plus);
    ctx.fillStyle = dusk ? '#485b51' : item.role === 'pitch' ? '#81975c' : item.role === 'wood' ? '#577a54' : '#799a69';
    ctx.fill('evenodd');
    if (camera.scale > .17) {
      fillSurface(ctx, grass, opacity);
      fillSurface(ctx, patches, opacity * .74);
    }
    ctx.strokeStyle = dusk ? '#69745c' : '#a2aa81';
    ctx.lineWidth = 0.85;
    ctx.stroke();
  }
  const damp = projectedBank(banks, project, ground);
  paintDampShore(ctx, damp, camera.scale, texture('dampSoil'), dusk);
  const trail = texture('path'), street = texture('street');
  const streetColor = dusk ? '#576061' : '#969582';
  for (const feature of [...data.mobility.roads, ...data.mobility.bikePaths]) {
    const isTrail = ['footway','cycleway','pedestrian','path','steps','west_sidewalk','east_sidewalk','terminal_paving'].includes(feature.role);
    const link = approach?.links.find(item => item.roadId === feature.id);
    const outline = link ? { ...feature, ring: link.roadRing } : feature;
    const roadHeight = link ? (x, z) => approach.surface(x, z) + roadLift : (x, z) => ground(x, z) + plus + .08;
    polygonPath(ctx, outline, project, roadHeight);
    ctx.fillStyle = isTrail ? (dusk ? '#7f756b' : '#c1a882') : streetColor;
    ctx.fill('evenodd');
    if (camera.scale > .21) {
      fillSurface(ctx, isTrail ? trail : street, opacity);
    }
    if (link) {
      ctx.save();
      ctx.clip('evenodd');
    }
    if (feature.markings && camera.scale > .28) {
      for (const { type, points } of feature.markings) {
        ctx.beginPath();
        points.forEach(([x, z], index) => ctx[index ? 'lineTo' : 'moveTo'](...project(x, z, roadHeight(x, z) + .16)));
        ctx.strokeStyle = type === 'median' ? (dusk ? '#a08b62' : '#c6bb90') : (dusk ? '#b7b4a5' : '#dfdcc9');
        ctx.lineWidth = .58;
        ctx.setLineDash(type === 'median' ? [] : [2.5, 3.5]);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else if (feature.widthM >= 6 && camera.scale > .28) {
      ctx.beginPath();
      for (const line of feature.centerlines ?? []) for (const [index,[x,z]] of line.entries()) {
        const p = project(x, z, roadHeight(x, z) + .16);
        ctx[index ? 'lineTo' : 'moveTo'](...p);
      }
      ctx.strokeStyle = dusk ? '#a08b62' : '#c6bb90';
      ctx.lineWidth = .58;
      ctx.setLineDash([2.5,3.5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (link) ctx.restore();
  }
  for (const link of approach?.links ?? []) {
    traceRoadApproach(ctx, link, project);
    ctx.fillStyle = streetColor;
    ctx.fill();
    if (camera.scale > .21) fillSurface(ctx, street, opacity);
  }
  paintPixelContacts(ctx, contacts, camera, ground, dusk, texture('stones'));
}

function inFrame(points, canvas) {
  return !(points.every(([x])=>x < 0) || points.every(([x])=>x > canvas.width) ||
    points.every(([,y])=>y < 0) || points.every(([,y])=>y > canvas.height));
}
