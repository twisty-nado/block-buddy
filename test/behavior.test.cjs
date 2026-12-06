const {test}=require('node:test'),assert=require('node:assert/strict');
const {WanderBrain}=require('../lib/behavior.cjs');
const {createJoint,stepJoint,smoothstep}=require('../lib/ragdoll.cjs');
const {launch,step}=require('../lib/physics.cjs');
const {average}=require('../lib/desktop-lighting.cjs');
test('varied behavior pauses, walks, turns and chooses only available gestures',()=>{
  let seed=99;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};const brain=new WanderBrain(random);const states=new Set();let turns=0;
  for(let i=0;i<4000;i++){const value=brain.tick(.05,{clips:['idle','walk','dance1']});states.add(value.animation||brain.mode);if(value.turn)turns++;assert.ok(['','dance1'].includes(value.animation));}
  assert.ok(states.has('walk')&&states.has('idle')&&states.has('dance1'));assert.ok(turns>0);brain.resume();assert.equal(brain.tick(.05).moving,true);
});
test('turning randomness off gives continuous walking, and disabling roam gives idle',()=>{
  const brain=new WanderBrain();assert.equal(brain.tick(20,{random:false}).moving,true);assert.equal(brain.tick(20,{enabled:false}).moving,false);
});
test('ragdoll joints react to acceleration and impacts and stay inside joint limits',()=>{
  let j=createJoint('LeftShoulder');for(let i=0;i<1200;i++)j=stepJoint(j,1/240,{gx:12,gy:-10,omega:6,angle:i/100,impact:2,impactId:Math.floor(i/100)});
  assert.ok(Math.abs(j.z)>.1);assert.ok(Math.abs(j.z)<=2.15);assert.ok(Number.isFinite(j.x)&&Number.isFinite(j.vx));
  for(let i=0;i<1200;i++)j=stepJoint(j,1/240,{recovering:true,getUpProgress:1});assert.ok(Math.abs(j.z)<.05);
  assert.equal(createJoint('Right Knee').kind,'knee');assert.equal(smoothstep(0),0);assert.equal(smoothstep(1),1);
});
test('throw impacts produce finite rotation and g forces',()=>{
  const bounds={left:0,right:1000,top:0,bottom:700};let body=launch(990,680,{vx:1800,vy:1000},bounds);body=step(body,1/60,bounds);
  assert.ok(body.impactId>0);assert.ok(body.impact>0);assert.ok(Math.abs(body.angle)>0);assert.ok(Number.isFinite(body.omega));assert.ok(Math.abs(body.gx)<=25&&Math.abs(body.gy)<=25);
});
test('desktop color sampling reads BGRA and clamps the sample to the image',()=>{
  const pixels=Buffer.alloc(4*4*4);for(let i=0;i<pixels.length;i+=4){pixels[i]=0;pixels[i+1]=0;pixels[i+2]=255;pixels[i+3]=255;}
  assert.deepEqual(average(pixels,4,4,{x:-100,y:-50,width:1000,height:1000}),[1,0,0]);
});
