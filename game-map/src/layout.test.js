import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { MeshBasicMaterial } from 'three';
import {
  bridge, bridgeHeight, mapCredit, points, river, riverZ, routeEnd,
  routeLengths, routePosition, trail, trees, width,
} from './layout.js';
import { landscapeRiver, makeTerrain } from './terrain.js';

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
