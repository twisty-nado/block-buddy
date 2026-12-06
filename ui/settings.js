const $=id=>document.getElementById(id);
let state,clipNames=[];
const numberKeys=['size','opacity','speed','bottomOffset','facing','throwStrength','bounce','gravity','ragdollStrength','lightingStrength'];
const valueLabel=(key,value)=>['opacity','bounce','lightingStrength'].includes(key)?`${Math.round(value*100)}%`:['throwStrength','ragdollStrength'].includes(key)?`${Number(value).toFixed(1)}×`:key==='gravity'?`${value} px/s²`:key==='speed'?`${value} px/s`:key==='facing'?`${value}°`:`${value} px`;
function showAuth(auth){$('auth-status').textContent=auth?.required?'Roblox requires authentication for this avatar. Sign in, then reload.':auth?.user?`Signed in as @${auth.user.name}`:'Some avatar meshes and textures require Roblox sign-in.';$('sign-out').hidden=!auth?.user;$('sign-in').textContent=auth?.user?'Switch account':'Sign in to Roblox';}
function notify(message){$('notice').textContent=message;$('notice').hidden=false;clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('notice').hidden=true,12000);}
function status(value){
  if(typeof value==='object'){clipNames=value.clips || [];value=value.message;animationOptions();}
  $('status').textContent=value;
}
function animationOptions(){
  if(!state)return;const source=state.settings.source;
  const options=source==='demo'?[['auto','Automatic · idle / walk'],['idle','Idle'],['walk','Walk'],['wave','Wave'],['dance','Dance']]:(source==='glb'||source==='avatar')?[['auto','Automatic · idle / walk'],...clipNames.map(n=>[n,n])]:[['auto','No avatar animation available']];
  $('animation').replaceChildren(...options.map(([value,label])=>new Option(label,value)));
  $('animation').value=options.some(([v])=>v===state.settings.animation)?state.settings.animation:'auto';
  $('animation').disabled=source==='portrait'||source==='snapshot';
  $('animation-note').textContent=source==='avatar'?'Roblox animation assets played on the selected rig. Automatic switches between idle and walk.':source==='demo'?'Built-in demo animations.':source==='glb'?'Plays animation clips embedded in your imported model.':'This source does not contain a playable animation rig.';
}
function render(next){
  state=next;clipNames=next.clips || [];
  $('buddy-select').replaceChildren(...(next.roster||[]).map(b=>new Option(`${b.name} · ${b.rig}`,b.id)));$('buddy-select').value=next.selectedBuddyId;$('remove-buddy').disabled=(next.roster||[]).length<=1;$('add-buddy').disabled=(next.roster||[]).length>=6;
  showAuth(next.auth);
  const version=next.application?.version||'';$('sidebar-version').textContent=`Version ${version}`;$('about-version').textContent=`Version ${version}`;$('update-version').textContent=`Installed version ${version}`;
  $('buddy-count').textContent=`${next.roster.length} / 6`;
  if(next.application?.updates)renderUpdates(next.application.updates);
  const s=state.settings;
  for(const key of numberKeys){$(key).value=s[key];$(`${key}-value`).textContent=valueLabel(key,s[key]);}
  for(const key of ['roam','throwEnabled','ragdoll','randomBehavior','interactions','nameTags','paused','desktopLighting','alwaysOnTop','clickThrough'])$(key).checked=s[key];
  for(const key of ['source','rig','frameLimit'])$(key).value=s[key];
  $('rig').disabled=!['demo','avatar'].includes(s.source);
  if(document.activeElement!==$('username'))$('username').value=s.username;
  $('snapshot-options').hidden=s.source!=='snapshot';
  $('displayId').replaceChildren(new Option('Primary monitor',''),...state.displays.map(d=>new Option(d.label,d.id)));$('displayId').value=s.displayId;
  const profile=state.profile;
  $('portrait').hidden=!profile?.portrait;$('portrait-placeholder').hidden=!!profile?.portrait;
  if(profile?.portrait)$('portrait').src=profile.portrait;
  $('profile-name').textContent=profile?profile.displayName:'Meet your block buddy';
  $('profile-detail').textContent=profile?`@${profile.name} · ${profile.avatar.playerAvatarType} · ID ${profile.id}`:'Start with the animated demo, or find a Roblox profile.';
  $('assets').replaceChildren(...(profile?.animations?.length?profile.animations.map(a=>`${a.assetType.name}: ${a.name} (${a.id})`):[profile?'No equipped animation assets on this profile.':'Load a profile to see its animation pack.']).map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
  animationOptions();status(state.status);
}
async function busy(button,fn){button.disabled=true;try{return await fn();}catch(e){notify(e.message.replace(/^Error invoking remote method '[^']+': Error: /,''));}finally{button.disabled=button.id==='remove-buddy'?(state?.roster?.length||0)<=1:button.id==='add-buddy'?(state?.roster?.length||0)>=6:false;}}
for(const key of [...numberKeys,'frameLimit','source','rig','animation','displayId','roam','throwEnabled','ragdoll','randomBehavior','interactions','nameTags','paused','desktopLighting','alwaysOnTop','clickThrough']){
  $(key).addEventListener('change',async()=>{const value=(numberKeys.includes(key)||key==='frameLimit')?Number($(key).value):$(key).type==='checkbox'?$(key).checked:$(key).value;try{await window.buddy.update({[key]:value});}catch(e){notify(e.message);}});
  if(numberKeys.includes(key))$(key).addEventListener('input',()=>{$(`${key}-value`).textContent=valueLabel(key,$(key).value);});
}
$('profile-form').addEventListener('submit',e=>{e.preventDefault();busy($('load'),async()=>{await window.buddy.loadProfile($('username').value);await window.buddy.update({source:'avatar',animation:'auto'});});});
$('snapshot').onclick=()=>busy($('snapshot'),async()=>{await window.buddy.loadSnapshot($('api-key').value);$('api-key').value='';});
$('import').onclick=()=>busy($('import'),()=>window.buddy.importModel());
$('quit').onclick=()=>window.buddy.quit();
$('sign-in').onclick=()=>busy($('sign-in'),()=>window.buddy.signIn());
$('sign-out').onclick=()=>busy($('sign-out'),()=>window.buddy.signOut());
$('reload').onclick=()=>busy($('reload'),()=>window.buddy.reloadAvatar());
window.buddy.onAuth(showAuth);
$('buddy-select').onchange=()=>window.buddy.selectBuddy($('buddy-select').value).catch(e=>notify(e.message));
$('add-buddy').onclick=()=>busy($('add-buddy'),()=>window.buddy.addBuddy());
$('remove-buddy').onclick=()=>busy($('remove-buddy'),()=>window.buddy.removeBuddy());
window.buddy.onState(render);window.buddy.onStatus(status);window.buddy.getState().then(render).catch(e=>notify(e.message));

const pages={characters:['Characters','Your Roblox avatars, at home on your desktop.'],behavior:['Behavior','Animation, wandering and a little playful chaos.'],appearance:['Appearance','Make each buddy feel at home on your screen.'],updates:['Updates','The latest features and fixes for Block Buddy.'],about:['About','A little company for your desktop.']};
function selectPage(page){if(!pages[page])return;for(const key of Object.keys(pages))$(`page-${key}`).hidden=key!==page;for(const button of document.querySelectorAll('[data-page]')){const selected=button.dataset.page===page;button.classList.toggle('selected',selected);button.setAttribute('aria-current',selected?'page':'false');}$('page-title').textContent=pages[page][0];$('page-description').textContent=pages[page][1];document.querySelector('main').scrollTop=0;}
for(const button of document.querySelectorAll('[data-page]'))button.onclick=()=>selectPage(button.dataset.page);
for(const toggle of document.querySelectorAll('input[type=checkbox]'))toggle.setAttribute('role','switch');
function renderUpdates(update){
  const titles={idle:'Ready when you are',checking:'Checking for updates',current:'You’re up to date',available:'A new version is available',downloading:'Downloading your update',downloaded:'Ready to install',error:'Couldn’t complete the update',unavailable:'Install Block Buddy to get updates'};
  $('update-title').textContent=titles[update.phase]||'Updates';$('update-message').textContent=update.message;
  $('check-updates').disabled=!update.installed||['checking','downloading','downloaded'].includes(update.phase);
  $('download-update').hidden=update.phase!=='available';$('install-update').hidden=update.phase!=='downloaded';
  $('auto-updates').checked=update.autoCheck;$('auto-updates').disabled=!update.installed;
  $('update-progress').hidden=update.phase!=='downloading';$('update-progress').value=update.progress||0;
  $('last-checked').textContent=update.checkedAt?`Last checked ${new Date(update.checkedAt).toLocaleString()}`:'';
  $('update-badge').hidden=!['available','downloaded'].includes(update.phase);
}
$('check-updates').onclick=()=>busy($('check-updates'),async()=>renderUpdates(await window.buddy.checkUpdates()));
$('download-update').onclick=()=>busy($('download-update'),async()=>renderUpdates(await window.buddy.downloadUpdate()));
$('install-update').onclick=()=>busy($('install-update'),()=>window.buddy.installUpdate());
$('auto-updates').onchange=()=>window.buddy.updatePreferences($('auto-updates').checked).catch(e=>notify(e.message));
$('view-releases').onclick=()=>window.buddy.openProjectLink('releases').catch(e=>notify(e.message));
$('view-source').onclick=()=>window.buddy.openProjectLink('source').catch(e=>notify(e.message));
window.buddy.onUpdates(renderUpdates);
