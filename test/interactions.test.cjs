const test=require('node:test'),assert=require('node:assert/strict');
const {contact,BuddyInteractions}=require('../lib/interactions.cjs');
const physics=require('../lib/physics.cjs');
function buddy(id,x,patch={}){return {id,x,y:400,direction:1,settings:{size:200,speed:50,interactions:true,...patch},motion:{moving:true},stats:{},alive:()=>true,size:()=>({width:230,height:260}),display:()=>({id:1}),bounds:()=>({left:0,right:1800,top:0,bottom:400}),throw(v,x=this.x,y=this.y){this.x=x;this.y=y;this.recovery=null;this.flight=physics.launch(x,y,v,this.bounds());}};}
test('body collision uses swept motion so a fast throw cannot tunnel through a buddy',()=>{
  const a={x:500,y:100,hx:20,hy:60},b={x:250,y:100,hx:20,hy:60};
  const hit=contact(a,b,{...a,x:0},b);assert.equal(hit.swept,true);assert.equal(hit.nx,-1);assert.ok(hit.time>0&&hit.time<1);
  assert.equal(contact({...a,y:500},b,{...a,x:0,y:500},b),null);
});
test('walking buddies separate and turn without being knocked into ragdoll',()=>{
  const a=buddy('a',100),b=buddy('b',180);b.direction=-1;const world=new BuddyInteractions();world.step([a,b],100);
  assert.equal(a.direction,-1);assert.equal(b.direction,1);assert.ok(b.x-a.x>=88);assert.ok(!a.flight&&!b.flight);assert.equal(world.stats.bumps,1);
});
test('throw transfers momentum and angular force to both buddies, with contact cooldown',()=>{
  const a=buddy('a',100),b=buddy('b',300);const world=new BuddyInteractions();a.throw({vx:1600,vy:0});world.step([a,b],100);a.x=225;a.flight.x=225;world.step([a,b],120);
  assert.ok(a.flight&&b.flight);assert.ok(b.flight.vx>800);assert.ok(b.flight.vy<0);assert.ok(a.flight.impact>0&&b.flight.impact>0);assert.notEqual(a.flight.omega,b.flight.omega);assert.equal(world.stats.impacts,1);world.step([a,b],140);assert.equal(world.stats.impacts,1);
  for(let i=0;i<3600&&!b.flight.settled;i++)b.flight=physics.step(b.flight,1/120,b.bounds());assert.equal(b.flight.settled,true);
});
test('disabled interactions, different monitors and held buddies are excluded',()=>{
  for(const mode of ['disabled','display','held']){const a=buddy('a',100),b=buddy('b',150);if(mode==='disabled')b.settings.interactions=false;if(mode==='display')b.display=()=>({id:2});if(mode==='held')a.drag={};a.throw({vx:1500,vy:0});new BuddyInteractions().step([a,b],100);assert.ok(!b.flight);}
});

test('gentle airborne contact bounces without knocking over the other buddy',()=>{
  const a=buddy('a',100),b=buddy('b',180);a.throw({vx:150,vy:0});new BuddyInteractions().step([a,b],100);assert.ok(a.flight.vx<0);assert.ok(!b.flight);
});
test('resetting position does not sweep through unrelated buddies',()=>{
  const a=buddy('a',100),b=buddy('b',600),world=new BuddyInteractions();a.throw({vx:1600,vy:0});world.step([a,b],100);a.x=1000;a.placementRevision=1;world.step([a,b],120);assert.ok(!b.flight);assert.equal(world.stats.impacts,0);
});
