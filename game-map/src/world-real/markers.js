import * as THREE from 'three';

export function makeMarkers(stage, landmarks, select) {
  const overlay=document.createElement('div');
  overlay.className='map-markers';
  overlay.setAttribute('aria-hidden','true');
  stage.append(overlay);
  const items=landmarks.map((item,index)=>{
    const marker=document.createElement('button');
    marker.type='button';marker.className='real-marker';marker.tabIndex=-1;
    marker.setAttribute('aria-label',item.title);
    const label=document.createElement('span');label.textContent=item.title;marker.append(label);
    marker.addEventListener('click',()=>select(index));
    overlay.append(marker);
    const position=new THREE.Vector3(item.point[0],item.baseY+12,item.point[1]);
    return {id:item.id,marker,position};
  });
  const projected=new THREE.Vector3();
  return {
    draw(camera,active){
      const halfWidth=stage.clientWidth/2,halfHeight=stage.clientHeight/2;
      for(const item of items){
        projected.copy(item.position).project(camera);
        item.marker.hidden=Math.abs(projected.x)>.96||Math.abs(projected.y)>.95||Math.abs(projected.z)>1;
        if(item.marker.hidden)continue;
        item.marker.classList.toggle('chosen',item.id===active);
        item.marker.style.left=(projected.x+1)*halfWidth+'px';
        item.marker.style.top=(1-projected.y)*halfHeight+'px';
      }
    },
    dispose(){overlay.remove();},
  };
}
