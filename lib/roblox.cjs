const allowed = new Set(['users.roblox.com','avatar.roblox.com','thumbnails.roblox.com']);
function safeURL(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || !(allowed.has(u.hostname) || /(^|\.)rbxcdn\.com$/.test(u.hostname))) throw new Error('Unsupported Roblox resource URL');
  return u;
}
async function request(url, options = {}, binary = false) {
  let u = safeURL(url);
  for (let i=0; i<5; i++) {
    // Credentials are sent only to the API, never to redirected CDN hosts.
    const headers = { ...options.headers };
    if (u.hostname !== 'thumbnails.roblox.com') delete headers['x-api-key'];
    const response = await fetch(u, { ...options, headers, redirect:'manual', signal:AbortSignal.timeout(20000) });
    if ([301,302,303,307,308].includes(response.status)) { u = safeURL(new URL(response.headers.get('location'),u).href); continue; }
    if (!response.ok) throw new Error(response.status === 429 ? 'Roblox is rate limiting requests. Try again shortly.' : `Roblox returned HTTP ${response.status}${[401,403].includes(response.status) ? '. This resource requires permission or an Open Cloud API key.' : '.'}`);
    const chunks = []; let bytes=0;
    for await (const chunk of response.body) { bytes += chunk.length; if (bytes>40*1024*1024) throw new Error('Roblox resource exceeds 40 MB'); chunks.push(chunk); }
    const data = Buffer.concat(chunks);
    return binary ? { data, type: response.headers.get('content-type') || 'application/octet-stream' } : JSON.parse(data.toString());
  }
  throw new Error('Too many Roblox redirects');
}
async function dataURL(url) { const r=await request(url,{},true); return `data:${r.type.split(';')[0]};base64,${r.data.toString('base64')}`; }
async function profile(input) {
  input = String(input).trim().replace(/^@/,'');
  if (!input || input.length>32) throw new Error('Enter a Roblox username or numeric user ID.');
  let user;
  if (/^\d+$/.test(input)) user=await request(`https://users.roblox.com/v1/users/${input}`);
  else {
    const result=await request('https://users.roblox.com/v1/usernames/users',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usernames:[input],excludeBannedUsers:false})});
    user=result.data?.[0];
  }
  if (!user?.id) throw new Error('No Roblox user found. Use the username, not the display name.');
  const [details, thumbnail]=await Promise.all([
    request(`https://avatar.roblox.com/v4/avatar/users/${user.id}?selectionTypes=0&selectionTypes=1&selectionTypes=2&selectionTypes=3&selectionTypes=4&selectionTypes=5&selectionTypes=6`),
    request(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${user.id}&size=420x420&format=Png&isCircular=false`)
  ]);
  const thumb=thumbnail.data?.[0];
  const avatar=details.avatarModel || details;
  return { id:user.id, name:user.name, displayName:user.displayName || user.name, avatar, portrait:thumb?.state === 'Completed' && thumb.imageUrl ? await dataURL(thumb.imageUrl) : null,
    animations:(avatar.assets || []).filter(a=>/Animation$/.test(a.assetType?.name || '')) };
}
async function snapshot(userId, apiKey) {
  if (!Number.isSafeInteger(userId) || userId<1) throw new Error('Load a Roblox profile first.');
  if (!apiKey?.trim()) throw new Error('Enter an Open Cloud API key with thumbnails:read permission.');
  let info;
  for (let i=0;i<8;i++) {
    info=await request(`https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${userId}`,{headers:{'x-api-key':apiKey.trim()}});
    if(info.state === 'Completed' && info.imageUrl) break;
    if (!['Pending','InReview'].includes(info.state)) throw new Error(`3D thumbnail unavailable (${info.state || 'unknown state'}).`);
    await new Promise(r=>setTimeout(r,1200));
  }
  if (!info?.imageUrl) throw new Error('3D thumbnail is still generating. Try again later.');
  const manifest = await request(info.imageUrl);
  // CDN manifests use either full URLs or Roblox content hashes.
  const cdn = value => { if (typeof value!=='string' || !value) throw new Error('Incomplete Roblox 3D manifest'); return value.startsWith('https://') ? value : /^[a-f\d]{32,64}$/i.test(value) ? `https://t0.rbxcdn.com/${value}` : (()=>{throw new Error('Unsupported CDN asset reference');})(); };
  const obj=(await request(cdn(manifest.obj),{},true)).data.toString();
  const mtl=manifest.mtl ? (await request(cdn(manifest.mtl),{},true)).data.toString() : '';
  const textures={};
  for(const texture of (manifest.textures || []).slice(0,32)) textures[texture]=await dataURL(cdn(texture));
  return { obj, mtl, textures };
}
module.exports = { profile, snapshot, safeURL };
