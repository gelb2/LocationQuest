import { addFinishedPlaces, livePlaces } from './live-places.js';
import { dayTimeNow, dayTimes } from './day-time.js';
import { loadMappedRing, loadMappedScene, withRing } from './load-scene.js';
import { addSpots, nextStep } from './next-step.js';
import { regionFor, regions } from './regions.js';
import { walkingNetwork, walkingRoute } from './walking-route.js';

function element(id) { return document.getElementById(id); }

function showCredit(foot) {
  const panel=document.createElement('details'), summary=document.createElement('summary');
  summary.textContent='지도 자료 출처';panel.append(summary);foot.append(panel);
  for (const [text,url] of [
    ['경기도 광주시 공간정보','https://www.data.go.kr/data/15120675/fileData.do'],
    ['광주시 도로경계선','https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y'],
    ['© OpenStreetMap 기여자 · ODbL','https://www.openstreetmap.org/copyright'],
    ['국토교통부 GIS건물통합정보 · CC BY','https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18'],
    ['소상공인시장진흥공단 상가정보','https://www.data.go.kr/data/15083033/fileData.do'],
    ['주변 건물 · Overture Maps','https://docs.overturemaps.org/attribution/'],
    ['토지 피복 · © ESA WorldCover 2021','https://esa-worldcover.org/en'],
    ['Copernicus GLO-30 출처','https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM'],
  ]) {
    const link=document.createElement('a');link.className='attribution';link.textContent=text;link.href=url;panel.append(link);
  }
  const notice=document.createElement('small');
  notice.className='geo-credit';
  notice.textContent='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved';
  panel.append(notice);
}

export function startMappedExplorer(configuration) {
  const host=element('scene'), overlay=element('overlay'), controls=document.querySelector('.tools');
  const status=element('walk-status'), stops=element('stops');
  const stageNote=document.querySelector('.stage-note');
  const heading=document.querySelector('.panel-head h2');
  const panel=document.querySelector('.panel-foot');
  const light=element('light'), detail=element('close-view'), station=element('follow');
  const buttons=[...document.querySelectorAll('.modes button')];
  let data, loaded, ringLoaded, renderer, selected=-1, mode, loading, generation=0, controller, stopButtons=[];
  let live, watch, network, goal, walked;
  const locate=element('locate');
  let time=Object.hasOwn(dayTimes,configuration.get('light'))?configuration.get('light'):dayTimeNow();
  const upcoming=nextStep(element('next'),heading);
  status.textContent='지도에서 장소를 누르세요.';
  stageNote.hidden=true;
  element('benchmark').hidden=true;
  overlay.querySelector('p').remove();
  panel.querySelector('p').remove();
  station.hidden=true;
  showCredit(panel);

  // The address names the region or a place in it. Without either, the current mission picks one.
  const asked=configuration.get('spot')?.split(',').map(Number);
  let region=regionFor(configuration.get('region'),asked&&{latitude:asked[0],longitude:asked[1]});
  showRegion();
  const settled=configuration.has('region')||asked?undefined:upcoming.then(step=>{
    region=regionFor(null,step.spot??step.spots?.[0]);
    showRegion();
  });

  function showRegion() {
    const list=document.createElement('select');
    list.setAttribute('aria-label','지도 구역');
    list.append(...regions.map(({id,title})=>new Option(title,id,false,id===region.id)));
    list.addEventListener('change',()=>location.assign('?'+new URLSearchParams({view:mode??loading??'3d',region:list.value})));
    document.querySelector('.stage-title h1').replaceChildren(list);
    document.querySelector('.stage').setAttribute('aria-label',region.title+' 게임 지도');
    document.title=region.title+' 게임 지도 · LocationQuest';
    heading.textContent=region.title;
  }

  async function sceneData() {
    await settled;
    loaded ??= loadMappedScene(import.meta.env.BASE_URL+'data/'+region.id+'/').catch(error=>{
      loaded=undefined;throw error;
    });
    return await loaded;
  }

  /** The surroundings of the region, or nothing if they cannot be read. The region shows without them. */
  function ringData(scene) {
    ringLoaded ??= loadMappedRing(import.meta.env.BASE_URL+'data/'+region.id+'/', scene).catch(() => null);
    return ringLoaded;
  }

  function printStops() {
    if (stopButtons.length) return;
    stopButtons=data.places.landmarks.map((place,index)=>{
      const button=document.createElement('button');
      button.type='button';button.className='stop';button.dataset.landmark=place.id;
      const icon=document.createElement('span');icon.className='node';icon.setAttribute('aria-hidden','true');
      const labels=document.createElement('span');labels.textContent=place.title;
      if(!place.source){
        const note=document.createElement('small');note.textContent=place.done?'다녀온 곳':'지금 받은 미션';labels.append(note);
      }
      button.append(icon,labels);stops.append(button);button.hidden=Boolean(place.live||place.unnamed);
      button.addEventListener('click',()=>select(index));return button;
    });
  }

  function select(index) {
    const place=data?.places.landmarks[index];
    if(!renderer||!place)return;
    selected=index;
    renderer.focus(place);
    if(!place.live&&goal!==place){goal=place;walked=undefined;}
    highlightSelected();
    guide();
  }

  function highlightSelected() {
    stopButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    const place=data.places.landmarks[selected];
    status.textContent=place.live?'내 위치를 표시합니다.':place.title+' 위치를 표시합니다.';
  }

  // Draws the walk from the current position to the place last chosen, or to the mission.
  function guide() {
    const from=live?.self.point, to=(goal??live?.mission)?.point;
    if(!renderer||!from||!to)return;
    if(!walked||Math.hypot(from[0]-walked.from[0],from[1]-walked.from[1])>8){
      network ??=walkingNetwork(data.mobility,data.street.crosswalks);
      walked={from:[...from],...walkingRoute(network,from,to)};
    }
    renderer.route(walked.points);
    const metres=Math.max(10,Math.round(walked.metres/10)*10);
    status.textContent=(goal??live.mission).title+'까지 약 '+metres.toLocaleString('ko-KR')+'m · 걸어서 '+Math.ceil(walked.metres/67)+'분';
    stageNote.textContent='횡단보도로 건너세요';
    stageNote.hidden=false;
  }

  function newOverlay(title, next){
    const heading=document.createElement('h2');heading.textContent=title;
    overlay.replaceChildren(heading);
    if(next){
      const retry=document.createElement('button');
      retry.type='button';retry.textContent='다시 열기';retry.dataset.mode=next;
      overlay.append(retry);
      fetch('/api/failures',{method:'POST',keepalive:true,body:'{"failures":["map_failed game-map"]}'}).catch(()=>{});
    }
    overlay.hidden=false;
  }

  function dispose(rendered) {
    try {
      rendered?.destroy();
    } catch (error) {
      console.error(error);
    }
  }

  async function choose(next) {
    if(!['2d','3d'].includes(next)||loading===next||(mode===next&&renderer))return;
    const ticket=++generation;
    controller?.abort();
    controller=new AbortController();
    const signal=controller.signal;
    dispose(renderer);renderer=null;mode=null;loading=next;
    controls.hidden=true;
    stopButtons.forEach(button=>button.disabled=true);
    buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
    newOverlay((next==='2d'?'2D':'3D')+' 지도 여는 중');
    const mount=document.createElement('div');mount.className='surface';
    host.replaceChildren(mount);
    let candidate;
    // The renderer arrives while the map data is still on its way.
    const opening=next==='2d'?import('../pixel-real/map.js'):import('../world-real/map.js');
    opening.catch(()=>{});
    try {
      data ??=await sceneData();
      if(!live){
        const step=await upcoming, {spot}=step;
        if(spot&&!configuration.has('spot')){configuration.set('spot',spot.latitude+','+spot.longitude);configuration.set('name',step.title);}
        live=livePlaces(data,configuration);
        addSpots(data,step);
        await addFinishedPlaces(data);
      }
      if(signal.aborted)return;
      const module=await opening;
      if(signal.aborted)return;
      // The 2D map draws everything at once, so it waits for the surroundings. The 3D map adds them after it opens.
      candidate=await (next==='2d' ? module.makePixelScene(mount,withRing(data,await ringData(data) ?? {}),select,signal) : module.makeMappedWorld(mount,data,select,signal,time,ringData(data)));
      if(signal.aborted){dispose(candidate);return;}
      candidate.light(time);
      if (selected >= 0) candidate.focus(data.places.landmarks[selected]);
      printStops();
      renderer=candidate;loading=null;mode=next;
      if(selected>=0)highlightSelected();
      else if(live.mission){
        select(data.places.landmarks.indexOf(live.mission));
        renderer.detailView();
      }
      guide();
      controls.hidden=false;detail.hidden=false;
      stopButtons.forEach(button=>button.disabled=false);
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===next)));
      host.dataset.revision=data.manifest.revision;
      host.dataset.mode=next;
      overlay.hidden=true;
      mount.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        if(ticket!==generation)return;
        renderer=null;mode=null;controls.hidden=true;
        dispose(candidate);stopButtons.forEach(button=>button.disabled=true);
        buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
        newOverlay('3D 지도가 중단됐습니다.',next);
      },{capture:true,once:true});
    }catch(error){
      if(signal.aborted)return;
      renderer=null;mode=null;loading=null;
      dispose(candidate);
      delete host.dataset.mode;
      newOverlay('지도 자료를 열 수 없습니다.',next);
      console.error(error);
    }
  }

  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-mode]');
    if(button)choose(button.dataset.mode);
  });
  element('zoom-in').addEventListener('click',()=>renderer?.zoom(1.2));
  element('zoom-out').addEventListener('click',()=>renderer?.zoom(1/1.2));
  element('reset').addEventListener('click',()=>renderer?.reset());
  detail.addEventListener('click',()=>renderer?.detailView());
  locate.addEventListener('click',()=>{
    if(!navigator.geolocation){status.textContent='이 브라우저에서는 위치를 볼 수 없습니다.';return;}
    status.textContent='내 위치를 찾는 중입니다.';
    if(watch!==undefined)navigator.geolocation.clearWatch(watch);
    let first=true;
    watch=navigator.geolocation.watchPosition(({coords})=>{
      if(!live?.locate(coords)){status.textContent='지금 위치는 이 지도 밖입니다.';return;}
      if(first)select(data.places.landmarks.indexOf(live.self));
      else{renderer?.refresh();guide();}
      first=false;
      locate.setAttribute('aria-pressed','true');
    },()=>{status.textContent='위치 권한을 허용하면 내 위치가 표시됩니다.';locate.setAttribute('aria-pressed','false');},
    {enableHighAccuracy:true,maximumAge:5000,timeout:20000});
  });
  const times=Object.keys(dayTimes), nextTime=()=>times[(times.indexOf(time)+1)%times.length];
  function nameTime() {
    light.textContent=dayTimes[nextTime()];
    light.setAttribute('aria-label','지금은 '+dayTimes[time]+' 풍경입니다. '+dayTimes[nextTime()]+' 풍경으로 바꾸기');
  }
  light.removeAttribute('aria-pressed');
  nameTime();
  light.addEventListener('click',()=>{
    time=nextTime();
    nameTime();
    renderer?.light(time);
  });
  const first=configuration.get('view');
  if(first==='2d'||first==='3d')choose(first);
}
