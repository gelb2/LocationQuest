// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 지도에 꽂은 핀: 누르면 고르고, 보는 거리에 맞춰 크기와 방향을 바꾼다.
import * as THREE from 'three';

/** `pick` 은 고른 곳의 번호, `releaseFollow` 는 지도를 끈 때 부른다. */
export function worldPins(canvas, camera, pinMeshes, pick, releaseFollow) {
  const screen=new THREE.Vector3();
  const signal=new AbortController();
  let down=null;
  canvas.addEventListener('pointerdown',event=>{
    if(event.isPrimary)down=[event.clientX,event.clientY];
  },{signal:signal.signal});
  canvas.addEventListener('pointermove',event=>{
    if(down && Math.hypot(event.clientX-down[0],event.clientY-down[1])>5)releaseFollow();
  },{signal:signal.signal});
  canvas.addEventListener('pointerup',event=>{
    if(!event.isPrimary)return;
    const start=down;down=null;
    if(!start || Math.hypot(event.clientX-start[0],event.clientY-start[1])>5)return;
    const rect=canvas.getBoundingClientRect();
    let closest=24,found=null;
    for(const pin of pinMeshes){
      screen.copy(pin.position).project(camera);
      if(screen.z< -1 || screen.z>1)continue;
      const x=rect.left+(screen.x*.5+.5)*rect.width;
      const y=rect.top+(.5-screen.y*.5)*rect.height;
      const distance=Math.hypot(event.clientX-x,event.clientY-y);
      if(distance>=closest)continue;
      closest=distance;found=pin.userData.pointIndex;
    }
    if(found!==null)pick(found);
  },{signal:signal.signal});
  canvas.addEventListener('pointercancel',()=>{down=null;},{signal:signal.signal});
  return {
    face(selected){
      pinMeshes.forEach((pin,i)=>{
        pin.material.color.set(i===selected?'#fac84d':'#e6dbad');
        pin.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(pin.position)/125,.27,1.15));
        pin.quaternion.copy(camera.quaternion);
        pin.rotateZ(Math.PI/4);
      });
    },
    stop(){signal.abort();},
  };
}
