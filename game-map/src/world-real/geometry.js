import * as THREE from 'three';
import { facadeGrid } from '../mapped/facade-grid.js';

export function triangulate(item) {
  const ring = values => values.slice(0,-1).map(([x,z]) => new THREE.Vector2(x,z));
  const outer = ring(item.ring);
  const holes = item.holes.map(ring);
  const points = [...outer,...holes.flat()];
  const faces = THREE.ShapeUtils.triangulateShape(outer,holes);
  return { points,faces };
}

/** No triangle shares a corner with another, so each has one direction. */
function flatNormals(at) {
  const normals=new Float32Array(at.length);
  for(let i=0;i<at.length;i+=9){
    const ax=at[i+3]-at[i],ay=at[i+4]-at[i+1],az=at[i+5]-at[i+2],bx=at[i+6]-at[i],by=at[i+7]-at[i+1],bz=at[i+8]-at[i+2];
    const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,length=Math.sqrt(x*x+y*y+z*z)||1;
    for(let corner=i;corner<i+9;corner+=3){normals[corner]=x/length;normals[corner+1]=y/length;normals[corner+2]=z/length;}
  }
  return normals;
}

export class GeometryBatch {
  vertices=[];
  texcoords=[];
  rims=[];

  triangle(a,b,c,uv) {
    this.vertices.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2]);
    if(uv)this.texcoords.push(uv[0][0],uv[0][1],uv[1][0],uv[1][1],uv[2][0],uv[2][1]);
    else this.texcoords.push(a[0]/10,a[2]/10,b[0]/10,b[2]/10,c[0]/10,c[2]/10);
  }

  floor(item, sample, spacing = Infinity) {
    const { points, faces }=triangulate(item);
    for (const face of faces) {
      const triangle = face.map(i => [points[i].x,points[i].y]);
      this.drape(triangle,sample,spacing);
    }
  }

  drape([a,b,c],sample,spacing,depth=0) {
    const lengths=[[a,b,c],[b,c,a],[c,a,b]].map(([p,q,r])=>({p,q,r,d:Math.hypot(p[0]-q[0],p[1]-q[1])}));
    const {p,q,r,d}=lengths.reduce((max,next)=>next.d>max.d?next:max);
    const limit = typeof spacing === 'function' ? spacing([a, b, c]) : spacing;
    if(d>limit && depth<9){
      const middle=[(p[0]+q[0])/2,(p[1]+q[1])/2];
      this.drape([p,middle,r],sample,spacing,depth+1);
      this.drape([middle,q,r],sample,spacing,depth+1);
      return;
    }
    const sign=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    const oriented=sign>0?[a,c,b]:[a,b,c];
    this.triangle(...oriented.map(([x,z])=>[x,sample(x,z),z]));
  }

  /** `storey` is the height of one floor and the level of the lowest one. It lines the window texture up with them. */
  walls(item,lower,upper, storey) {
    for(const ring of [item.ring,...item.holes]){
      for(let i=1;i<ring.length;i++){
        const [x,z]=ring[i-1], [u,v]=ring[i];
        const span=Math.hypot(x-u,z-v);
        if(span<.08)continue;
        const a=[x,lower,z],b=[u,lower,v],c=[u,upper,v],d=[x,upper,z];
        const horiz=storey ? span/facadeGrid.width : span/5;
        const [foot,vert]=storey ? [lower,upper].map(y => (y-storey.base)/storey.height/facadeGrid.rows) : [0,(upper-lower)/5];
        const faceUV=[[0,foot],[horiz,foot],[horiz,vert],[0,vert]];
        // The outer ring and hole rings already carry opposite winding.
        this.triangle(a,d,c,[faceUV[0],faceUV[3],faceUV[2]]);
        this.triangle(a,c,b,[faceUV[0],faceUV[2],faceUV[1]]);
        // How far a point is from the end and the top of its wall, and the shade of the whole building.
        if(storey){
          const rim={a:[span,upper-lower],b:[0,upper-lower],c:[0,0],d:[span,0]};
          for(const corner of 'adcacb')this.rims.push(...rim[corner],storey.tone??.5);
        }
      }
    }
  }

  mesh(material, { cast=false, receive=true }={}) {
    if(!this.vertices.length)return undefined;
    const geometry=new THREE.BufferGeometry(), at=new Float32Array(this.vertices);
    geometry.setAttribute('position',new THREE.BufferAttribute(at,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(flatNormals(at),3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.texcoords,2));
    if(this.rims.length)geometry.setAttribute('rim',new THREE.Float32BufferAttribute(this.rims,3));
    const order=new Uint32Array(at.length/3), low=[at[0],at[1],at[2]], high=[...low];
    for(let i=0;i<order.length;i++)order[i]=i;
    for(let i=0;i<at.length;i++){const axis=i%3;if(at[i]<low[axis])low[axis]=at[i];else if(at[i]>high[axis])high[axis]=at[i];}
    geometry.setIndex(new THREE.BufferAttribute(order,1));
    geometry.boundingSphere=new THREE.Box3(new THREE.Vector3(...low),new THREE.Vector3(...high)).getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geometry,material);
    mesh.castShadow=cast;mesh.receiveShadow=receive;
    return mesh;
  }
}

/** One mesh for many plain parts. `in(colour)` adds to it in that colour. */
export class PaintedBatch extends GeometryBatch {
  colors = [];

  in(hex) {
    const { r, g, b } = new THREE.Color(hex), part = Object.create(this), { colors } = this;
    part.triangle = (a1, b1, c1, uv) => {
      super.triangle(a1, b1, c1, uv);
      colors.push(r, g, b, r, g, b, r, g, b);
    };
    return part;
  }

  mesh(material, options) {
    const mesh = super.mesh(material, options);
    mesh?.geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    return mesh;
  }
}

export function addBatch(group,batch,material,options){
  const mesh=batch.mesh(material,options);
  if(mesh)group.add(mesh);
  return mesh;
}
