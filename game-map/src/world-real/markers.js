// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import * as THREE from 'three';
import { placeName, written } from '../shared/copy/index.js';
import { boxOf } from '../../../game-mode/src/landscape.js';

// A finger that lands on a mark still moves the map: the marks take no touches, and a tap on the map picks the mark under it.
// A touch that began on a mark used to go to the mark, and the browser took it over, so the map stood still under the finger.
const tapSlop = 8, tapTime = 600;

/** `signs` 는 같은 지도의 행사와 가 볼 곳 마크(signs.js)다. 장소의 표식이 없는 자리를 누르면 그쪽이 받는다. */
export function makeMarkers(stage, landmarks, select, canvas = stage.querySelector('canvas'), signs) {
  const overlay=document.createElement('div');
  overlay.className='map-markers';
  overlay.setAttribute('aria-hidden','true');
  stage.append(overlay);
  const items=landmarks.map((item,index)=>{
    const marker=document.createElement('button');
    marker.type='button';marker.className='real-marker';marker.tabIndex=-1;
    const label=document.createElement('span');marker.append(label);
    written(label,()=>{const name=item.named?.()??placeName(item.title);label.textContent=name;marker.setAttribute('aria-label',name);});
    overlay.append(marker);
    if(item.live)marker.classList.add('self');
    if(item.done)marker.classList.add('done');
    return {id:item.id,marker,item};
  });
  /** The mark whose square holds the point, nearest its middle; the chosen one stands above the rest. */
  const pick=(x,y)=>{
    let best,distance=Infinity;
    items.forEach(({marker},index)=>{
      if(marker.hidden)return;
      const box=boxOf(marker);
      if(x<box.left||x>box.right||y<box.top||y>box.bottom)return;
      const away=Math.hypot(x-(box.left+box.right)/2,y-(box.top+box.bottom)/2)-(marker.classList.contains('chosen')?box.width:0);
      if(away<distance)[best,distance]=[index,away];
    });
    return best;
  };
  let down;
  const press=event=>{down=event.isPrimary&&event.button===0?{id:event.pointerId,x:event.clientX,y:event.clientY,at:performance.now()}:undefined;};
  const release=event=>{
    const start=down;down=undefined;
    if(!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>tapSlop||performance.now()-start.at>tapTime)return;
    const index=pick(event.clientX,event.clientY);
    if(index!==undefined)select(index);
    else signs?.press(event.clientX,event.clientY);
  };
  const drop=()=>{down=undefined;};
  canvas?.addEventListener('pointerdown',press);
  canvas?.addEventListener('pointerup',release);
  canvas?.addEventListener('pointercancel',drop);
  const projected=new THREE.Vector3();
  return {
    draw(camera,active,near){
      const halfWidth=stage.clientWidth/2,halfHeight=stage.clientHeight/2;
      for(const item of items){
        const {point,baseY,live}=item.item;
        if(!point){item.marker.hidden=true;continue;}
        projected.set(point[0],baseY+(live?2:camera.isPerspectiveCamera?7:12),point[1]).project(camera);
        // A place that fills the picture needs no mark, and its neighbours would hide it.
        const beside=near&&(item.id===active||Math.hypot(camera.position.x-point[0],camera.position.z-point[1])<60);
        item.marker.hidden=beside||Math.abs(projected.x)>.96||Math.abs(projected.y)>.95||Math.abs(projected.z)>1;
        if(item.marker.hidden)continue;
        item.marker.classList.toggle('chosen',item.id===active);
        item.marker.style.left=(projected.x+1)*halfWidth+'px';
        item.marker.style.top=(1-projected.y)*halfHeight+'px';
      }
    },
    dispose(){
      canvas?.removeEventListener('pointerdown',press);
      canvas?.removeEventListener('pointerup',release);
      canvas?.removeEventListener('pointercancel',drop);
      overlay.remove();
    },
  };
}
