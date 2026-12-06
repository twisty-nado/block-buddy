const {test}=require('node:test');
const assert=require('node:assert/strict');
const {limits,releaseVelocity,launch,step}=require('../lib/physics.cjs');
test('flick uses recent cursor motion, not the total drag distance',()=>{
  const velocity=releaseVelocity([{x:0,y:300,t:0},{x:30,y:280,t:20},{x:60,y:260,t:40},{x:90,y:240,t:60}],60);
  assert.ok(Math.abs(velocity.vx-1500)<1);assert.ok(Math.abs(velocity.vy+1000)<1);
  assert.deepEqual(releaseVelocity([{x:90,y:240,t:200},{x:90,y:240,t:240}],240),{vx:0,vy:0});
});
test('throw velocity is bounded even when mouse samples arrive almost simultaneously',()=>{
  const v=releaseVelocity([{x:0,y:0,t:0},{x:2000,y:-2000,t:10}],10,2.5);assert.equal(v.vx,2800);assert.equal(v.vy,-2800);
});
test('physics respects negative-coordinate monitors and configured taskbar clearance',()=>{
  assert.deepEqual(limits({x:-1920,y:-200,width:1920,height:1080},300,350,50),{left:-1920,right:-300,top:-200,bottom:480});
});
test('walls and floor bounce without leaving the work area',()=>{
  const b={left:-1000,right:0,top:0,bottom:600};let p=launch(-5,590,{vx:1600,vy:900},b);
  p=step(p,1/60,b);assert.ok(p.vx<0);assert.ok(p.vy<0);assert.ok(p.x>=b.left && p.x<=b.right);assert.ok(p.y<=b.bottom);
});
test('a thrown buddy loses energy, settles, and can be grabbed again',()=>{
  const b={left:0,right:1600,top:0,bottom:700};let p=launch(600,100,{vx:1700,vy:-1100},b);
  for(let i=0;i<1800 && !p.settled;i++)p=step(p,1/120,b);
  assert.equal(p.settled,true);assert.equal(p.y,b.bottom);assert.equal(p.vx,0);
  assert.equal(launch(p.x,p.y,{vx:-800,vy:-800},b).settled,false);
});
test('free flight is consistent at 60 Hz and 144 Hz',()=>{
  const b={left:-10000,right:10000,top:-10000,bottom:10000};
  const at=hz=>{let p=launch(0,0,{vx:1000,vy:-1000},b);for(let i=0;i<hz;i++)p=step(p,1/hz,b);return p;};
  assert.ok(Math.abs(at(60).x-at(144).x)<1);assert.ok(Math.abs(at(60).y-at(144).y)<.1);
});
