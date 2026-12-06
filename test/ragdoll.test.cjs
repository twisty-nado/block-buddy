const test=require('node:test'),assert=require('node:assert/strict');
const {stepJoint,createJoint,JOINT_LIMITS}=require('../lib/ragdoll.cjs');
const {launch,step,shapeGeometry}=require('../lib/physics.cjs');
test('knees and elbows are hinges under extreme impacts',()=>{
  for(const name of ['LeftKnee','RightKnee','LeftElbow','RightElbow']){
    let j=createJoint(name);for(let i=0;i<1000;i++){
      j=stepJoint(j,1/60,{airborne:true,omega:Math.sin(i)*8,angle:i/20,impulseX:Math.cos(i)*3500,impulseY:-3000,impactId:i});
      const l=JOINT_LIMITS[j.kind];assert.ok(j.x>=l.x[0]&&j.x<=l.x[1]);assert.ok(j.z>=l.z[0]&&j.z<=l.z[1]);
    }
  }
});
test('gravity bends hanging limbs, reverses correctly with facing, and does not torque free fall',()=>{
  const run=motion=>{let j=createJoint('LeftShoulder');for(let i=0;i<30;i++)j=stepJoint(j,1/60,{angle:.8,gravity:1800,...motion});return j;};
  assert.ok(run({dragging:true}).z<-.1);assert.ok(run({dragging:true,rollSign:-1}).z>.1);assert.equal(run({airborne:true}).z,0);
  assert.ok(Math.abs(run({gravity:2500}).z)>Math.abs(run({gravity:600}).z));
});
test('collision impulse reaches the joints once, independently of later frame acceleration',()=>{
  const j=stepJoint(createJoint('RightShoulder'),1/60,{airborne:true,impulseX:1800,impulseY:-1200,impactId:2});assert.ok(j.vz>0);
  const repeated=stepJoint(j,0,{impulseX:1800,impulseY:-1200,impactId:2});assert.equal(repeated.vz,j.vz);
});
const bounds={left:0,right:1600,top:0,bottom:700},shape={halfWidth:55,halfHeight:122,centerX:138,centerY:186,windowWidth:276,windowHeight:312};
test('rotated body extents determine screen contacts rather than window padding',()=>{
  const upright=shapeGeometry(bounds,0,shape),sideways=shapeGeometry(bounds,Math.PI/2,shape);assert.ok(upright.bounds.left<0);assert.ok(sideways.bounds.bottom>upright.bounds.bottom+60);
  let f=launch(0,250,{vx:-1800,vy:0},bounds);f.angle=.6;for(let i=0;i<45;i++)f=step(f,1/240,bounds,{shape});assert.ok(f.impulseX>0);assert.ok(f.vx>0);assert.notEqual(f.omega,launch(0,250,{vx:-1800,vy:0},bounds).omega);
});
test('rotating bodies settle after edge impacts at both refresh rates',()=>{
  for(const hz of [60,144]){let f=launch(800,250,{vx:1700,vy:-1300},bounds);for(let i=0;i<hz*15&&!f.settled;i++)f=step(f,1/hz,bounds,{shape});assert.ok(f.settled);assert.equal(f.omega,0);assert.ok(Number.isFinite(f.angle));}
});
