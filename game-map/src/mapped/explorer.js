import { mountModeFade } from './mode-fade.js';
import { modeHistory } from './mode-history.js';
import { watchRelease } from './new-release.js';
import { whileLoading } from '../battle/loading.js';
import { mapPacks, mapShelf } from './map-shelf.js';
import { fetchAgain } from '../../../game-mode/src/fetch-again.js';
import { readyOperation } from '../battle/operation-ready.js';
import { centerOf, mapModeAddress, readCenter, regionAddress } from './mode-address.js';
import { dropBattle, keepBattle } from './kept-battle.js';
import { oneMode, preparationGuard, reopensFor, reopensFor2d, wake } from './one-mode.js';
import { GraphicsLost, cameClosed, leaveClosed, lostAtStart, mayReopen, openFailure, reloadInFront, reopened, shouldReload, tellFailure } from './open-failure.js';
import { coverLoading, firstScreen } from '../boot.js';
import { mountExploreChrome } from './explore-chrome.js';
import { openingLight, withClock } from './flight-clock.js';
import { addFinishedPlaces, livePlaces } from './live-places.js';
import { myLocation } from './my-location.js';
import { dayTimes } from './day-time.js';
import { clockFor, dayTimeOf } from '../sun-path.js';
import { openLanguage, placeName, say } from '../battle/copy/index.js';
import { icon } from '../battle/icons.js';
import { mountTimeline } from './timeline.js';
import { loadMappedRing, loadMappedScene, loadRegionPlaces, withRing } from './load-scene.js';
import { loadTileAreas, loadTileIndex } from './load-tiles.js';
import { areaNamer, tileFrame } from './tile-index.js';
import { addSpots, nextStep } from './next-step.js';
import { regionFor } from './regions.js';
import { regionList } from './region-list.js';
import { regionMoves } from './region-moves.js';
import { cityFor, regionViews } from './city.js';
import { reachesOnFoot, walkingNetwork, walkingRoute } from './walking-route.js';

function element(id) { return document.getElementById(id); }

// Sources a city's map is drawn from besides those every city shares.
const ownCredits = {
  gwangju: [
    ['경기도 광주시 공간정보','https://www.data.go.kr/data/15120675/fileData.do'],
    ['광주시 도로경계선','https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y'],
  ],
  seoul: [],
};

function showCredit(foot, city) {
  const panel=document.createElement('details'), summary=document.createElement('summary');
  summary.textContent='지도 자료 출처';panel.append(summary);foot.append(panel);
  for (const [text,url] of [
    ...ownCredits[city.id]??[],
    ['© OpenStreetMap 기여자 · ODbL','https://www.openstreetmap.org/copyright'],
    ['국토교통부 GIS건물통합정보 · CC BY','https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18'],
    ['소상공인시장진흥공단 상가정보','https://www.data.go.kr/data/15083033/fileData.do'],
    ['행정동 경계 · 통계청 SGIS · vuski/admdongkor · CC BY 4.0','https://github.com/vuski/admdongkor'],
    ...city.id==='gwangju'?[['주변 건물 · Overture Maps','https://docs.overturemaps.org/attribution/']]:[],
    ['토지 피복 · © ESA WorldCover 2021','https://esa-worldcover.org/en'],
    ['Copernicus GLO-30 출처','https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM'],
  ]) {
    const link=document.createElement('a');link.className='attribution';link.textContent=text;link.href=url;panel.append(link);
  }
  const notice=document.createElement('small');
  notice.className='geo-credit';
  notice.textContent='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved';
  panel.append(notice);
  // Every source with its license, and the software, on the game's licenses page.
  const all=document.createElement('a');all.className='attribution';all.textContent='오픈소스·지도 자료 라이선스';all.href='/licenses';panel.append(all);
  // The sources the building factory read (tools/factory/sources/registry.json), written to credits.json by tools/factory/mapuse/credits.mjs.
  return list=>{for(const text of list){const link=document.createElement('a');link.className='attribution';link.textContent=text;link.href='/licenses';all.before(link);}};
}

export function startMappedExplorer(configuration, boot, cover) {
  const board=configuration.getAll('view').includes('board');
  if(board){
    configuration.set('city','seoul');
    configuration.delete('tiles');
    configuration.set('region','namsan');
    configuration.set('view','board');
    history.replaceState(null,'','?'+configuration);
  }
  const host=element('scene'), overlay=element('overlay'), controls=document.querySelector('.tools');
  const status=element('walk-status'), stops=element('stops');
  const stageNote=document.querySelector('.stage-note');
  const heading=document.querySelector('.panel-head h2');
  const panel=document.querySelector('.panel-foot');
  const light=element('light'), detail=element('close-view'), station=element('follow');
  const buttons=[...document.querySelectorAll('.modes button')];
  const stage=document.querySelector('.stage'), trail=element('place-panel');
  const chrome=!board&&window.top===window&&!configuration.has('still')&&configuration.get('scene')!=='illustration'
    ? mountExploreChrome(stage,trail) : undefined;
  const switcher=element('mode-switch');
  const fade=chrome&&mountModeFade();
  const apart=Boolean(chrome)&&oneMode();
  let tabStore;
  try{tabStore=window.sessionStorage;}catch{/* 저장을 거부하면 표시 없이 연다. */}
  const guard=preparationGuard(tabStore,window);
  let switching=false, staging, planning=false, bootOpening, previousView, parked, modulesReady, flatSoon=false, preparedOperation;
  const shelf=mapShelf();

  // 배경 소리는 첫 손짓에 켜진다. 그때 스크립트를 받거나 소리를 만들지 않게 로딩에서 끝낸다.
  const receiveAmbience=()=>import('../sound/ambience-synth.js').then(module=>module.prepareAmbience());

  async function prepareEntry(scene, signal) {
    if(!scene.flyingOver)throw new Error('서울 첫 비행을 시작하지 못했습니다.');
    const operation=import('../battle/operation.js').then(({prepareOperation,prepareOperationScreen})=>{
      if(!preparedOperation||preparedOperation.signal.aborted)return prepareOperation({index:tileIndex,city,base,signal});
      prepareOperationScreen(preparedOperation,city);
      return preparedOperation;
    });
    const [prepared]=await Promise.all([operation,scene.prepareFlightEntry(boot.phase,operation),
      receiveAmbience()]);
    signal.throwIfAborted();
    preparedOperation=prepared;
    modulesReady=Promise.resolve();
  }
  // 첫 화면으로 들어온 페이지에는 로딩 막의 원본이 따로 없어 첫 화면을 다시 덮는다.
  const loadingCover=()=>boot?boot.cover():coverLoading(true,true);
  const exploreName=()=>city.id==='seoul'?'서울 탐색':'광주 탐색';
  const nameSwitcher=()=>{
    if(!battle){switcher.removeAttribute('aria-label');switcher.textContent='ARGOS 투입';return;}
    // 휴대폰과 태블릿의 전투에서는 그림을, 데스크톱에서는 글자를 보인다.
    const name=document.createElement('span');
    name.textContent=say(exploreName());
    switcher.setAttribute('aria-label',name.textContent);
    switcher.innerHTML=icon('explore');
    switcher.append(name);
  };
  addEventListener('lq:language',nameSwitcher);
  if(chrome){
    trail.querySelector('.place-close').hidden=false;
    switcher.hidden=false;
    switcher.onclick=async()=>{
      if(!battle)return city.id==='seoul'?planBattle():changeMode(true);
      if(switching||loading)return;
      // 작전을 그만두면 결산 판에서 고른 뒤에 나간다.
      const leave=renderer?.abortSortie?.();
      if(leave&&!await leave)return;
      if(battle)changeMode(false);
    };
    addEventListener('lq:argos-resortie',async({detail})=>{
      if(!battle||switching||loading)return;
      switching=true;
      const cover=loadingCover();
      try{await renderer.resortie(detail.operation);}
      catch(error){console.error(error);}
      finally{cover?.close();switching=false;visits.resume();}
    });
  }
  let battleBroken=false, outdated=false;
  // 켜 둔 사이 새 판이 나오면 첫 화면은 바로 새로 연다. 탐색과 전투는 하던 것을 끊지 않고 다음에 모드를 바꿀 때 새로 연다.
  if(chrome)watchRelease(()=>{
    outdated=true;
    if(boot?.looking&&!boot.loading&&!planning&&!switching)reloadInFront();
  });
  let data, loaded, ringLoaded, renderer, selected=-1, mode, loading, generation=0, controller, stopButtons=[];
  const visits=modeHistory(()=>switching||planning||loading==='3d',restoreAddress,error=>console.error(error));
  const battleCheckpoint=()=>{
    const start=battle&&chrome&&!switching&&!loading?renderer?.recoveryStart:undefined;
    return start?.navigation&&{clock,start,region:opened,there:coords(start.at)};
  };
  // 앱을 내리면 브라우저가 알리지 않고 닫을 때가 있다. 내리는 순간과 전투 중 15초마다 자리를 남긴다.
  const keep=left=>keepBattle(window,battleCheckpoint(),history.state?.argosOperation,left);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keep();});
  setInterval(()=>{if(!document.hidden)keep();},15000);
  window.addEventListener('pagehide',event=>{
    if(!history.state?.mapRecovery)keep(!document.hidden);
    if(event.persisted)return;
    if(battle&&renderer&&!history.state?.mapRecovery&&history.state?.argosOperation){
      const checkpoint=battleCheckpoint();
      if(checkpoint)history.replaceState({...history.state,argosCheckpoint:checkpoint},'');
    }
    generation++;
    controller?.abort();
    parked?.controller?.abort();
    previousView?.controller?.abort();
  });
  // The 3D map shows the whole city as tiles; it reads only the places of a region. The 2D map draws one region.
  let lite, tileIndex, opened, areas, kept;
  // 3D 조각 지도의 좌표는 처음 연 구역의 원점에서 잰다. 다른 구역으로 옮겨도 그대로다.
  const origins=new Map();
  // The city the address names (geodata/cities.json): its files lie under its own path, and it has its own regions.
  // 전투(battle=)는 두 도시의 3D 조각 지도에서 켠다. 광주는 시작 자리가 있는 구역을, 서울은 주소의 구역을 연다. 서울에서 구역을 적지 않으면 종로·광화문이다.
  let battle=configuration.has('battle')&&!board;
  if(battle&&cityFor(configuration).id==='gwangju'&&!configuration.has('at'))configuration.set('region','gyeongan');
  else if(battle&&!cityFor(configuration).regions.some(({id})=>id===configuration.get('region')))configuration.set('region','jongno');
  const city=cityFor(configuration), base=import.meta.env.BASE_URL+city.path, regions=city.regions;
  // 받지 못한 목록은 기억하지 않고 다음에 쓸 때 다시 받는다.
  let indexing;
  const loadIndex=()=>indexing??=loadTileIndex(base).catch(error=>{indexing=undefined;throw error;});
  const indexed=()=>loadIndex().catch(error=>{console.error(error);return null;});
  indexed();
  let live, network, goal, walked;
  const locate=element('locate');
  const { clock: firstClock, named }=openingLight(configuration), still=configuration.get('still')==='1';
  const recovery=history.state?.mapRecovery??(battle?history.state?.argosCheckpoint:undefined);
  let clock=recovery?.clock??firstClock;
  let time=named??dayTimeOf(clock);
  const sun=view=>view==='2d'||(still&&named)?time:clock;
  // The 3D map carries the bar of the day, and the bar takes the place of the light button. A place still and a map inside another page have none.
  const bar=still||window.top!==window?undefined:mountTimeline(document.querySelector('.stage'),{battle,clock,change(next){
    clock=next;
    renderer?.flow?.(sun(mode));
    nameSoon();
  }});
  const upcoming=nextStep(element('next'),element('next-course'));
  if(chrome){
    status.textContent='';
    upcoming.then(step=>{
      if(!step.href || (!step.active&&!step.spot&&step.label!=='다음 미션 보기'&&!configuration.has('run')))return;
      const action=element('course-now');
      action.href=step.href;
      action.textContent=step.title ? step.title+' · '+step.label : step.label;
      action.hidden=false;
    });
  }else status.textContent='지도에서 장소를 누르세요.';
  stageNote.hidden=true;
  element('benchmark').hidden=true;
  overlay.querySelector('p').remove();
  panel.querySelector('p').remove();
  station.hidden=true;
  const addCredits=showCredit(panel,city);
  if(city.id==='seoul')fetch(import.meta.env.BASE_URL+city.path+'credits.json').then(r=>r.ok?r.json():[],()=>[]).then(list=>Array.isArray(list)&&addCredits(list.filter(x=>typeof x==='string'))).catch(()=>{});

  // The address names the region or a place in it. Without either, the current mission picks one.
  // `at` opens the map of tiles from above over a point, as a course page does for a course past the regions; `spot` comes down to a place.
  const asked=readCenter(configuration.get('spot')), over=recovery?.there??readCenter(configuration.get('at'));
  const near=asked??over;
  let region=regionFor(configuration.get('region'),near&&{latitude:near[0],longitude:near[1]},regions);
  // Seoul lists its well-known places and its districts apart; the list opens on the one that holds the region.
  const views=regionViews(city);
  let listed=views.find(view=>view.regions.includes(region)), areaNow;
  showRegion();
  // The mission picks the region only in the city it lies in.
  const inCity=spot=>{const [west,south,east,north]=city.bbox;return spot&&spot.longitude>west&&spot.longitude<east&&spot.latitude>south&&spot.latitude<north;};
  const settled=configuration.has('region')||near?undefined:upcoming.then(step=>{
    const spot=step.spot??step.spots?.[0];
    if(!inCity(spot))return;
    region=regionFor(null,spot,regions);
    listed=views.find(view=>view.regions.includes(region));
    showRegion();
  });

  function showRegion() {
    // On the map of tiles a region is a shortcut to its neighbourhood. The 2D map opens it anew.
    // The address keeps the course the map was opened from (`run`) and the light; only the view, the region and the place change.
    const list=regionList(listed.regions,region.id,chosen=>{
      if(renderer?.tiled&&!board)return moveRegion(chosen);
      if(chosen===region.id)return;
      const address=new URLSearchParams(regionAddress(location.search,chosen));
      address.set('view',mode??loading??'3d');
      location.assign('?'+address);
    });
    if(chrome){
      const before=chrome.picker.querySelector('.region-list');
      if(before)before.replaceWith(list);
      else chrome.picker.append(list);
      chrome.name.textContent=region.title;
    }else document.querySelector('.stage-title h1').replaceChildren(list);
    if(!listed.regions.includes(region)){list.call(region.title);showArea(region.title);}
    showViews();
    document.querySelector('.stage').setAttribute('aria-label',region.title+' 게임 지도');
    document.title=region.title+' 게임 지도 · LocationQuest';
    heading.textContent=region.title;
    // 배경음이 이 이름으로 물소리와 거리 소리를 고른다(sound/ambience.js).
    host.dataset.region=region.id;
  }

  /** The keys under the title that choose which list the title opens. Pressing one opens that list; the map stays where it is until a region is picked. */
  function showViews() {
    if(views.length<2)return;
    const title=chrome?.picker??document.querySelector('.stage-title');
    let keys=title.querySelector('.region-views');
    if(!keys){
      keys=document.createElement('div');keys.className='region-views';keys.setAttribute('role','group');keys.setAttribute('aria-label','구역 목록');
      keys.append(...views.map(view=>{
        const key=document.createElement('button');
        key.type='button';key.textContent=view.title;key.dataset.view=view.id;
        key.addEventListener('click',()=>{
          const name=areaNow;
          listed=view;showRegion();
          if(name)showArea(name);
          const list=title.querySelector('.region-list');
          list.focus();list.open(true);
        });
        return key;
      }));
      title.append(keys);
    }
    for(const key of keys.children)key.setAttribute('aria-pressed',String(key.dataset.view===listed.id));
  }

  /** On the map of tiles the title names the neighbourhood under the camera. The list still opens on the regions,
   * and the region whose places are listed stays as it was. */
  function showArea(name) {
    if(chrome){if(chrome.name.textContent!==name)chrome.name.textContent=name;return;}
    areaNow=name;
    document.querySelector('.stage-title .region-list')?.call(name);
  }

  /** Looks twice a second where the camera of the map of tiles points and names that neighbourhood in the title. */
  function watchArea(rendered,signal) {
    areas??=loadTileAreas(base);
    let named;
    const look=()=>{
      if(renderer!==rendered||!named)return;
      const name=named(...rendered.looking())||city.title+' 밖';
      if(chrome||areaNow!==name)showArea(name);
    };
    areas.then(found=>{
      if(!found||signal.aborted)return;
      named=areaNamer(found,tileFrame(tileIndex,opened));
      look();
    });
    const timer=setInterval(look,500);
    signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  }

  async function sceneData() {
    await settled;
    const id=region.id;
    if(loaded?.id!==id){
      const promise=loadMappedScene(base+'data/'+id+'/').catch(error=>{
        if(loaded?.promise===promise)loaded=undefined;
        throw error;
      });
      loaded={id,promise};
    }
    return loaded.promise;
  }

  /** 상태 줄에 고른 언어로 적는다. 전투를 준비하지 않은 지도는 고른 언어를 아직 받지 않아, 받은 뒤에 한 번 더 적는다. */
  function tellTongue(line, values = () => undefined) {
    const tell=()=>{status.textContent=say(line,values());return status.textContent;}, told=tell();
    openLanguage().then(()=>{if(status.textContent===told)tell();});
  }

  /** The places of a region for the map of tiles, and its frame. */
  async function placesData(id) {
    await settled;
    lite ??= {};
    lite[id] ??= loadRegionPlaces(base+'data/'+id+'/').catch(error=>{
      delete lite[id];throw error;
    });
    // The map adds the participant's own places to the list it gets; the kept copy stays as it arrived, or a view opened again would add them twice.
    const found=await lite[id];
    return {...found,places:{...found.places,landmarks:[...found.places.landmarks]}};
  }

  /** Shows another region's neighbourhood on the map of tiles, without opening the map again. */
  const moveRegion=regionMoves({
    async load(id){const ticket=generation;return {found:await placesData(id),ticket};},
    show(id,{found,ticket}){if(ticket===generation&&renderer?.tiled)showMoved(regions.find(item=>item.id===id),found);},
    failed(id,error){
      console.error(error);
      // 목록에는 고른 이름이 먼저 적힌다. 지도가 있는 구역으로 되돌린다.
      showRegion();
      const {title}=regions.find(item=>item.id===id);
      tellTongue('{NAME} 지도 자료를 받지 못해 옮기지 못했습니다. 목록에서 다시 고르세요.',()=>({NAME:placeName(title)}));
      chrome?.open(true);
    },
  });
  function showMoved(next, found) {
    const {id}=next;
    const [dx,dz]=tileFrame(tileIndex,opened).shift(id), moved=place=>place.point?{...place,point:[place.point[0]+dx,place.point[1]+dz]}:place;
    const kept=data.places.landmarks.filter(place=>place.live||place.id==='mission'||place.done);
    region=next;
    data={...found,places:{...found.places,landmarks:[...kept,...found.places.landmarks.map(moved)]}};
    const [west,north,east,south]=found.manifest.focus??found.manifest.bounds;
    renderer.moveTo(data.places.landmarks,[(west+east)/2+dx,(north+south)/2+dz],true);
    selected=-1;goal=undefined;walked=undefined;network=undefined;loaded=undefined;ringLoaded=undefined;
    stageNote.hidden=true;
    stops.replaceChildren();stopButtons=[];printStops();
    showRegion();
    history.replaceState(null,'',regionAddress(location.search,id));
    // 받침이 있는 이름 뒤에는 '으로'를 붙인다. ㄹ 받침은 '로'다.
    const last=next.title.charCodeAt(next.title.length-1)-0xac00, tail=last>=0&&last<11172&&last%28&&last%28!==8?'으로':'로';
    status.textContent=next.title+tail+' 옮겼습니다.';
  }

  /** The surroundings of the region, or nothing if they cannot be read. The region shows without them. */
  function ringData(scene) {
    ringLoaded ??= loadMappedRing(base+'data/'+region.id+'/', scene).catch(() => null);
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

  function select(index, reveal = true) {
    const place=data?.places.landmarks[index];
    if(!renderer||!place)return;
    selected=index;
    if(reveal)chrome?.open(true);
    renderer.focus(place);
    if(!place.live&&goal!==place){goal=place;walked=undefined;}
    highlightSelected();
    guide();
  }

  function highlightSelected() {
    stopButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===selected)));
    const place=data.places.landmarks[selected];
    if(place.live)tellTongue('내 위치를 표시합니다.');
    else status.textContent=place.title+' 위치를 표시합니다.';
  }

  // Draws the walk from the current position to the place last chosen, or to the mission.
  async function guide() {
    const rendered=renderer, viewData=data, destination=goal??live?.mission;
    const from=live?.self.point, to=destination?.point;
    if(!rendered||!from||!to)return;
    if(region.id===opened&&!reachesOnFoot(viewData,destination)){
      rendered.route();stageNote.hidden=true;return;
    }
    if(!walked||Math.hypot(from[0]-walked.from[0],from[1]-walked.from[1])>8){
      // The regional walking network uses the same origin as the tiles only in the opening region.
      if(viewData.lite&&region.id!==opened)return;
      if(!network){
        const streets=viewData.lite?await sceneData().catch(()=>null):viewData;
        if(!streets||renderer!==rendered||data!==viewData||live.self.point!==from||(goal??live.mission)!==destination)return;
        network ??=walkingNetwork(streets.mobility,streets.street.crosswalks);
      }
      const found=walkingRoute(network,from,to);
      if(!found)return;
      walked={from:[...from],...found};
    }
    renderer.route(walked.points);
    const metres=Math.max(10,Math.round(walked.metres/10)*10);
    status.textContent=destination.title+'까지 약 '+metres.toLocaleString('ko-KR')+'m · 걸어서 '+Math.ceil(walked.metres/67)+'분';
    stageNote.textContent='횡단보도로 건너세요';
    stageNote.hidden=false;
  }

  function newOverlay(title, next, { action, reload } = {}){
    const heading=document.createElement('h2');heading.textContent=title;
    overlay.replaceChildren(heading);
    if(action){const text=document.createElement('p');text.textContent=action;overlay.append(text);}
    if(next){
      const retry=document.createElement('button');
      retry.type='button';retry.textContent='다시 열기';
      // 전투는 실패한 파일과 모듈을 이 페이지가 기억할 때가 있어 늘 새로 연다.
      if(reload||battle)retry.onclick=()=>location.reload();
      else retry.dataset.mode=next;
      overlay.append(retry);
      tellFailure('map_failed');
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

  async function choose(next, keep = false, there) {
    if(!['2d','3d'].includes(next)||loading===next||(!keep&&mode===next&&renderer))return;
    if(next==='2d'&&reopensFor2d({touch:apart,battleReady:renderer?.battleReady})){
      const address=withClock(location.search,clock);address.set('view','2d');
      history.replaceState(history.state,'','?'+address);
      reloadInFront();
      await new Promise(()=>{});
    }
    const ticket=++generation;
    const resumed=ticket===1&&recovery;
    if(next==='3d'&&parked){
      if(keep){
        previousView={renderer,data,live,mode,controller,mount:host.firstElementChild};
        parked.mount.classList.add('mode-staged');
        host.append(parked.mount);
      }else{
        dispose(renderer);
        controller?.abort();
        host.replaceChildren(parked.mount);
      }
      ({renderer,data,opened,live,controller}=parked);
      mode='3d';
      loading=null;
      parked=null;
      // 2D 지도를 보는 동안 바뀐 시각도 여기서 맞춘다.
      wake(renderer,sun(mode));
      if(there)renderer.moveTo(data.places.landmarks,tileFrame(tileIndex,opened).point(there[1],there[0]));
      stops.replaceChildren();stopButtons=[];printStops();
      if(!keep){
        overlay.hidden=true;
        host.dataset.mode=mode;
        modeForControls(mode);
        if(!boot?.onScreen&&!visits.pending&&!visits.restoring)history.replaceState(null,'',mapModeAddress(location.search,city.id,region.id,false));
      }
      return renderer;
    }
    if(next==='2d'&&renderer?.battleReady){
      parked={renderer,data,opened,live,controller,mount:host.firstElementChild};
      renderer.suspend(true);
    }
    const old=keep?{renderer,data,live,mode,controller,mount:host.firstElementChild}:undefined;
    if(!keep&&!parked)controller?.abort();
    controller=new AbortController();
    const signal=controller.signal;
    const stale=()=>signal.aborted||ticket!==generation;
    // The 3D map opens again where it was left.
    if(renderer?.tiled)kept={view:renderer.view(),opened};
    if(!keep&&!parked)dispose(renderer);
    renderer=null;mode=null;loading=next;
    if(!keep)bar?.show(false);
    if(!keep){
      controls.hidden=true;
      stopButtons.forEach(button=>button.disabled=true);
      buttons.forEach(button=>button.setAttribute('aria-pressed','false'));
      if(apart&&!boot&&next==='3d')cover??=coverLoading(battle);
      if(!cover)newOverlay((next==='2d'||flatSoon?'2D':'3D')+' 지도 여는 중');
    }
    const mount=document.createElement('div');mount.className='surface';
    if(keep){mount.classList.add('mode-staged');host.append(mount);}
    else host.replaceChildren(mount);
    let candidate, restoring=false, reopen, leaving=false, graphicsLost;
    const closed=next==='3d'&&!keep&&cameClosed();
    // 끊긴 그래픽 연결은 페이지를 다시 열어 복구한다. 지도를 보여 주기 전에 또 끊기면 원인을 알린다.
    mount.addEventListener('lq:graphics-lost',()=>{
      if(leaving)return;
      if(reopen)return reopen();
      if(mayReopen()){leaving=true;tellFailure('graphics_lost');reloadInFront();}
      else graphicsLost=new GraphicsLost();
    },{signal});
    // The renderer arrives while the map data is still on its way.
    const opening=closed?Promise.reject(graphicsLost=new GraphicsLost()):next==='2d'?import('../pixel-real/map.js'):import('../world-real/map.js');
    opening.catch(()=>{});
    try {
      // `tiles=0` opens the region alone, as before the tiles, for comparing the two.
      if(!tileIndex&&next==='3d'&&(keep||configuration.get('tiles')!=='0')){
        const index=await loadIndex();
        if(stale())return;
        tileIndex=index;
      }
      const tiled=next==='3d'&&Boolean(tileIndex);
      // 탐색 주소로 연 지도는 로딩에서 전투까지 준비한다. 작전 지도 자료는 작업 스레드가 만들므로 지도와 함께 시작한다.
      const battleSoon=ticket===1&&tiled&&Boolean(chrome)&&!battle&&!boot?.looking;
      const operationReady=battleSoon&&city.id==='seoul'?readyOperation(async life=>(await import('../battle/operation.js')).prepareOperation({index:tileIndex,base,signal:life}),signal):undefined;
      const battleReceived=battleSoon?Promise.all([receiveBattle(signal),receiveAmbience().catch(console.error)]):undefined;
      // 터치 기기는 2D 지도에서 투입할 때 페이지를 새로 연다. 그때 쓸 파일을 첫 로딩에서 받아 둔다.
      // 작전 화면에서 고르는 출발지 12곳의 조각은 어느 주소로 열어도 첫 로딩에서 받는다. 첫 화면은 비행의 조각과 함께 받는다.
      const startsReceived=ticket===1&&chrome&&!boot?.looking&&city.id==='seoul'?receiveStarts(signal):undefined;
      const launchReady=ticket===1&&apart&&next==='2d'&&!battle?receiveLaunch(signal):undefined;
      if((boot?.looking||battle&&next==='3d')&&!tiled)throw new Error('서울 지도 조각 목록을 열지 못했습니다.');
      if(board&&next==='3d'&&!tiled)throw new Error('남산 지도 조각 목록을 열지 못했습니다.');
      const goalId=goal?.id;
      // A region's places carry over from one view to the other; each view keeps its own copy of the region.
      if(tiled?!data?.lite:data?.lite){
        stops.replaceChildren();stopButtons=[];selected=-1;
        if(data&&!data.lite)loaded=undefined;
        data=undefined;live=undefined;network=undefined;walked=undefined;goal=undefined;
        stageNote.hidden=true;
      }
      // A new map of tiles is laid out around the region shown now.
      if(tiled&&!data)opened=region.id;
      if(!data){
        const found=tiled?await placesData(opened):await sceneData();
        if(stale())return;
        data=found;
        if(tiled)origins.set(opened,found.manifest.originWgs84);
      }
      // A view left on a map laid out around another region moves into this one's metres.
      restoring=tiled&&Boolean(kept);
      if(restoring&&kept.opened!==opened){
        const [dx,dz]=tileFrame(tileIndex,opened).shift(kept.opened), [x,y,z]=kept.view.target;
        kept={opened,view:{...kept.view,target:[x+dx,y,z+dz]}};
      }
      if(!live){
        const step=await upcoming, {spot}=step;
        if(stale())return;
        if(spot&&!over&&!configuration.has('spot')&&inCity(spot)){configuration.set('spot',spot.latitude+','+spot.longitude);configuration.set('name',step.title);}
        // On the map of tiles a place may lie anywhere a tile lies, not only inside the region it opened with.
        const frame=tiled?tileFrame(tileIndex,opened):undefined, onTiles=frame&&{point:frame.point,holds:(x,z)=>Boolean(tileIndex.tiles[frame.at(x,z)])};
        live=livePlaces(data,configuration,onTiles);
        addSpots(data,step,onTiles);
        await addFinishedPlaces(data,undefined,onTiles);
        if(stale())return;
        if(goalId)goal=data.places.landmarks.find(place=>place.id===goalId);
      }
      if(stale())return;
      const module=await opening;
      if(stale())return;
      // The 2D map draws everything at once, so it waits for the surroundings. The 3D map adds them after it opens.
      const ring=next==='2d'?await ringData(data):undefined;
      if(stale())return;
      candidate=await (next==='2d' ? module.makePixelScene(mount,withRing(data,ring ?? {}),index=>select(index),{city,region})
        : tiled ? module.makeMappedWorld(mount,data,select,signal,sun(next),undefined,{index:tileIndex,region:opened,base,city,board,battle,shelf,received:amount=>boot?.phase('tiles',amount),operation:battle ? history.state?.argosOperation : undefined,battleReady:Boolean(chrome),battleSoon,flyover:boot?.looking,recovery:resumed,view:restoring&&!keep?kept.view:undefined,at:(there??over)&&tileFrame(tileIndex,opened).point((there??over)[1],(there??over)[0])})
        : module.makeMappedWorld(mount,data,select,signal,sun(next),ringData(data)));
      if(stale()){dispose(candidate);return;}
      if(graphicsLost)throw graphicsLost;
      candidate.light(sun(next));
      if(boot?.looking){
        await prepareEntry(candidate,signal);
        if(stale()){dispose(candidate);return;}
        if(graphicsLost)throw graphicsLost;
      } else if(ticket===1&&next==='3d'&&!battle) {
        // 전투를 준비하지 못해도 탐색 지도는 연다. 받지 못한 모듈은 남아 있으므로 투입할 때 페이지를 새로 연다.
        // 서울은 작전 지도 자료도 함께 받아, 투입 단추를 누른 뒤 새로 받는 파일이 없게 한다.
        const [ready]=await Promise.all([
          operationReady,
          candidate.prepareBattle?.().catch(error=>{if(!signal.aborted){battleBroken=true;console.error(error);}}),
          battleReceived,
        ]);
        preparedOperation??=ready;
        if(leaving)await new Promise(()=>{});
        if(stale()){dispose(candidate);return;}
        if(graphicsLost)throw graphicsLost;
      }
      if(launchReady||startsReceived){await Promise.all([launchReady,startsReceived]);if(stale()){dispose(candidate);return;}}
      if(candidate.battleReady)guard.ready();
      if (selected >= 0) candidate.focus(data.places.landmarks[selected]);
      if (restoring&&!keep) candidate.restore(kept.view);
      printStops();
      renderer=candidate;loading=null;mode=next;
      // Keep the incoming root query on the first view. Later view changes go in the address.
      const address=new URLSearchParams(location.search);
      const shown=board&&next==='3d'?'board':next;
      const firstRootView=ticket===1&&location.pathname==='/';
      if(!firstRootView&&!flatSoon&&!keep&&!boot?.looking&&!visits.pending&&!visits.restoring&&address.get('view')!==shown){address.set('view',shown);history.replaceState(history.state,'','?'+address);}
      if(selected>=0)highlightSelected();
      else if(!keep&&!boot?.looking&&!board&&!battle&&live.mission&&!restoring&&!over){
        select(data.places.landmarks.indexOf(live.mission),false);
        renderer.detailView();
      }
      guide();
      // The 2D map draws one region: the title names it, not the neighbourhood the 3D camera looked at.
      if(tiled&&!board)watchArea(candidate,signal);
      else showRegion();
      host.classList.toggle('board',board&&tiled);
      if(!keep)modeForControls(next);
      stopButtons.forEach(button=>button.disabled=false);
      buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===next)));
      host.dataset.revision=data.manifest.revision;
      if(!keep)host.dataset.mode=next;
      if(keep)previousView=old;
      nameSwitcher();
      overlay.hidden=true;
      if(boot?.choice)queueMicrotask(()=>acceptBoot(boot.choice));
      if(candidate.flyingOver)await boot.ready(candidate);
      if(stale())return;
      // '처음부터'는 방문 기록을 지우므로 한 번만 따른다. 나중에 새로 고치면 이어서 연다.
      if(battle&&history.state?.argosOperation?.fresh)
        history.replaceState({...history.state,argosOperation:{...history.state.argosOperation,fresh:false}},'');
      if(resumed&&(history.state?.mapRecovery||history.state?.argosCheckpoint)){
        const {mapRecovery,argosCheckpoint,...state}=history.state;
        history.replaceState(state,'');
      }
      if(next==='3d') {
        const origin=mapOrigin(), frameRegion=opened;
        reopened();
        reopen = () => {
          if(leaving||signal.aborted)return;
          if(parked?.renderer===candidate){
            parked.controller.abort();
            parked=null;
            mount.remove();
            dispose(candidate);
            return;
          }
          if(renderer!==candidate)return;
          leaving=true;
          if(switching)guard.keep();
          candidate.suspend(true);
          const start=candidate.recoveryStart;
          // GPU에만 남긴 지도 자료와 모듈의 전투 상태를 함께 다시 만든다.
          const point=start?.at??candidate.looking?.(), there=origin&&point&&centerOf(origin,point);
          // 투입을 준비하다 끊기면 고른 작전으로 전투를 연다.
          if(staging)history.pushState({argosOperation:staging.operation},'',staging.address);
          else history.replaceState({...history.state,mapRecovery:{clock,there,start,region:frameRegion}},'');
          tellFailure('graphics_lost');
          if(battle)keepBattle(window,{clock,there,start,region:frameRegion},history.state.argosOperation);
          reloadInFront();
        };
        let alert;
        mount.addEventListener('lq:frame-stalled',event=>{
          if(signal.aborted||renderer!==candidate||leaving||alert?.isConnected)return;
          const panel=alert=document.createElement('dialog');
          panel.className='frame-stalled';
          panel.setAttribute('aria-label','화면 복구');
          const text=document.createElement('p');
          text.textContent='화면이 멈췄습니다.';
          const resume=document.createElement('button');
          resume.type='button';resume.textContent='계속하기';
          const reload=document.createElement('button');
          reload.type='button';reload.textContent='지도 다시 열기';
          panel.append(text,resume,reload);
          panel.onkeydown=e=>e.stopPropagation();
          panel.oncancel=e=>{ e.preventDefault();resume.click(); };
          resume.onclick=()=>{ panel.remove();event.detail.retry(); };
          reload.onclick=()=>{ panel.remove();reopen(); };
          document.body.append(panel);panel.showModal();
        },{signal});
        signal.addEventListener('abort',()=>{alert?.remove();},{once:true});
      }
      return candidate;
    }catch(reason){
      // 앞 화면의 그래픽 메모리가 풀리기 전에는 다시 열어도 또 끊긴다. 잠시 기다렸다 연다.
      if(!leaving&&!graphicsLost&&!old&&!stale()&&!renderer&&lostAtStart(reason)){
        graphicsLost=new GraphicsLost();
        if(mayReopen()){leaving=true;tellFailure('graphics_lost');setTimeout(()=>reloadInFront(),1500);}
      }
      if(leaving)await new Promise(()=>{});
      const error=graphicsLost??reason;
      if(stale()){if(renderer!==candidate)dispose(candidate);return;}
      if(old){
        dispose(candidate);mount.remove();
        ({renderer,data,live,mode,controller}=old);loading=null;
        throw error;
      }
      if(shouldReload(error)){
        console.warn(error);
        reloadInFront();
        await new Promise(()=>{});
      }
      if(error instanceof GraphicsLost&&!closed&&leaveClosed()){
        reloadInFront();
        await new Promise(()=>{});
      }
      const failure=openFailure(error);
      if(boot?.onScreen){
        controller.abort();
        renderer=null;mode=null;loading=null;dispose(candidate);
        mount.remove();
        delete host.dataset.mode;
        console.error(error);
        boot.failed(failure);
        return;
      }
      renderer=null;mode=null;loading=null;
      dispose(candidate);
      delete host.dataset.mode;
      newOverlay(failure.title,next,failure);
      console.error(error);
    }finally{
      if(!loading){cover?.close();cover=undefined;}
      visits.resume();
    }
  }

  function modeForControls(view) {
    controls.hidden=false;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.mode===view));
    detail.hidden=board&&view==='3d';
    light.hidden=Boolean(bar)&&view==='3d';
    bar?.setMode(battle);
    bar?.show(view==='3d');
  }

  /** 전투가 쓰는 스크립트를 모두 받는다. 못 받으면 투입할 때 다시 받는다. 개발 서버에는 파일 목록이 없다. */
  function receiveBattle(signal) {
    if(!chrome||import.meta.env.DEV)return;
    return modulesReady??=whileLoading(async progress=>
      (await import('./launch-files.js')).receiveModules(import.meta.env.BASE_URL,{signal,progress}),signal)
      .catch(error=>{modulesReady=undefined;if(!signal?.aborted)console.error(error);});
  }

  /** 출발지 12곳의 조각을 묶음으로 받아 브라우저 저장소에 둔다. 묶음이 없는 개발 서버에서는 고를 때 받는다. 못 받아도 지도는 연다. */
  async function receiveStarts(signal) {
    try{
      const {packs,known}=mapPacks(await indexed());
      await whileLoading(async progress=>{
        const stop=shelf.watch(progress);
        try{await shelf.receive(base,packs,{known,signal});}finally{stop();}
      },signal);
    }catch(error){if(!signal.aborted)console.error(error);}
  }

  /** 새로 여는 페이지가 쓸 작전 지도 자료, 전투 스크립트, 출발지와 앞길의 조각을 브라우저에 받아 둔다. 못 받아도 2D 지도는 연다. */
  async function receiveLaunch(signal) {
    const index=city.id==='seoul'?await indexed():undefined;
    const tiles=index&&readyOperation(async life=>(await import('../battle/operation.js')).prepareOperation({index,base,signal:life}),signal).then(async ready=>{
      if(!ready)return;
      preparedOperation??=ready;
      const {launchTiles,receiveTiles}=await import('./launch-files.js');
      const ids=launchTiles(index,region.id,ready),origin=index.regions[region.id],[x,z]=ready.defaults.snapped;
      // 출발지 묶음에 든 파일은 저장소에서 꺼낸다.
      const fetcher=(url,options)=>fetchAgain(url,{...options,fetcher:shelf.fetch});
      await whileLoading(progress=>Promise.all([
        receiveTiles(base,index,ids,{signal,progress,fetcher}),
        (async()=>{
          const [{receiveSurroundings},{loadBuildingSettings,publishedSettings}]=await Promise.all([import('../world-real/launch-surroundings.js'),import('./building-settings.js')]);
          const settings=await loadBuildingSettings({base,signal,fetcher,published:publishedSettings});
          await receiveSurroundings(base,{origin,aim:{x:x+index.grid.west-origin[0],z:z+origin[1]-index.grid.north},ids,settings,signal,progress,fetcher});
        })(),
      ]),signal);
    }).catch(error=>{if(!signal.aborted)console.error(error);});
    await Promise.all([tiles,receiveBattle(signal),receiveAmbience().catch(console.error)]);
  }

  /** 2D 지도의 주소도 투입까지 첫 로딩에서 준비한다. 3D 지도와 전투를 만들어 세워 두고 2D 지도를 연다. 터치 기기는 둘을 함께 들지 않는다. */
  async function openFlat() {
    if(chrome&&!apart&&!battle){
      flatSoon=true;
      try{await choose('3d');}finally{flatSoon=false;}
      if(generation!==1)return;
    }
    await choose('2d');
  }

  const mapOrigin=()=>renderer?.tiled&&origins.get(opened)||data?.manifest.originWgs84;
  function coords(point) {
    const origin=mapOrigin();
    return point&&origin&&centerOf(origin,point);
  }

  /** 2D에서 무장고를 열려고 뒤에서 만든 3D 지도를 치우고 2D 지도로 되돌린다. 다음에 3D를 누르면 치운 지도를 쓴다. */
  function setAside() {
    if(!previousView)return;
    const mount=host.querySelector('.mode-staged');
    mount.classList.remove('mode-staged');
    mount.remove();
    renderer.suspend(true);
    parked={renderer,data,opened,live,controller,mount};
    ({renderer,data,live,mode,controller}=previousView);
    previousView=undefined;
    selected=-1;
    stops.replaceChildren();stopButtons=[];printStops();
    modeForControls(mode);
    showRegion();
  }

  async function planBattle(fromBoot=false, entry=false) {
    if(planning||switching)return;
    planning=true;
    if(fromBoot)boot.choice=undefined;
    receiveBattle();
    // 투입 화면이 닫히면 그 위에 연 무장고도 닫고, 하던 준비가 끝난 뒤에 다음 화면으로 간다.
    const life=new AbortController();
    let arming;
    try {
      const index=await indexed();
      if(!index)throw new Error('서울 지도 조각 목록을 열지 못했습니다.');
      const {openOperation}=preparedOperation??await import('../battle/operation.js');
      if(visits.pending)return;
      const operation=await openOperation({index,city,base,prepared:preparedOperation,cancelled:()=>visits.pending,center:fromBoot||entry?undefined:coords(renderer?.looking?.()),
        preview:async (at,progress)=>{
          if(fromBoot)await bootOpening;
          // 데스크톱의 2D 지도는 세워 둔 3D 지도에서 준비한다. 터치 기기의 2D 지도는 투입할 때 페이지를 새로 연다.
          if(planning)await (renderer?.previewOperation?renderer:parked?.renderer)?.previewOperation?.(at,progress);
        },armory:at=>arming=(async()=>{
          if(fromBoot)await bootOpening;
          if(life.signal.aborted)return;
          if(!renderer?.tiled)await choose('3d',Boolean(renderer),coords(renderer?.looking?.()));
          if(!renderer?.openArmory||life.signal.aborted)return;
          // 2D 지도로 열었다가 3D로 넘어온 지도에는 준비한 전투가 없다. 로딩 막 뒤에서 만든다.
          const waiting=renderer.battleReady?undefined:loadingCover();
          try{await guard.run(()=>renderer.openArmory(at,waiting,life.signal));}
          finally{waiting?.close();}
        })()}).finally(()=>life.abort());
      // 무장고의 실패는 그 단추가 이미 콘솔에 남겼다.
      await arming?.catch(()=>{});
      if(operation&&!visits.pending){
        if(fromBoot)await bootOpening;
        await changeMode(true,false,fromBoot,operation);
      }
    } catch(error) {
      if(shouldReload(error)){
        console.warn(error);
        reloadInFront();
        await new Promise(()=>{});
      }
      status.textContent='작전 지도를 열 수 없습니다.';
      chrome?.open(true);
      console.error(error);
    } finally {
      renderer?.clearOperationPreview?.();
      parked?.renderer?.clearOperationPreview?.();
      setAside();
      planning=false;
      visits.resume();
    }
  }

  async function changeMode(next, fromHistory=false, fromBoot=false, operation) {
    if(switching||loading||!fade||next===battle)return;
    switching=true;
    const control=fromBoot?document.querySelector('[data-entry=battle]'):switcher;
    control.setAttribute('aria-busy','true');
    if(fromBoot)boot.descending(true);
    performance.mark('모드 전환 누름');
    const progress=value=>{
      const ready=String(value);
      if(control.style.getPropertyValue('--ready')!==ready)control.style.setProperty('--ready',ready);
    };
    const source=renderer;
    let waiting;
    try{
      progress(.12);
      const saved=next&&fromHistory&&history.state?.argosOperation;
      if(saved)operation={...saved,fresh:false};
      let center=coords(next?renderer?.looking?.():renderer?.tankPoint);
      if(operation) {
        const {grid}=await indexed(), [x,z]=operation.origin.at;
        center=centerOf([127,38],[x+grid.west-200000,z+600000-grid.north]);
      }
      // 받지 못한 모듈은 이 페이지에서 다시 받지 않는다. 고른 작전을 들고 새로 연다. 터치 기기는 전투를 준비하다 닫힌 탭도 새로 연다.
      if(reopensFor({touch:apart,next,tiled:Boolean(renderer?.tiled),broken:battleBroken,closed:guard.closed,outdated})){
        // 나온 전투의 자리를 남기면 다음에 열 때 전투로 끌려간다.
        if(!next)dropBattle(window);
        if(!fromHistory||!apart)history.pushState(operation?{argosOperation:operation}:null,'',location.pathname+mapModeAddress(withClock(location.search,clock),city.id,region.id,next,center));
        reloadInFront();
        await new Promise(()=>{});
      }
      if(next&&!renderer?.tiled){
        const first=renderer;
        await choose('3d',Boolean(first),center);
        if(!renderer?.tiled)throw new Error('3D 지도를 열지 못했습니다.');
      }
      const dest=center&&tileFrame(tileIndex,opened).point(center[1],center[0]);
      if(apart&&next&&!renderer.battleReady){
        waiting=loadingCover();
        if(operation)staging={operation,address:location.pathname+mapModeAddress(location.search,city.id,region.id,true,center)};
        await guard.run(()=>renderer.stageBattle(dest,progress,operation,waiting));
        waiting?.close();waiting=undefined;
      }else await (next?renderer.stageBattle(dest,progress,operation):renderer.stageExplore(progress));
      const nextAddress=mapModeAddress(location.search,city.id,region.id,next,center);
      await fade(()=>source?.snapshot()??(fromBoot?element('boot-poster').querySelector('img'):undefined),!fromBoot&&dayTimeOf(clock)==='night',seconds=>{
        renderer.mix(next,seconds);
        dispatchEvent(new CustomEvent('lq:mode-sound',{detail:{next,seconds}}));
      },function*(){
        previousView?.controller.abort();
        previousView?.renderer.destroy();
        previousView?.mount?.remove();
        previousView=undefined;
        host.querySelector('.mode-staged')?.classList.remove('mode-staged');
        battle=next;
        if(!next)dropBattle(window);
        if(fromBoot)boot.leave();
        chrome.open(false);
        if(next)yield;
        renderer.setBattle(next);
        if(next){yield;renderer.beginBattle();}
        nameSwitcher();
        host.dataset.mode='3d';
        modeForControls('3d');
        if(!fromHistory&&!visits.pending)history.pushState(operation?{argosOperation:{...operation,fresh:false}}:null,'',location.pathname+nextAddress);
      },fromBoot);
    }catch(error){
      battleBroken||=next;
      if(previousView){
        dispose(renderer);
        host.querySelector('.mode-staged')?.remove();
        ({renderer,data,live,mode,controller}=previousView);
        previousView=undefined;
        modeForControls(mode);
      }
      if(fromBoot){boot.choice=undefined;boot.descending(false);renderer?.resumeFlight?.();}
      if(!fromBoot){status.textContent=next?'전투 화면을 열 수 없습니다.':'탐색 지도를 열지 못했습니다. 다시 누르세요.';chrome.open(true);}
      console.error(error);
      tellFailure(next?'battle_failed':'map_failed');
    }finally{
      waiting?.close();
      progress(0);
      control.removeAttribute('aria-busy');
      switching=false;staging=undefined;
      visits.resume();
    }
  }

  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-mode]');
    if(button&&!switching)choose(button.dataset.mode);
  });
  element('zoom-in').addEventListener('click',()=>renderer?.zoom(1.2));
  element('zoom-out').addEventListener('click',()=>renderer?.zoom(1/1.2));
  element('reset').addEventListener('click',()=>renderer?.reset());
  detail.addEventListener('click',()=>renderer?.detailView());
  const mine=myLocation({
    geolocation:navigator.geolocation,
    press(on){locate.setAttribute('aria-pressed',String(on));},
    tell(line,problem){
      tellTongue(line);
      if(problem&&!battle&&!boot?.onScreen)chrome?.open(true);
    },
    found(coords,first){
      const here=Boolean(live?.locate(coords));
      // 전투와 첫 화면에서는 위치만 적는다. 탐색으로 돌아오면 그 자리에 보인다.
      if(!here||battle||boot?.onScreen)return here;
      if(first)select(data.places.landmarks.indexOf(live.self),false);
      else{renderer?.refresh();guide();}
      return true;
    },
    off(){
      if(live&&data?.places.landmarks[selected]===live.self){
        selected=-1;stopButtons.forEach(button=>button.setAttribute('aria-pressed','false'));
      }
      // 2D 지도를 보는 동안 뒤에 둔 3D 지도에서도 지운다.
      for(const view of [{renderer,live},parked]){
        if(view?.live)view.live.self.point=undefined;
        view?.renderer?.route();view?.renderer?.refresh();
      }
      walked=undefined;stageNote.hidden=true;
    },
  });
  locate.addEventListener('click',()=>mine.toggle());
  const times=Object.keys(dayTimes), nextTime=()=>times[(times.indexOf(time)+1)%times.length];
  function nameTime() {
    light.textContent=dayTimes[nextTime()];
    light.setAttribute('aria-label','지금은 '+dayTimes[time]+' 풍경입니다. '+dayTimes[nextTime()]+' 풍경으로 바꾸기');
  }
  // The button's name tells the map's sound which part of the day it is (sound/ambience.js): at most once in two seconds while the clock runs.
  let naming;
  function nameSoon() {
    const name=dayTimeOf(clock);
    if(naming||name===time)return;
    naming=setTimeout(()=>{naming=undefined;time=dayTimeOf(clock);nameTime();},2000);
  }
  light.removeAttribute('aria-pressed');
  nameTime();
  light.addEventListener('click',()=>{
    time=nextTime();
    clock=clockFor(time,clock.day);
    nameTime();
    bar?.set(clock);
    renderer?.light(sun(mode));
  });
  async function acceptBoot(next, historyChange = false) {
    if(switching||planning||boot.loading)return;
    if(next==='battle'&&!historyChange){planBattle(true);return;}
    if(loading)return;
    preparedOperation?.releasePanel?.();
    if(next==='battle'){await changeMode(true,true,true);return;}
    switching=true;
    boot.descending(true);
    try {
      if(renderer?.flyingOver){
        await renderer.leaveFlight();
      } else {
        await choose('3d');
      }
      const address=mapModeAddress(location.search,city.id,region.id,false,coords(renderer?.looking?.()));
      if(!historyChange&&!visits.pending)history.pushState(null,'',location.pathname+address);
      boot.leave();
    } catch (error) {
      boot.descending(false);
      renderer?.resumeFlight?.();
      console.error(error);
    } finally {
      boot.choice=undefined;
      switching=false;
      visits.resume();
    }
  }
  async function restoreAddress(address){
    // 지도 주소로 연 페이지에는 첫 화면이 없다.
    if(!boot&&firstScreen(location.pathname,address)){
      dropBattle(window);battle=false;
      reloadInFront();
      return;
    }
    if(boot&&!address.has('city')&&!address.has('battle')){
      const show=async()=>{
        if(battle||visits.pending)return;
        boot.returning();
        try {
          if(!renderer||mode==='2d')await choose('3d');
          if(!boot.loading||boot.error)return;
          await renderer.enterFlight();
          await prepareEntry(renderer,controller.signal);
          await boot.ready(renderer);
        } catch (error) {
          boot.failed();
          console.error(error);
        }
      };
      bootOpening=battle?changeMode(false,true).then(show):show();
      await bootOpening;
    }else if(boot?.onScreen){
      await bootOpening;
      if(visits.pending||!boot.onScreen)return;
      await acceptBoot(address.has('battle')?'battle':'explore',true);
      if(!visits.pending&&address.get('view')==='2d'&&!battle)await choose('2d');
    }else if(address.has('battle')!==battle){
      const next=address.has('battle');
      if(next&&loading==='2d'&&parked)await choose('3d');
      if(visits.pending)return;
      await changeMode(next,true);
      if(!visits.pending&&!next&&address.get('view')==='2d')await choose('2d');
    }else if(address.get('view')==='3d'||address.get('view')==='2d')await choose(address.get('view'));
  }
  addEventListener('popstate',()=>{
    if(!chrome)return;
    if(planning)document.querySelector('dialog.argos-operation[open]')?.close();
    visits.visit(new URLSearchParams(location.search));
  });
  if(boot){
    boot.choose=acceptBoot;
    if(boot.looking)bootOpening=choose('3d');
    if(boot.choice)acceptBoot(boot.choice);
    return;
  }
  const first=configuration.get('view')??(battle||['city','region','at','spot','run','light','clock','date'].some(key=>configuration.has(key))?'3d':null);
  if(!battle&&city.id==='seoul'&&configuration.has('operation'))choose('3d').then(()=>planBattle(false,true));
  else if(board)choose('3d');
  else if(first==='2d')openFlat();
  else if(first==='3d')choose(first);
}
