const {app,BrowserWindow,ipcMain,screen,Tray,Menu,nativeImage,dialog,globalShortcut,session,nativeTheme,shell}=require('electron');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {sanitize,defaults}=require('./lib/settings.cjs');
const {BuddyWindow}=require('./lib/buddy-window.cjs');
const {BuddyInteractions}=require('./lib/interactions.cjs');
const interactions=new BuddyInteractions();
const {DesktopLighting}=require('./lib/desktop-lighting.cjs');
const {createAssetProxy}=require('./lib/asset-proxy.cjs');
const roblox=require('./lib/roblox.cjs');
const {Updates}=require('./lib/updates.cjs');
const flags=new Set(process.argv.slice(1));
const isolated=flags.has('--smoke-test')||flags.has('--avatar-smoke')||flags.has('--shutdown-check');
const verifying=isolated||flags.has('--verify-signed-in')||flags.has('--verify-motion')||flags.has('--verify-features')||flags.has('--verify-performance')||flags.has('--verify-interactions')||flags.has('--verify-nametags')||flags.has('--verify-native-drag')||flags.has('--verify-idle')||flags.has('--verify-ui')||flags.has('--verify-upgrade');
if(isolated)app.setPath('userData',path.join(__dirname,'smoke-output','user-data'));else app.setPath('userData',path.join(app.getPath('appData'),'roblox-desktop-pet'));
const settingsPath=()=>path.join(app.getPath('userData'),'settings.json');
let buddies=[],selectedId='',settingsWindow,tray,loginWindow,robloxSession,proxy,sampler,watchdog,updates,quitting=false,authUser=null,authRequired=false,originalConfig=null;
const selected=()=>buddies.find(b=>b.id===selectedId)||buddies[0];
const senderBuddy=event=>buddies.find(b=>b.alive()&&b.window.webContents===event.sender);
function authorized(event){return !quitting&&((settingsWindow&&!settingsWindow.isDestroyed()&&event.sender===settingsWindow.webContents)||!!senderBuddy(event));}
function target(event){return senderBuddy(event)||selected();}
function roster(){return buddies.map(b=>({id:b.id,username:b.settings.username,rig:b.settings.rig,name:b.profile?.displayName||b.settings.username||'New buddy'}));}
function payload(buddy=selected()){return {application:{version:app.getVersion(),updates:updates?.snapshot()},buddyId:buddy.id,selectedBuddyId:selectedId,roster:roster(),settings:buddy.settings,profile:buddy.profile,snapshot:buddy.snapshot,model:buddy.model,status:buddy.status,clips:buddy.clips,assetRevision:buddy.assetRevision,displays:screen.getAllDisplays().map(d=>({id:String(d.id),label:d.label||`Display ${d.id}`,workArea:d.workArea,hz:d.displayFrequency})),auth:{user:authUser,required:authRequired}};}
function persist(){if(!selected())return;const value={...selected().settings,selectedBuddyId:selectedId,performancePolicyVersion:1,buddies:buddies.map(b=>({id:b.id,settings:b.settings}))};fs.mkdirSync(app.getPath('userData'),{recursive:true});fs.writeFileSync(settingsPath(),JSON.stringify(value,null,2));}
function broadcast(buddy){if(quitting)return;if(buddy)buddy.send(payload(buddy));else for(const b of buddies)b.send(payload(b));if(settingsWindow&&!settingsWindow.isDestroyed()&&selected())settingsWindow.webContents.send('state',payload());}
function changed(buddy){persist();broadcast(buddy);rebuildMenu();}
function makeBuddy(config={},id=crypto.randomUUID()){
  const buddy=new BuddyWindow({id,settings:config,index:buddies.length,root:__dirname,onChange:changed,onMenu:()=>tray?.popUpContextMenu(),onSettings:showSettings});buddies.push(buddy);
  buddy.window.webContents.on('render-process-gone',()=>{if(!quitting){buddy.status='The avatar renderer stopped. Reload this buddy to retry.';broadcast(buddy);}});
  if(config.modelPath)try{const stat=fs.statSync(config.modelPath);if(stat.size<=80*1024*1024)buddy.model=fs.readFileSync(config.modelPath).toString('base64');}catch{buddy.settings.source='avatar';}
  if(buddy.settings.source==='snapshot')buddy.settings.source='avatar';
  return buddy;
}
function removeBuddy(buddy){if(buddies.length<=1)return false;buddy.destroy();buddies=buddies.filter(b=>b!==buddy);if(selectedId===buddy.id)selectedId=buddies[0].id;persist();broadcast();rebuildMenu();return true;}
async function loadProfile(buddy,input){const result=await roblox.profile(input);if(!buddy.alive())return;buddy.profile=result;buddy.snapshot=null;buddy.assetRevision++;buddy.status=`@${result.name} loaded`;buddy.settings=sanitize({...buddy.settings,username:result.name});changed(buddy);return payload(buddy);}
function showSettings(){if(quitting)return;if(!settingsWindow||settingsWindow.isDestroyed())createSettings();settingsWindow.show();settingsWindow.focus();}
function createSettings(){
  settingsWindow=new BrowserWindow({width:1120,height:840,minWidth:850,minHeight:620,show:false,title:'Block Buddy',icon:path.join(__dirname,'ui/app.ico'),backgroundColor:'#00000000',backgroundMaterial:'mica',titleBarStyle:'hidden',titleBarOverlay:{color:'#00000000',symbolColor:nativeTheme.shouldUseDarkColors?'#ffffff':'#1a1a1a',height:40},autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  settingsWindow.loadFile(path.join(__dirname,'ui/settings.html'));
  settingsWindow.on('close',e=>{if(!quitting){e.preventDefault();settingsWindow.hide();}});
  settingsWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));settingsWindow.webContents.on('will-navigate',e=>e.preventDefault());
  settingsWindow.once('ready-to-show',()=>{if(!quitting&&!flags.has('--hidden-test'))settingsWindow.show();});
}
nativeTheme.on('updated',()=>{if(settingsWindow&&!settingsWindow.isDestroyed())settingsWindow.setTitleBarOverlay({color:'#00000000',symbolColor:nativeTheme.shouldUseDarkColors?'#ffffff':'#1a1a1a',height:40});});

function togglePause(){const pause=buddies.some(b=>!b.settings.paused);for(const b of buddies)b.update({paused:pause});}
function rebuildMenu(){if(quitting||!tray||tray.isDestroyed())return;const b=selected();tray.setContextMenu(Menu.buildFromTemplate([{label:buddies.every(b=>b.settings.paused)?'Resume all buddies':'Pause all buddies · Ctrl+Shift+P',click:togglePause},{label:'Block Buddy settings',click:showSettings},{label:'Show all buddies',click:()=>buddies.forEach((b,i)=>{if(b.alive()){b.window.showInactive();b.place(true,i);}})},{label:'Add another buddy',enabled:buddies.length<6,click:async()=>{if(buddies.length>=6)return;const copy=makeBuddy({...b.settings});selectedId=copy.id;changed(copy);if(copy.settings.username)loadProfile(copy,copy.settings.username).catch(e=>{copy.status=e.message;broadcast(copy);});showSettings();}},{label:'Wander along the taskbar',type:'checkbox',checked:b.settings.roam,click:i=>b.update({roam:i.checked})},{label:'Click through this buddy',type:'checkbox',checked:b.settings.clickThrough,click:i=>b.update({clickThrough:i.checked})},{label:'Reset this buddy',click:()=>b.place(true)},{type:'separator'},{label:'Quit Block Buddy',click:()=>app.quit()}]));}
function handle(name,fn){ipcMain.handle(name,async(event,...args)=>{if(!authorized(event))throw new Error('Window is closing or unavailable');return fn(event,...args);});}
handle('get-state',event=>payload(target(event)));
function settingsOnly(event){if(!settingsWindow||settingsWindow.isDestroyed()||event.sender!==settingsWindow.webContents)throw new Error('Open settings to manage updates');}
handle('check-updates',event=>{settingsOnly(event);return updates.check();});
handle('download-update',event=>{settingsOnly(event);return updates.download();});
handle('install-update',event=>{settingsOnly(event);return updates.install();});
handle('update-preferences',(event,autoCheck)=>{settingsOnly(event);return updates.setAutoCheck(autoCheck);});
handle('open-project-link',(_event,name)=>{const links={source:'https://github.com/twisty-nado/block-buddy',releases:'https://github.com/twisty-nado/block-buddy/releases'};if(!Object.hasOwn(links,name))throw new Error('Unknown link');return shell.openExternal(links[name]);});

handle('update',(event,patch)=>{if(!patch||typeof patch!=='object')throw new Error('Invalid settings');const {modelPath,...safe}=patch;target(event).update(safe);return payload(target(event));});
handle('profile',(event,input)=>loadProfile(target(event),input));
handle('select-buddy',(_event,id)=>{if(!buddies.some(b=>b.id===id))throw new Error('Buddy not found');selectedId=id;persist();broadcast();rebuildMenu();return payload();});
handle('add-buddy',async()=>{if(buddies.length>=6)throw new Error('Up to six buddies can be active at once.');const b=makeBuddy({...selected().settings,animation:'auto'});selectedId=b.id;changed(b);if(b.settings.username)loadProfile(b,b.settings.username).catch(e=>{b.status=e.message;broadcast(b);});return payload(b);});
handle('remove-buddy',()=>{removeBuddy(selected());return payload();});
handle('reload-avatar',event=>{const b=target(event);b.assetRevision++;broadcast(b);});
handle('settings',event=>{const b=senderBuddy(event);if(b)selectedId=b.id;broadcast();showSettings();});
handle('quit',()=>app.quit());
handle('snapshot',async(event,key)=>{const b=target(event);b.snapshot=await roblox.snapshot(b.profile?.id,key);b.assetRevision++;b.update({source:'snapshot'});return payload(b);});
handle('import-model',async event=>{const b=target(event),result=await dialog.showOpenDialog(settingsWindow,{title:'Import animated avatar',filters:[{name:'Self-contained glTF binary',extensions:['glb']}],properties:['openFile']});if(result.canceled)return null;const file=result.filePaths[0];if(fs.statSync(file).size>80*1024*1024)throw new Error('Choose a GLB smaller than 80 MB.');const bytes=fs.readFileSync(file);if(bytes.toString('utf8',0,4)!=='glTF')throw new Error('This file is not a GLB model.');b.model=bytes.toString('base64');b.assetRevision++;b.update({source:'glb',modelPath:file,animation:'auto'});return payload(b);});
handle('avatar-resource',async(_event,input)=>{proxy ||= createAssetProxy(path.join(app.getPath('userData'),'avatar-cache'),{fetcher:(url,options)=>new URL(url).hostname==='assetdelivery.roblox.com'?robloxSession.fetch(String(url),options):fetch(url,options),onAuthRequired:()=>{if(!authRequired){authRequired=true;if(settingsWindow&&!settingsWindow.isDestroyed())settingsWindow.webContents.send('auth',{user:authUser,required:true});}}});return proxy(input);});
async function refreshAuth(){try{const response=await robloxSession.fetch('https://users.roblox.com/v1/users/authenticated',{credentials:'include',signal:AbortSignal.timeout(10000)});const body=response.ok?await response.json():null;authUser=body?.id?{id:body.id,name:body.name}:null;if(authUser)authRequired=false;}catch{authUser=null;}return authUser;}
handle('sign-in',()=>{if(loginWindow&&!loginWindow.isDestroyed()){loginWindow.show();loginWindow.focus();return;}loginWindow=new BrowserWindow({width:1000,height:820,title:'Sign in to Roblox · Block Buddy',autoHideMenuBar:true,webPreferences:{partition:'persist:roblox-avatar',contextIsolation:true,nodeIntegration:false,sandbox:true}});loginWindow.webContents.setWindowOpenHandler(()=>({action:'deny'}));loginWindow.webContents.on('will-navigate',(e,url)=>{const u=new URL(url);if(u.protocol!=='https:'||!(u.hostname==='roblox.com'||u.hostname.endsWith('.roblox.com')))e.preventDefault();});loginWindow.loadURL('https://www.roblox.com/login');const timer=setInterval(async()=>{if(quitting||!loginWindow||loginWindow.isDestroyed()){clearInterval(timer);return;}if(await refreshAuth()){clearInterval(timer);if(!loginWindow.isDestroyed())loginWindow.close();for(const b of buddies)b.assetRevision++;broadcast();}},2500);loginWindow.on('closed',()=>clearInterval(timer));});
handle('sign-out',async()=>{if(loginWindow&&!loginWindow.isDestroyed())loginWindow.close();await robloxSession.clearStorageData();await robloxSession.clearCache();authUser=null;authRequired=false;proxy=null;const userDir=path.resolve(app.getPath('userData')),cacheDir=path.resolve(userDir,'avatar-cache');if(path.dirname(cacheDir)!==userDir||path.basename(cacheDir)!=='avatar-cache')throw new Error('Invalid cache path');await fs.promises.rm(cacheDir,{recursive:true,force:true});for(const b of buddies)b.assetRevision++;broadcast();});
const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<100000&&Math.abs(p.y)<100000;
ipcMain.on('motion-frame',event=>{if(quitting)return;senderBuddy(event)?.tick();interactions.step(buddies,performance.now());});
ipcMain.on('hit',(event,value)=>{if(!quitting)senderBuddy(event)?.hit(!!value);});
ipcMain.on('drag',(event,input)=>{if(quitting)return;const b=senderBuddy(event);if(!b)return;const point=validPoint(input?.point)?input.point:screen.getCursorScreenPoint();if(input?.active)b.begin(point);else b.release(!!input?.cancel,point);});
ipcMain.on('drag-move',(event,point)=>{if(quitting||!validPoint(point))return;const b=senderBuddy(event);if(b?.drag)b.record(point,performance.now());});
ipcMain.on('pet-menu',event=>{if(quitting)return;const b=senderBuddy(event);if(b){selectedId=b.id;rebuildMenu();tray?.popUpContextMenu();}});
ipcMain.on('renderer-status',(event,message)=>{if(quitting||typeof message!=='string')return;const b=senderBuddy(event);if(!b)return;try{const data=JSON.parse(message);if(data.type==='clips'){b.clips=data.names;b.status=data.message;}}catch{b.status=message.slice(0,500);}if(settingsWindow&&!settingsWindow.isDestroyed()&&b===selected())settingsWindow.webContents.send('status',{message:b.status,clips:b.clips});});
function stop(){if(quitting)return;quitting=true;clearInterval(watchdog);sampler?.stop();updates?.stop();globalShortcut.unregisterAll();for(const b of buddies)b.closed=true;}
app.on('before-quit',stop);app.on('window-all-closed',()=>{});
if(!app.requestSingleInstanceLock())app.quit();else{
  app.on('second-instance',showSettings);
  app.whenReady().then(async()=>{
    if(process.platform==='win32')app.setAppUserModelId('local.robloxdesktoppet');
    const installed=app.isPackaged&&fs.existsSync(path.join(path.dirname(app.getPath('exe')),'Uninstall Block Buddy.exe'));
    updates=new Updates({updater:require('electron-updater').autoUpdater,version:app.getVersion(),installed,preferencesPath:path.join(app.getPath('userData'),'app-preferences.json'),send:value=>{if(!quitting&&settingsWindow&&!settingsWindow.isDestroyed())settingsWindow.webContents.send('updates',value);},beforeInstall:()=>{persist();stop();}});
    robloxSession=session.fromPartition('persist:roblox-avatar');robloxSession.setPermissionRequestHandler((_wc,_p,callback)=>callback(false));
    try{originalConfig=JSON.parse(fs.readFileSync(settingsPath(),'utf8'));}catch{originalConfig={...defaults};}
    const entries=Array.isArray(originalConfig.buddies)&&originalConfig.buddies.length?originalConfig.buddies.slice(0,6):[{id:crypto.randomUUID(),settings:originalConfig}];
    for(const entry of entries)makeBuddy(isolated?{...entry.settings,source:'demo',desktopLighting:false,randomBehavior:false}:(originalConfig.performancePolicyVersion===1?entry.settings:{...entry.settings,desktopLighting:false,frameLimit:60}),typeof entry.id==='string'?entry.id:crypto.randomUUID());
    selectedId=buddies.some(b=>b.id===originalConfig.selectedBuddyId)?originalConfig.selectedBuddyId:buddies[0].id;createSettings();
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect x="2" y="2" width="28" height="28" rx="8" fill="#70b8ff"/><rect x="10" y="9" width="12" height="12" rx="3" fill="#17231e"/><path d="M12 25h8" stroke="#17231e" stroke-width="3"/></svg>';
    tray=new Tray(nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`));tray.setToolTip('Block Buddy · double-click for settings');tray.on('double-click',showSettings);rebuildMenu();globalShortcut.register('CommandOrControl+Shift+B',showSettings);globalShortcut.register('CommandOrControl+Shift+P',togglePause);
    screen.on('display-metrics-changed',()=>{buddies.forEach(b=>b.place());broadcast();});screen.on('display-removed',()=>{buddies.forEach(b=>b.place(true));broadcast();});
    watchdog=setInterval(()=>{for(const b of buddies)if(b.alive()&&performance.now()-b.lastFrame>250)b.tick(performance.now(),false);},250);
    sampler=new DesktopLighting(()=>buddies);sampler.start();refreshAuth().then(()=>{if(!quitting&&settingsWindow&&!settingsWindow.isDestroyed())settingsWindow.webContents.send('auth',{user:authUser,required:authRequired});});
    if(!verifying)updates.start();
    if(verifying){await require('./lib/verify.cjs').run({flags,app,getBuddies:()=>buddies,selected,makeBuddy,removeBuddy,loadProfile,refreshAuth,sampler,payload,settingsWindow,root:__dirname,originalConfig,settingsPath:settingsPath(),stop,broadcast,interactions,updates});}
    else for(const b of buddies)if(b.settings.username)loadProfile(b,b.settings.username).catch(e=>{b.status=e.message;broadcast(b);});
  });
}
