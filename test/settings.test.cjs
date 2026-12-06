const {test}=require('node:test');
const assert=require('node:assert/strict');
const {sanitize,advance,defaults}=require('../lib/settings.cjs');
const {safeURL}=require('../lib/roblox.cjs');
test('corrupt persisted settings cannot create invalid native window dimensions',()=>{
  const s=sanitize({size:Infinity,opacity:0,speed:-12,roam:'false',source:'file://secret',rig:'bad',bottomOffset:9000});
  assert.equal(s.size,defaults.size);assert.equal(s.opacity,.2);assert.equal(s.speed,0);assert.equal(s.roam,true);assert.equal(s.source,'avatar');assert.equal(s.rig,'R15');assert.equal(s.bottomOffset,500);
});
test('roaming bounces within a monitor with negative desktop coordinates',()=>{
  const area={x:-1920,width:1920};
  assert.deepEqual(advance(-310,1,150,.1,area,300),{x:-300,direction:-1});
  assert.deepEqual(advance(-1918,-1,150,.1,area,300),{x:-1920,direction:1});
});
test('resume from a stalled frame cannot teleport the pet',()=>{
  assert.equal(advance(500,1,100,30,{x:0,width:1920},300).x,510);
});
test('Roblox resources cannot redirect into local services or leak key via lookalike host',()=>{
  for(const url of ['http://t0.rbxcdn.com/a','https://rbxcdn.com.evil.test/a','https://127.0.0.1/a','file:///etc/passwd','https://users.roblox.com@evil.test/','https://t0.rbxcdn.com:8443/'])assert.throws(()=>safeURL(url));
  assert.equal(safeURL('https://tr.rbxcdn.com/avatar').hostname,'tr.rbxcdn.com');
});
