// 정본: [지도 조작](../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 산책로와 차도, 강둑의 돌과 갓돌, 차선.
import { lanes, northWalk, parkPath, riverZ, southWalk, terrace, width } from '../layout.js';

/** `place` 는 상자 하나를 세운다. */
export function buildGround(place, { surfaces, stone, coping, asphaltStripe }) {
  function walk(path,w,mat,y){
    for(let i=1;i<path.length;i++){
      const [x0,z0]=path[i-1],[x1,z1]=path[i];
      place(w,.16,Math.hypot(x1-x0,z1-z0)+w*.25,(x0+x1)/2,y,(z0+z1)/2,mat,
        {cast:false,yaw:Math.atan2(x1-x0,z1-z0)});
    }
  }
  walk(northWalk,4.7,surfaces.gravel,.092);
  walk(southWalk,4.5,surfaces.gravel,.095);
  walk(parkPath,5.2,surfaces.gravel,.104);
  walk(terrace,4.1,surfaces.gravel,.105);
  for(const lane of lanes)walk(lane,7.2,surfaces.tarmac,.089);
  for(let x=-151;x<153;x+=6){
    for(const side of [-1,1]){
      const a=riverZ(x), step=side*width;
      place(5.96,1.36,1.13,x,-.36,a+step,stone,{cast:false,yaw:-Math.atan2(riverZ(x+3)-riverZ(x-3),6)});
      place(5.94,.15,1.38,x,.34,a+step+.45*side,coping,{cast:false});
    }
  }

  for(let x=-150;x<143;x+=8){
    const z=lanes[0][Math.min(lanes[0].length-1,Math.round((x+150)/50))][1];
    if(x>-39 && x<-17)continue;
    place(1.7,.018,.12,x,.181,z,asphaltStripe,{cast:false});
  }
}
