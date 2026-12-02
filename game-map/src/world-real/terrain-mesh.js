import * as THREE from 'three';

export function terrainMesh(grid, material) {
  const vertices=[], uv=[], indexes=[], colors=[];
  for(let row=0;row<grid.rows;row++){
    for(let col=0;col<grid.cols;col++){
      const index=row*grid.cols+col;
      const y=grid.heights[index],x=grid.origin[0]+col*grid.pitch,z=grid.origin[1]+row*grid.pitch;
      vertices.push(x,y,z);uv.push(x/21,z/21);
      const mix=THREE.MathUtils.clamp((y-4)/65,0,1);
      const tint=new THREE.Color('#b1a991').lerp(new THREE.Color('#809172'),mix);
      const variation=.94+(Math.sin(x*.033+z*.02)*Math.cos(z*.041-x*.01)+1)*.047;
      colors.push(tint.r*variation,tint.g*variation,tint.b*variation);
      if(col&&row){
        const north=index-grid.cols, west=index-1, northWest=north-1;
        indexes.push(northWest,west,north,north,west,index);
      }
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indexes);geo.computeVertexNormals();
  const terrain=new THREE.Mesh(geo,material);
  terrain.receiveShadow=true;
  return terrain;
}
