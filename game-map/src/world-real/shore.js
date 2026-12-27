import * as THREE from 'three';
import { drain } from './steps.js';
import { shoreline } from '../mapped/shoreline.js';
import { hanRiver, isWide, waterLevel, wideLevels } from '../mapped/water-level.js';

const byDay=new THREE.Color('#c2d5ad'),byLamps=new THREE.Color('#ada88b');

export const makeShoreHighlights = (...args) => drain(shoreHighlightSteps(...args));

/** `hanLevel(x)` and `riverLevel(x, z)` are the heights of the Han and of the other rivers on this tile, the same as their surfaces use.
 * 물가의 줄이 천 개를 넘는 조각이 있어 마흔 줄마다 쉰다. */
export function* shoreHighlightSteps(data, hanLevel, riverLevel) {
  const positions=[], uv=[], brook=waterLevel(data, riverLevel, hanLevel), levels=wideLevels(data), owners=new Map(data.surface.water.map(item=>[item.id,item]));
  let along=0,row=0;
  for (const { a, b, id } of shoreline(data.surface.water, data.manifest.bounds)) {
    if(++row%40===0)yield;
    const owner=owners.get(id.slice(0,id.lastIndexOf(':',id.lastIndexOf(':')-1)));
    const level=hanLevel&&owner?.sourceId===hanRiver?hanLevel:owner&&(isWide(owner)||owner.level!==undefined)?levels(owner):brook;
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
    if(length<.45)continue;
    const n=[-dz/length,dx/length];
    const heights=[level(a[0],a[1])+.12,level(a[0]+dx,a[1]+dz)+.12];
    const start=(distance,shift)=>[a[0]+dx*distance+n[0]*shift,heights[distance],a[1]+dz*distance+n[1]*shift];
    const inner=1.4,outer=.12;
    const corners=[start(0,outer),start(1,outer),start(0,inner),start(1,inner)];
    const marks=[[along,0],[along+length,0],[along,1],[along+length,1]];
    for(const index of [0,2,1,1,2,3]){positions.push(...corners[index]);uv.push(...marks[index]);}
    along+=length;
  }
  yield;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const material=new THREE.ShaderMaterial({
    clipping:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    uniforms:{ elapsed:{value:0}, tint:{value:new THREE.Color('#a9bdad')} },
    vertexShader:`
      varying vec2 edge;
      #include <clipping_planes_pars_vertex>
      void main(){
        edge=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        #include <clipping_planes_vertex>
        gl_Position=projectionMatrix*mvPosition;
      }
    `,
    fragmentShader:`
      varying vec2 edge;
      #include <clipping_planes_pars_fragment>
      uniform float elapsed;
      uniform vec3 tint;
      void main(){
        #include <clipping_planes_fragment>
        float lace=sin(edge.x*.76-elapsed*1.22)*.53+sin(edge.x*2.47+elapsed*.73)*.47;
        float ribbon=1.-smoothstep(.11,.95,edge.y);
        float opacity=ribbon*(.08+.43*smoothstep(.08,.64,lace));
        gl_FragColor=vec4(tint,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new THREE.Mesh(geo,material);
  mesh.name='River shore';
  return {
    mesh,
    light(glow){material.uniforms.tint.value.copy(byDay).lerp(byLamps,glow);},
    tick(now){material.uniforms.elapsed.value=now;},
  };
}
