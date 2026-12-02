import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { makeRiverSurface } from '../terrain.js';
import { profiles } from '../lighting.js';

export function bankStrip(path, offsetA, offsetB, surfaceY, mat) {
  const verts=[], uv=[], indices=[];
  path.forEach(([x,z],index)=>{
    verts.push(x,surfaceY,z+offsetA,x,surfaceY,z+offsetB);
    uv.push(index/(path.length-1),0,index/(path.length-1),1);
    if(index>0){
      const a=index*2;indices.push(a-2,a-1,a,a-1,a+1,a);
    }
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return new THREE.Mesh(geo,mat);
}

export function makeWater(reflectScene) {
  const geometry=makeRiverSurface();
  geometry.rotateX(Math.PI/2);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius+=.18;
  const shader={
    name:'GyeonganRiver',
    uniforms:{
      tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()},color:{value:null},
      t:{value:0}, lightMix:{value:0}, sunDirection:{value:new THREE.Vector3()},
      skyTop:{value:new THREE.Color()}, skyHorizon:{value:new THREE.Color()}, bankTint:{value:new THREE.Color()},
      base:{value:new THREE.Color('#3c6771')},
      gleam:{value:new THREE.Color('#f5dcc2')}, dark:{value:new THREE.Color('#254455')},
    },
    vertexShader:`
      varying vec3 vPosition;
      varying vec4 projected;
      varying float bank;
      uniform mat4 textureMatrix;
      uniform float t;
      void main() {
        bank=uv.y;
        projected=textureMatrix*vec4(position,1.);
        vec4 world=modelMatrix*vec4(position,1.);
        float shore=smoothstep(0.,.17,min(bank,1.-bank));
        float flow=sin(world.x*.333+world.z*.211-t*.84);
        float crossflow=sin(world.x*.49-world.z*.44+t*.55);
        world.y+=shore*(flow*.115+crossflow*.052);
        vPosition=world.xyz;
        gl_Position=projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader:`
      uniform float t;
      uniform float lightMix;
      uniform vec3 sunDirection;
      uniform vec3 skyTop;
      uniform vec3 skyHorizon;
      uniform vec3 bankTint;
      uniform vec3 base;
      uniform vec3 gleam;
      uniform vec3 dark;
      uniform sampler2D tDiffuse;
      varying vec3 vPosition;
      varying vec4 projected;
      varying float bank;
      void main() {
        float x=vPosition.x;
        float z=vPosition.z;
        float phase=x*.47+z*.72-t*.54;
        float w1=sin(phase+sin(z*.29-x*.14)*1.45);
        float w2=sin(z*1.60-x*.74+t*.88+sin(x*.33)*1.9);
        float w3=sin(x*2.8+z*2.06-t*1.30);
        float w4=sin(x*4.0-z*4.52+t*1.65);
        float fine=1.-smoothstep(42.,145.,length(cameraPosition-vPosition));
        vec2 slope=vec2(w1*.035+w2*.028,w2*.044+w1*.022)+vec2(w3*.019,w4*.015)*fine;
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        vec3 view=normalize(cameraPosition-vPosition);
        float grazing=pow(1.-max(0.,dot(n,view)),2.);
        vec3 reflected=reflect(-view,n);
        float solar=max(0.,dot(reflected,sunDirection));
        float spec=pow(solar,160.)*1.2+pow(solar,37.)*.14;
        vec3 reflection;
        ${reflectScene?`
          vec2 reflectUV=projected.xy/projected.w;
          reflectUV=clamp(reflectUV+slope*(.11+grazing*.065),0.001,0.999);
          vec2 blur=vec2(.0009,.0015)*(1.+grazing);
          reflection=texture2D(tDiffuse,reflectUV).rgb*.70;
          reflection+=texture2D(tDiffuse,reflectUV+blur).rgb*.15;
          reflection+=texture2D(tDiffuse,reflectUV-blur).rgb*.15;
        `:`
          float up=max(reflected.y,0.);
          reflection=mix(skyHorizon,skyTop,smoothstep(.09,.95,up));
          reflection=mix(bankTint,reflection,smoothstep(.01,.22,up));
        `}
        float shore=min(bank,1.-bank);
        float glint=smoothstep(.74,.98,w1*.43+w2*.36+w3*.21);
        float edges=(1.-smoothstep(.005,.046,shore+sin(x*.58-t*.27)*.006))*glint;
        float flecks=smoothstep(.77,.98,w2*.39+w3*.38+w4*.23)*fine;
        float damp=1.-smoothstep(.0,.12,shore);
        vec3 color=mix(base,dark,.30+.49*lightMix);
        color*=1.-damp*.34;
        color=mix(color,reflection,.25+grazing*.58);
        color+=gleam*(spec+.135*edges+.009*glint+.018*flecks)*(1.-lightMix*.52);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  };
  const targets=profiles.water.reflectionTarget;
  const resolution=matchMedia('(max-width: 760px)').matches?targets.narrow:targets.wide;
  const water=reflectScene
    ? new Reflector(geometry,{shader,textureWidth:resolution,textureHeight:resolution,multisample:0,clipBias:.002})
    : new THREE.Mesh(geometry,new THREE.ShaderMaterial(shader));
  water.position.y=profiles.water.height;
  water.rotation.x=-Math.PI/2;
  return water;
}
