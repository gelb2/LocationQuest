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
    if(item.live)marker.classList.add('self');
    if(item.done)marker.classList.add('done');
    return {id:item.id,marker,item};
  });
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
    dispose(){overlay.remove();},
  };
}
