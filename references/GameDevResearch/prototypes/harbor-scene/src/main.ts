import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initialState, step } from './simulation.ts';
import './style.css';

const host = document.querySelector<HTMLDivElement>('#viewport')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;
const auto = document.querySelector<HTMLButtonElement>('#auto')!;
const pause = document.querySelector<HTMLButtonElement>('#pause')!;
let state = initialState();
try {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); host.append(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9c7c9');
  scene.fog = new THREE.Fog('#a9c7c9', 40, 100);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 150); camera.position.set(22, 20, -25);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping=true; controls.maxPolarAngle=Math.PI/2.15; controls.maxDistance=70; controls.minDistance=8;
  scene.add(new THREE.HemisphereLight('#e9f4ff', '#233d30', 2.4));
  const sun = new THREE.DirectionalLight('#fff2d0', 3); sun.position.set(10,25,-10); scene.add(sun);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(180,180,100,100),new THREE.MeshStandardMaterial({color:'#347e8b',roughness:0.38,metalness:0.25}));
  water.rotation.x=-Math.PI/2; scene.add(water);
  const boat = new THREE.Group(); scene.add(boat);
  function box(w:number,h:number,d:number,color:string,x:number,y:number,z:number,parent:THREE.Object3D) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:0.72}));mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  new GLTFLoader().load(new URL('./assets/boat.glb', import.meta.url).href, gltf=>{
    boat.add(gltf.scene);host.dataset.asset='loaded';
  }, undefined, error=>{host.dataset.asset='error';console.error(error);});
  for(let i=0;i<9;i++){box(3,0.6,2.2,'#78614b',-17,0.65,i*3-12,scene);box(0.25,2,0.25,'#5c4d3b',-18.3,0.2,i*3-12,scene);}
  for(let i=0;i<11;i++){const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(2+(i%3),0),new THREE.MeshStandardMaterial({color:'#626e5d'}));rock.position.set(29+Math.sin(i)*3,0,i*6-30);scene.add(rock);}
  const keys = new Set<string>();
  addEventListener('keydown', e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){e.preventDefault();keys.add(e.code);}});
  addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear());
  auto.onclick=()=>{state.auto=!state.auto;};pause.onclick=()=>{state.paused=!state.paused;};document.querySelector<HTMLButtonElement>('#reset')!.onclick=()=>{state=initialState();keys.clear();};
  function resize(){renderer.setSize(host.clientWidth,host.clientHeight);camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
  let last=performance.now(),frames=0;
  function frame(now:number){
    const dt=(now-last)/1000;last=now;
    step(state,dt,Number(keys.has('ArrowLeft')||keys.has('KeyA'))-Number(keys.has('ArrowRight')||keys.has('KeyD')),Number(keys.has('ArrowUp')||keys.has('KeyW'))-Number(keys.has('ArrowDown')||keys.has('KeyS')));
    boat.position.set(state.x,Math.sin(state.time*1.7)*0.15,state.z);boat.rotation.set(Math.sin(state.time)*0.035,state.heading,Math.sin(state.time*1.3)*0.06);
    const pos=water.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,Math.sin(pos.getX(i)*0.25+state.time)*0.12+Math.cos(pos.getY(i)*0.3+state.time)*0.08);
    pos.needsUpdate=true;water.geometry.computeVertexNormals();controls.update();renderer.render(scene,camera);
    auto.textContent=state.auto?'자동항해 끄기':'자동항해 켜기';pause.textContent=state.paused?'재개':'정지';
    status.textContent=`${state.paused?'정지':state.auto?'자동항해':'수동 조타'} · 속도 ${state.speed.toFixed(1)}`;
    host.dataset.ready='true';host.dataset.frames=String(++frames);requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch(error) {status.textContent='3D 장면을 시작하지 못했습니다. WebGL을 지원하는 브라우저에서 다시 여세요.';host.dataset.ready='error';console.error(error);}
