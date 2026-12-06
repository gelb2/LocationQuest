import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  bridge, bridgeHeight, mapCredit, points, river, riverZ, routeEnd,
  routeLengths, routePosition, routeProfile, trail, trees, width,
} from './layout.js';
import { landscapeRiver, makeRiverSurface, makeTerrain } from './terrain.js';
import { pixelFootY } from './pixel-land.js';
import { sampleBridgeDeck } from './bridge-surface.js';

test('route stops remain ordered and reachable in both maps',()=>{
  assert.deepEqual(points.map(point=>point.id),['market','bridge','park','lawn']);
  for(const [index,point] of points.entries()){
    assert.deepEqual(routePosition(routeLengths[point.at]),trail[point.at]);
    if(index>0)assert.ok(point.at>points[index-1].at);
  }
  assert.deepEqual(routePosition(-10),trail[0]);
  assert.deepEqual(routePosition(routeEnd+100),trail.at(-1));
});

test('the walking route crosses the river on the bridge deck',()=>{
  const [fromX,fromZ]=trail[2], [toX,toZ]=trail[4];
  assert.ok(fromZ<riverZ(fromX)-width);
  assert.ok(toZ>riverZ(toX)+width);
  assert.equal(fromX,bridge.x);assert.equal(toX,bridge.x);
  for(let z=bridge.z-31;z<=bridge.z+31;z+=.5){
    if(Math.abs(z-riverZ(bridge.x))<=width)assert.ok(bridgeHeight(bridge.x,z)>3.5);
    assert.ok(bridgeHeight(bridge.x,z)>=.28);
  }
  assert.ok(trees.every(tree=>Math.abs(tree.z-riverZ(tree.x))>width));
});

test('the two terrain banks meet the published river points without reversed faces',()=>{
  assert.equal(mapCredit,'https://www.openstreetmap.org/copyright');
  assert.ok(river.length>=10);
  for(let i=1;i<river.length;i++)assert.ok(river[i][0]>river[i-1][0]);
  const material=new MeshBasicMaterial();
  for(const side of [-1,1]){
    const {geometry}=makeTerrain(side,material);
    const position=geometry.getAttribute('position');
    const normal=geometry.getAttribute('normal');
    assert.ok(position.array.every(Number.isFinite));
    for(const [x,z] of landscapeRiver){
      let found=false;
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getX(i)-x)>.001 || Math.abs(position.getZ(i)-z-side*(width+3))>.001)continue;
        assert.ok(normal.getY(i)>.99);
        found=true;break;
      }
      assert.ok(found,'missing bank vertex at '+x);
    }
    geometry.dispose();
  }
  material.dispose();
});

test('the shipped GLB contains deck materials, valid pennant weights and its motion clip',()=>{
  const bytes=readFileSync(new URL('../public/assets/footbridge.glb',import.meta.url));
  assert.equal(bytes.toString('ascii',0,4),'glTF');
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const jsonSize=bytes.readUInt32LE(12);
  const asset=JSON.parse(bytes.toString('utf8',20,20+jsonSize));
  const [skin]=asset.skins;
  assert.equal(skin.joints.length,2);
  const skinnedNode=asset.nodes.findIndex(node=>node.skin===0);
  assert.ok(asset.scenes[asset.scene].nodes.includes(skinnedNode));
  assert.equal(asset.animations[0].name,'River breeze');
  assert.ok(asset.animations[0].channels.some(channel=>skin.joints.includes(channel.target.node)));
  assert.ok(asset.materials.some(mat=>mat.name==='Weathered concrete'));
  assert.ok(asset.materials.some(mat=>mat.name==='River patinated steel'));
  const skinned=asset.meshes.flatMap(mesh=>mesh.primitives).find(primitive=>primitive.attributes.WEIGHTS_0!==undefined);
  assert.ok(skinned);
  const weight=asset.accessors[skinned.attributes.WEIGHTS_0];
  const view=asset.bufferViews[weight.bufferView];
  assert.equal(weight.componentType,5126);
  let offset=20+jsonSize+8+(view.byteOffset??0)+(weight.byteOffset??0);
  for(let i=0;i<weight.count;i++){
    let total=0;
    for(let j=0;j<4;j++)total+=bytes.readFloatLE(offset+j*4);
    assert.ok(Math.abs(total-1)<1e-5);
    offset+=view.byteStride??16;
  }
});

test('the projected route changes height at each ramp edge and deck crest',()=>{
  const center=routeProfile.filter(([x])=>x===bridge.x);
  for(const distance of [-bridge.length/2, -bridge.length/2+bridge.ramp, bridge.length/2-bridge.ramp, bridge.length/2]){
    assert.ok(center.some(([,z])=>z===bridge.z+distance));
  }
  const z=-28;
  const [x1,z1,y1]=center.find(([,at])=>at>=z);
  const [x0,z0,y0]=center.findLast(([,at])=>at<z);
  const fraction=(z-z0)/(z1-z0);
  assert.equal(x0,x1);
  assert.ok(Math.abs(y0+(y1-y0)*fraction-bridgeHeight(x0,z))<1e-9);
});

test('projected ground depth resolves the park tree pair that world Z reverses',()=>{
  const a={x:40.44,z:52.79},b={x:44.38,z:53.18};
  assert.ok(a.z<b.z);
  assert.ok(pixelFootY(a.x,a.z)>pixelFootY(b.x,b.z));
});

test('the 3D route follows the exported deck rather than the design equation',async()=>{
  const glb=readFileSync(new URL('../public/assets/footbridge.glb',import.meta.url));
  const data=glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength);
  const {scene}=await new GLTFLoader().parseAsync(data,'');
  scene.position.set(bridge.x,0,bridge.z);
  const deckHeight=sampleBridgeDeck(scene);
  const meshes=[];
  scene.traverse(object=>{
    if(object.isMesh&&object.material.name.startsWith('Concrete deck '))meshes.push(object);
  });
  const ray=new Raycaster(new Vector3(bridge.x,20,0),new Vector3(0,-1,0));
  for(let z=bridge.z-30.5;z<bridge.z+31;z+=.5){
    ray.ray.origin.z=z;
    const [hit]=ray.intersectObjects(meshes);
    assert.ok(hit);
    assert.ok(Math.abs(deckHeight(bridge.x,z)-hit.point.y)<1e-6);
  }
  assert.equal(deckHeight(bridge.x,bridge.z+32),bridgeHeight(bridge.x,bridge.z+32));
});

test('shipped KTX2 textures match their reproducible inputs receipt',()=>{
  const receipt=JSON.parse(readFileSync(new URL('../atlas/surface-sources.json',import.meta.url)));
  assert.ok(receipt.files.some(({role})=>role==='ao'));
  for(const {file,outputSha256,compressed} of receipt.files){
    const texture=readFileSync(new URL('../public/assets/surfaces/'+file,import.meta.url));
    assert.equal(createHash('sha256').update(texture).digest('hex'),outputSha256,file);
    // The GPU's own formats the map reads first: ETC2 and BC1, each with every mipmap.
    assert.deepEqual(compressed.map(({format})=>format),['etc','bc1'],file);
    for(const {file:name,sha256} of compressed){
      const bytes=readFileSync(new URL('../public/assets/surfaces/'+name,import.meta.url));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256,name);
      assert.equal(bytes.readUInt32LE(28),name.includes('.etc.')?0x9274:0x83F0,name);
    }
  }
});

test('river wave mesh subdivides the channel without shifting its banks',()=>{
  const geometry=makeRiverSurface();
  const position=geometry.getAttribute('position');
  const uv=geometry.getAttribute('uv');
  assert.ok(position.count>1000&&position.count<5000);
  for(const [x,z] of landscapeRiver){
    for(const side of [-1,1]){
      const edge=z+side*width;
      const bank=side===-1?0:1;
      assert.ok(Array.from({length:position.count},(_,i)=>i).some(i=>
        Math.abs(position.getX(i)-x)<.001&&Math.abs(position.getZ(i)-edge)<.001&&uv.getY(i)===bank
      ));
    }
  }
  geometry.computeVertexNormals();
  assert.ok(geometry.getAttribute('normal').getY(44)>.99);
  geometry.dispose();
});
