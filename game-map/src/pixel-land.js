export function projectPixel(x,z,y=0) {
  return [Math.round(399+1.98*x+.69*z),pixelFootY(x,z,y)];
}

export function pixelFootY(x,z,y=0) {
  return Math.round(254+1.55*z-.35*x-y*1.08);
}

// Value noise is quantized to keep the painted terrain on the sprite's pixel grid.
function hash(x,z) {
  let n=Math.imul(x,0x45d9f3b)^Math.imul(z,0x27d4eb2d);
  n=Math.imul(n^(n>>>16),0x119de1f3);
  return ((n^(n>>>15))>>>0)/4294967296;
}

function valueAt(x,z) {
  const ix=Math.floor(x),iz=Math.floor(z);
  let u=x-ix,v=z-iz;
  u=u*u*(3-2*u);
  v=v*v*(3-2*v);
  const a=hash(ix,iz)*(1-u)+hash(ix+1,iz)*u;
  const b=hash(ix,iz+1)*(1-u)+hash(ix+1,iz+1)*u;
  return a*(1-v)+b*v;
}

const terrain=[
  [47,54,44],[54,62,47],[61,67,50],[65,73,52],[71,77,51],[76,82,55],
  [82,86,59],[91,91,62],[96,96,65],[102,100,68],[110,105,71],[118,111,78],
];

export function paintGround(ctx,width,height) {
  const raster=ctx.createImageData(width,height);
  for(let y=0;y<height;y++){
    for(let x=0;x<width;x++){
      const large=valueAt(x*.011+y*.004,y*.011);
      const mid=valueAt(x*.076,y*.065);
      const small=valueAt(x*.235,y*.24);
      const grain=hash(x,y);
      const edge=Math.max(0,Math.abs((y-height*.51)/height)*2-.30)*2.2;
      const level=large*5.5+mid*2.8+small*1.2+grain*.52+1.15-edge;
      const [r,g,b]=terrain[Math.min(terrain.length-1,Math.max(0,Math.floor(level)))];
      const i=(y*width+x)*4;
      raster.data[i]=r;
      raster.data[i+1]=g;
      raster.data[i+2]=b;
      raster.data[i+3]=255;
    }
  }
  ctx.putImageData(raster,0,0);
}
