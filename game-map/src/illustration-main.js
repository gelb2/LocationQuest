import { mapCredit, points, routeEnd, routeLengths, routePosition } from './layout.js';
import { runFrames } from './mapped/frame-loop.js';

const host=document.getElementById('scene');
const overlay=document.getElementById('overlay');
const controls=document.querySelector('.tools');
const followButton=document.getElementById('follow');
const lightButton=document.getElementById('light');
const detailButton=document.getElementById('close-view');
const benchmark=document.getElementById('benchmark');
const status=document.getElementById('walk-status');
const stops=document.getElementById('stops');
const state={renderer:null, mode:null, loading:null, current:0, target:0, selected:0, follow:false, dusk:false};
let generation=0;
const stopButtons=points.map((point,index)=>{
  const button=document.createElement('button');
  button.className='stop';button.type='button';button.disabled=true;
  button.setAttribute('aria-pressed',String(index===0));
  const mark=document.createElement('span');mark.className='node';mark.setAttribute('aria-hidden','true');
  const labels=document.createElement('span');labels.textContent=point.title;
  const note=document.createElement('small');note.textContent=point.note;labels.append(note);
  button.append(mark,labels);stops.append(button);
  button.addEventListener('click',()=>select(index));return button;
});
const osm=document.createElement('a');
osm.href=mapCredit;osm.textContent='© OpenStreetMap 기여자';osm.className='attribution';
document.querySelector('.panel-foot').append(osm);

function select(index) {
  if(!state.renderer)return;
  state.selected=index;state.target=routeLengths[points[index].at];
  stopButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(index===i)));
  status.textContent=state.current===state.target?points[index].title+'에 있습니다.':points[index].title+'까지 이동 중';
}
function releaseFollow() {
  state.follow=false;followButton.setAttribute('aria-pressed','false');
}
function showFailure(mode,message) {
  const title=document.createElement('h2');title.textContent=message;
  const retry=document.createElement('button');retry.type='button';retry.textContent='다시 열기';
  retry.dataset.mode=mode;
  overlay.replaceChildren(title,retry);overlay.hidden=false;
}
async function choose(mode) {
  if(mode===state.mode && state.renderer){overlay.hidden=true;return;}
  if(mode===state.loading)return;
  const ticket=++generation;
  state.renderer?.destroy();state.renderer=null;state.mode=null;state.loading=mode;
  controls.hidden=true;followButton.hidden=true;stopButtons.forEach(button=>button.disabled=true);
  document.querySelectorAll('.modes button').forEach(button=>button.setAttribute('aria-pressed','false'));
  const label=document.createElement('h2');label.textContent=(mode==='2d'?'2D':'3D')+' 환경 여는 중';
  benchmark.textContent='지도를 불러옵니다.';
  overlay.hidden=false;overlay.replaceChildren(label);
  const stage=document.createElement('div');stage.className='surface';host.replaceChildren(stage);
  let renderer;
  try {
    renderer=mode==='2d'
      ? (await import('./pixel-map.js')).makePixelMap(stage,select,releaseFollow)
      : await (await import('./world-3d.js')).makeWorld3D(stage,select,releaseFollow);
    if(ticket!==generation){renderer.destroy();return;}
    renderer.light(state.dusk);
    state.renderer=renderer;state.mode=mode;state.loading=null;
    detailButton.hidden=!renderer.detailView;
    stage.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      if(ticket!==generation)return;
      renderer.destroy();
      state.renderer=null;state.mode=null;
      controls.hidden=true;followButton.hidden=true;
      stopButtons.forEach(button=>button.disabled=true);
      document.querySelector('[data-mode="'+mode+'"]').setAttribute('aria-pressed','false');
      showFailure(mode,'3D 지도가 중단됐습니다.');
    },{capture:true,once:true});
    overlay.hidden=true;controls.hidden=false;followButton.hidden=false;
    stopButtons.forEach(button=>button.disabled=false);
    document.querySelectorAll('.modes button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===mode)));
    benchmark.textContent=mode==='2d'?'2D · 픽셀 지도':'3D · 수면과 교량';
  } catch(error) {
    if(ticket!==generation)return;
    showFailure(mode,typeof error?.message==='string'&&error.message.includes('열 수')?error.message:'지도 환경을 열 수 없습니다.');
    state.renderer=null;state.mode=null;state.loading=null;
    renderer?.destroy();
    console.error(error);
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-mode]');
  if(button)choose(button.dataset.mode);
});
document.getElementById('zoom-in').addEventListener('click',()=>state.renderer?.zoom(1.16));
document.getElementById('zoom-out').addEventListener('click',()=>state.renderer?.zoom(1/1.16));
document.getElementById('reset').addEventListener('click',()=>{
  releaseFollow();state.renderer?.reset();
});
detailButton.addEventListener('click',()=>{
  releaseFollow();state.renderer?.detailView?.();
});
lightButton.addEventListener('click',()=>{
  state.dusk=!state.dusk;state.renderer?.light(state.dusk);
  lightButton.setAttribute('aria-pressed',String(state.dusk));
  lightButton.textContent=state.dusk?'낮':'저녁';
});
followButton.addEventListener('click',()=>{
  state.follow=!state.follow;followButton.setAttribute('aria-pressed',String(state.follow));
});
const compactMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
let last=0;
function frame(now) {
  const dt=last?Math.min(.05,(now-last)/1000):0;
  last=now;
  if(state.renderer){
    const gap=state.target-state.current;
    const step=dt*37;
    if(gap && (compactMotion || Math.abs(gap)<=step)){
      state.current=state.target;
      status.textContent=points[state.selected].title+'에 도착했습니다.';
    }else if(gap){
      state.current=Math.min(routeEnd,Math.max(0,state.current+Math.sign(gap)*step));
    }
    state.renderer.update(routePosition(state.current),state.selected,state.follow);
    state.renderer.frame(dt);
  }
}
runFrames(frame);

const requestedMode=new URLSearchParams(location.search).get('view');
if(requestedMode==='2d'||requestedMode==='3d')choose(requestedMode);
