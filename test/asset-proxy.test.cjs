const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createAssetProxy,validateURL}=require('../lib/asset-proxy.cjs');
test('avatar URLs reject local files and lookalike hosts',()=>{
  assert.equal(validateURL('https://contentdelivery.roblox.com/v1/bytes/sc0/mesh').hostname,'contentdelivery.roblox.com');
  for(const url of ['file:///C:/private','https://localhost/','https://assetdelivery.roblox.com.evil.test/','https://assetdelivery.roblox.com:444/'])assert.throws(()=>validateURL(url));
});
test('format headers survive, browser credentials stay with asset delivery, and errors are retried',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'buddy-proxy-'));let calls=0,required=0;
  const proxy=createAssetProxy(dir,{onAuthRequired:()=>required++,fetcher:async(url,options)=>{calls++;assert.equal(options.credentials,'include');assert.equal(options.headers['roblox-assetformat'],'avatar_meshpart_head');assert.equal(options.headers.cookie,undefined);return new Response('denied',{status:401});}});
  const input={url:'https://assetdelivery.roblox.com/v2/asset?id=123',headers:{'Roblox-AssetFormat':'avatar_meshpart_head',cookie:'never forward'}};
  assert.equal((await proxy(input)).status,401);assert.equal((await proxy(input)).status,401);assert.equal(calls,2);assert.equal(required,2);await fs.rmdir(dir);
});
test('asset redirects strip credentials and cannot redirect outside Roblox',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'buddy-proxy-'));let calls=0;
  const proxy=createAssetProxy(dir,{fetcher:async(url,options)=>{calls++;if(calls===1)return new Response(null,{status:302,headers:{location:'https://t0.rbxcdn.com/public-mesh'}});assert.equal(options.credentials,'omit');assert.deepEqual(options.headers,{});return new Response('mesh');}});
  const result=await proxy({url:'https://assetdelivery.roblox.com/v1/asset?id=123'});assert.equal(Buffer.from(result.body,'base64').toString(),'mesh');assert.equal(calls,2);
  for(const file of await fs.readdir(dir))await fs.unlink(path.join(dir,file));await fs.rmdir(dir);
});
