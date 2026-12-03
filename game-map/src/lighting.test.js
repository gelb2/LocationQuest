import assert from 'node:assert/strict';
import test from 'node:test';
import { bridge, riverZ, width } from './layout.js';
import { pixelFace, profiles, projectShadow } from './lighting.js';
import { foamCount, sampleFoam } from './river-foam.js';

test('day and dusk project their ground shadow away from the sun',()=>{
  const [x,z]=[27,43];
  const height=12;
  for(const {sun} of [profiles.day,profiles.dusk]){
    const [sx,sy,sz]=sun.position;
    assert.ok(sy>0);
    const [a,b]=projectShadow(x,z,height,sun.position);
    assert.ok(Math.abs((x-a)*sy-height*sx)<1e-9);
    assert.ok(Math.abs((z-b)*sy-height*sz)<1e-9);
  }
  const day=projectShadow(x,z,height,profiles.day.sun.position);
  const dusk=projectShadow(x,z,height,profiles.dusk.sun.position);
  assert.ok(Math.hypot(dusk[0]-x,dusk[1]-z)>Math.hypot(day[0]-x,day[1]-z));
  assert.equal(profiles.day.lamps.intensity,0);
  assert.ok(profiles.dusk.lamps.intensity>0);
});

test('pixel wall material lights the sun-facing plane and clamps highlights',()=>{
  for(const dusk of [false,true]){
    assert.ok(pixelFace('#8a7862',.75,dusk)>pixelFace('#8a7862',-.4,dusk));
    assert.equal(pixelFace('#ffffff',1,dusk),'#ffffff');
  }
});

test('bounded shore foam stays in the river and away from the bridge',()=>{
  const positions=new Float32Array(foamCount*3);
  const alphas=new Float32Array(foamCount);
  const checkPositions=new Float32Array(positions.length);
  const checkAlphas=new Float32Array(alphas.length);
  assert.equal(foamCount,profiles.foam.capacity);
  for(let second=0;second<90;second+=.25){
    sampleFoam(second,positions,alphas);
    for(let i=0;i<foamCount;i++){
      const offset=i*3;
      const x=positions[offset],y=positions[offset+1],z=positions[offset+2];
      assert.ok(Math.abs(x-bridge.x)>bridge.width/2);
      assert.ok(Math.abs(z-riverZ(x))<width);
      assert.ok(y>profiles.water.height+.167);
      assert.ok(alphas[i]>=0&&alphas[i]<=Math.fround(profiles.foam.opacity));
    }
  }
  sampleFoam(10,positions,alphas);
  sampleFoam(10,checkPositions,checkAlphas);
  assert.deepEqual(positions,checkPositions);
  assert.deepEqual(alphas,checkAlphas);
});
