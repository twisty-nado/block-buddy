const defaults = Object.freeze({ source: 'avatar', avatarLoaderVersion:1, rig: 'R15', size: 240, opacity: 1, speed: 36, roam: true, throwEnabled:true,throwStrength:1,bounce:.55,gravity:1800,ragdoll:true,ragdollStrength:1,randomBehavior:true,desktopLighting:false,lightingStrength:.65,frameLimit:60,interactions:true,paused:false,nameTags:true,alwaysOnTop: true, clickThrough: false, bottomOffset: 0, displayId: '', username: '', animation: 'auto', facing: 0, modelPath: '' });
function sanitize(input = {}) {
  const out = { ...defaults };
  for (const key of ['nameTags','paused','roam', 'throwEnabled','ragdoll','randomBehavior','desktopLighting','interactions','alwaysOnTop', 'clickThrough']) if (typeof input[key] === 'boolean') out[key] = input[key];
  for (const [key, min, max] of [['frameLimit',0,240],['size',100,500],['opacity',0.2,1],['speed',0,150],['bottomOffset',-100,500],['facing',-180,180],['throwStrength',.2,2.5],['bounce',0,.9],['gravity',500,3500],['ragdollStrength',.2,2],['lightingStrength',0,1]]) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key])) out[key] = Math.min(max, Math.max(min, input[key]));
  }
  for (const [key, choices] of Object.entries({ source:['avatar','demo','portrait','snapshot','glb'], rig:['R6','R15'] })) if (choices.includes(input[key])) out[key] = input[key];
  for (const key of ['displayId','username','animation','modelPath']) if (typeof input[key] === 'string') out[key] = input[key].slice(0,2048);
  return out;
}
function advance(x, direction, speed, dt, area, width) {
  const min = area.x, max = Math.max(min, area.x + area.width - width);
  const next = x + direction * speed * Math.min(dt, 0.1);
  return { x: Math.max(min, Math.min(max, next)), direction: next >= max ? -1 : next <= min ? 1 : direction };
}
module.exports = { defaults, sanitize, advance };
