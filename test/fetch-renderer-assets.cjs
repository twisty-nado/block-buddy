// Build-time vendor fetch, pinned so runtime needs only Roblox's asset APIs.
const fs=require('node:fs/promises'),path=require('node:path');
const revision='05bf4f9d93e2ad09b9234b934cdd758f4c4e819b';
(async()=>{
  const response=await fetch(`https://api.github.com/repos/steinann/RoAvatar/git/trees/${revision}?recursive=1`);
  if(!response.ok)throw new Error(`GitHub HTTP ${response.status}`);
  const tree=await response.json();
  const files=tree.tree.filter(f=>f.type==='blob' && (/^public\/assets\/rbxasset\//.test(f.path)||/^public\/assets\/RigR/.test(f.path)));
  let i=0;
  await Promise.all(Array.from({length:6},async()=>{while(i<files.length){const item=files[i++];const r=await fetch(`https://raw.githubusercontent.com/steinann/RoAvatar/${revision}/${item.path}`);if(!r.ok)throw new Error(`${item.path}: HTTP ${r.status}`);const data=Buffer.from(await r.arrayBuffer());if(data.length!==item.size)throw new Error('Asset length mismatch');const target=path.join(__dirname,'../ui/avatar-assets',item.path.slice('public/assets/'.length));await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,data);}}));
  console.log(`Vendored ${files.length} renderer resources from ${revision}`);
})().catch(e=>{console.error(e);process.exit(1);});
