const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const hosts = new Set(['assetdelivery.roblox.com','contentdelivery.roblox.com','avatar.roblox.com','catalog.roblox.com','economy.roblox.com','apis.roblox.com']);
function validateURL(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !(hosts.has(url.hostname) || /(^|\.)rbxcdn\.com$/.test(url.hostname))) throw new Error('Avatar resource URL is not allowed');
  return url;
}
function createAssetProxy(cacheDir,{fetcher=fetch,onAuthRequired=()=>{}}={}) {
  const pending=new Map(); let active=0; const queue=[];
  async function download(url,headers) {
    let current=validateURL(url);
    for(let redirects=0;redirects<6;redirects++) {
      const response=await fetcher(current,{headers:current.hostname==='assetdelivery.roblox.com'?headers:{},redirect:'manual',credentials:current.hostname==='assetdelivery.roblox.com'?'include':'omit',signal:AbortSignal.timeout(25000)});
      if([401,403].includes(response.status))onAuthRequired();
      if([301,302,303,307,308].includes(response.status)){current=validateURL(new URL(response.headers.get('location'),current).href);continue;}
      const chunks=[];let size=0;
      for await(const chunk of response.body){size+=chunk.length;if(size>64*1024*1024)throw new Error('Avatar asset exceeds 64 MB');chunks.push(chunk);}
      const buffer=Buffer.concat(chunks);
      let type=response.headers.get('content-type') || 'application/octet-stream';
      if(buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))type='image/png';
      else if(buffer[0]===255 && buffer[1]===216)type='image/jpeg';
      return {status:response.status,headers:{'content-type':type},body:buffer.toString('base64')};
    }
    throw new Error('Too many avatar asset redirects');
  }
  async function task(url,headers) {
    const key=crypto.createHash('sha256').update(JSON.stringify([url,headers])).digest('hex');
    const file=path.join(cacheDir,`${key}.json`);
    try {const stat=await fs.stat(file);if(Date.now()-stat.mtimeMs<24*3600*1000)return JSON.parse(await fs.readFile(file,'utf8'));}catch{}
    const result=await download(url,headers);
    if(result.status===200){await fs.mkdir(cacheDir,{recursive:true});await fs.writeFile(file,JSON.stringify(result));}
    return result;
  }
  return async function proxy(input) {
    if(!input || typeof input.url!=='string')throw new Error('Missing avatar resource URL');
    const url=validateURL(input.url).href,headers={};
    // Preserve format negotiation, but never accept credentials or write requests.
    for(const [key,value] of Object.entries(input.headers || {}))if(['roblox-assetformat','roblox-browser-asset-request','accept'].includes(key.toLowerCase()) && typeof value==='string')headers[key.toLowerCase()]=value.slice(0,256);
    const identity=JSON.stringify([url,headers]);if(pending.has(identity))return pending.get(identity);
    const promise=(async()=>{if(active>=8)await new Promise(resolve=>queue.push(resolve));active++;try{return await task(url,headers);}finally{active--;queue.shift()?.();}})();
    pending.set(identity,promise);try{return await promise;}finally{pending.delete(identity);}
  };
}
module.exports={createAssetProxy,validateURL};
