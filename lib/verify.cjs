const fs=require('node:fs'),path=require('node:path');
const {BrowserWindow}=require('electron');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,timeout=120000){const deadline=Date.now()+timeout;let value;do{value=await fn();if(value)return value;await wait(120);}while(Date.now()<deadline);throw new Error('Verification timed out');}
async function run(ctx){
  const {flags,app,selected,loadProfile,settingsWindow,root,originalConfig,settingsPath,stop}=ctx;
  const isolated=flags.has('--smoke-test')||flags.has('--avatar-smoke')||flags.has('--shutdown-check');
  const directory=isolated?path.join(root,'smoke-output'):path.join(app.getPath('userData'),'verification-output');fs.mkdirSync(directory,{recursive:true});
  const result={errors:[],checks:{}};const write=()=>{fs.writeFileSync(path.join(directory,'results.json'),JSON.stringify(result,null,2));if(flags.has('--verify-interactions'))fs.writeFileSync(path.join(directory,'interactions.json'),JSON.stringify(result,null,2));};
  const b=selected(),snapshot=buddy=>(buddy||b).window.webContents.executeJavaScript('window.petDiagnostics()');
  const screenshot=async(name,buddy=b)=>fs.writeFileSync(path.join(directory,name),(await buddy.window.webContents.capturePage()).toPNG());
  const ready=async(buddy,rig)=>until(async()=>{const state=await snapshot(buddy);if(state.error)throw new Error(state.error);return state.avatar?.ready&&(!rig||state.avatar.rig===rig)?state:null;});
  const logFile=path.join(directory,'renderer.log');fs.writeFileSync(logFile,'');
  function log(buddy){buddy.window.webContents.on('console-message',event=>{if(['error','warning'].includes(event.level))fs.appendFileSync(logFile,`${event.level}: ${event.message.replace(/https?:\/\/[^\s]+/g,url=>{try{const u=new URL(url);return u.origin+u.pathname;}catch{return '[URL]';}})}\n`);});}
  log(b);let background;
  try{
    await wait(1500);
    if(flags.has('--verify-upgrade')){
      if(!ctx.updates.installed)throw new Error('Update verification requires the installed app.');
      await ctx.updates.check();if(ctx.updates.snapshot().phase!=='available')throw new Error(`Expected an update, got ${ctx.updates.snapshot().phase}`);
      await ctx.updates.download();const state=ctx.updates.snapshot();if(state.phase!=='downloaded')throw new Error(`Download failed: ${state.phase}`);
      result.upgrade={from:app.getVersion(),to:state.latestVersion,downloaded:true,installedApp:true};result.passed=true;fs.writeFileSync(path.join(directory,'upgrade.json'),JSON.stringify(result,null,2));write();
      if(!ctx.updates.install())throw new Error('Could not start update installation.');await new Promise(()=>{});
    }
    if(flags.has('--shutdown-check')){
      const errors=[];process.on('uncaughtException',e=>errors.push(e.message));b.window.destroy();await settingsWindow.webContents.executeJavaScript("window.buddy.report('late renderer message');window.buddy.frame();window.buddy.drag(false)");await wait(300);
      result.passed=!b.alive()&&errors.length===0;result.shutdown={destroyedWindow:!b.alive(),errors};fs.writeFileSync(path.join(directory,'shutdown.json'),JSON.stringify(result.shutdown));write();return;
    }
    if(flags.has('--verify-ui')){
      if(b.settings.username)await loadProfile(b,b.settings.username);await wait(500);result.ui={pages:{}};
      const dom=code=>settingsWindow.webContents.executeJavaScript(code);
      const {nativeTheme}=require('electron');
      for(const theme of ['light','dark']){
        nativeTheme.themeSource=theme;await wait(100);
        for(const page of ['characters','behavior','appearance','updates','about']){
          await dom(`document.querySelector('[data-page="${page}"]').click()`);await wait(80);
          result.ui.pages[`${theme}-${page}`]=await dom(`(()=>{const main=document.querySelector('main');return {title:document.getElementById('page-title').textContent,visible:!document.getElementById('page-${page}').hidden,overflow:main.scrollWidth>main.clientWidth+1};})()`);
          await screenshot(`ui-${theme}-${page}.png`,{window:settingsWindow});
        }
      }
      settingsWindow.setSize(850,700);await wait(100);result.ui.narrow=await dom("(()=>{const main=document.querySelector('main');return {overflow:main.scrollWidth>main.clientWidth+1};})()");await screenshot('ui-narrow.png',{window:settingsWindow});
      settingsWindow.webContents.send('updates',{phase:'downloading',message:'Downloading update · 52%',installed:true,progress:52,autoCheck:true});await wait(50);result.ui.progress=await dom("!document.getElementById('update-progress').hidden&&document.getElementById('update-progress').value===52");
      settingsWindow.webContents.send('updates',{phase:'downloaded',message:'Ready to install',installed:true,progress:100,autoCheck:true});await wait(50);result.ui.restart=await dom("!document.getElementById('install-update').hidden");
      settingsWindow.close();await wait(50);result.ui.closeHides=!settingsWindow.isDestroyed()&&!settingsWindow.isVisible();
      result.passed=Object.values(result.ui.pages).every(p=>p.visible&&!p.overflow)&&!result.ui.narrow.overflow&&result.ui.progress&&result.ui.restart&&result.ui.closeHides;fs.writeFileSync(path.join(directory,'ui.json'),JSON.stringify(result,null,2));write();return;
    }
    if(flags.has('--smoke-test')||flags.has('--avatar-smoke')){
      for(const rig of ['R6','R15']){b.update({source:'demo',rig,roam:false});await wait(400);result.checks[rig]=await snapshot();await screenshot(`${rig}.png`);}
      b.model=require('../test/glb-fixture.cjs')().toString('base64');b.assetRevision++;b.update({source:'glb',modelPath:'fixture.glb'});await wait(600);result.glb=await snapshot();await screenshot('settings.png',{window:settingsWindow});
      result.passed=result.checks.R6.joints.length===6&&result.checks.R15.joints.length===15&&result.glb.clips.includes('Idle');write();return;
    }
    result.signedIn=!!(await ctx.refreshAuth());if(!result.signedIn)throw new Error('Sign into Roblox in the app before running this verification.');
    for(const other of ctx.getBuddies())if(other!==b)other.update({paused:true});b.update({paused:false});const username=b.settings.username || 'Roblox';await loadProfile(b,username);result.profile={id:b.profile.id,name:b.profile.name,assetCount:b.profile.avatar.assets.length};
    if(flags.has('--verify-idle')){
      const usernames=[...new Set(ctx.getBuddies().map(b=>b.settings.username).filter(Boolean))];result.idle={};
      for(const username of usernames){await loadProfile(b,username);
        for(const rig of ['R15','R6']){
          b.update({source:'avatar',rig,roam:false,randomBehavior:true,animation:'idle',desktopLighting:false,frameLimit:60,ragdoll:true});await ready(b,rig);await wait(300);
          const samples=[];for(const look of [.55,-.55,0]){
            b.window.webContents.send('motion',{...b.motion,look,phase:'idle',moving:false});
            for(let i=0;i<10;i++){await wait(100);samples.push((await snapshot()).avatar.neck);}
          }
          const nativeIdle=samples.every(s=>s.length>0&&s.every(n=>!n.physicsOverride&&n.orientation.every(Number.isFinite)));
          const angles=samples.flat().map(n=>n.orientation);const range=axis=>Math.max(...angles.map(a=>a[axis]))-Math.min(...angles.map(a=>a[axis]));
          const check=result.idle[`${username}-${rig}`]={nativeIdle,rangeDegrees:[0,1,2].map(range),samples};
          b.throw({vx:1100,vy:-1200},b.x,b.bounds().bottom-200);await until(()=>b.recovery,16000);await until(()=>!b.flight&&!b.recovery,10000);await wait(250);
          const recovered=await snapshot();check.recoveredNative=recovered.avatar.neck.length>0&&recovered.avatar.neck.every(n=>!n.physicsOverride);check.passed=nativeIdle&&check.recoveredNative&&check.rangeDegrees.every(n=>n<45);
          await screenshot(`${username}-${rig}-idle-head.png`);write();
        }
      }
      result.passed=Object.values(result.idle).every(c=>c.passed);fs.writeFileSync(path.join(directory,'idle.json'),JSON.stringify(result,null,2));write();return;
    }
    if(flags.has('--verify-native-drag')){
      settingsWindow.hide();for(const other of ctx.getBuddies())if(other!==b)other.window.hide();result.nativeDrag={};
      for(const rig of (flags.has('--native-drag-r15')?['R15']:['R15','R6'])){
        b.update({rig,source:'avatar',roam:false,interactions:false,throwEnabled:true,clickThrough:false,paused:false,desktopLighting:false,frameLimit:60,size:300});await ready(b,rig);b.place();const limits=b.bounds();b.x=limits.left+350;b.y=limits.bottom-260;b.window.setTitle(`Drag verification · ${rig}`);await wait(300);
        const before=b.stats.releases||0;b.stats.maxDragTravel=0;fs.writeFileSync(path.join(directory,'native-drag-state.json'),JSON.stringify({rig,waiting:true,window:b.window.id,x:b.x,y:b.y}));
        await until(()=>(b.stats.releases||0)>before,120000);await wait(50);result.nativeDrag[rig]={drags:b.stats.drags,distance:b.stats.maxDragTravel,cancelled:b.stats.lastReleaseCancelled,airborne:!!b.flight};result.nativeDrag[rig].passed=result.nativeDrag[rig].distance>80&&!result.nativeDrag[rig].cancelled&&result.nativeDrag[rig].airborne;write();await wait(500);
      }
      result.passed=Object.values(result.nativeDrag).every(x=>x.passed);fs.writeFileSync(path.join(directory,'native-drag.json'),JSON.stringify(result,null,2));write();return;
    }
    if(flags.has('--verify-nametags')){
      result.nameTags={};
      for(const rig of ['R15','R6']){
        b.update({source:'avatar',rig,roam:true,randomBehavior:true,nameTags:true,animation:'auto',frameLimit:60,desktopLighting:false});await ready(b,rig);
        const style=await b.window.webContents.executeJavaScript("document.fonts.ready.then(()=>{const el=document.getElementById('nametag'),s=getComputedStyle(el);return {font:s.fontFamily,weight:s.fontWeight,loaded:document.fonts.check('400 17px Arial'),stroke:s.webkitTextStrokeWidth,color:s.webkitTextStrokeColor,shadow:s.textShadow};})");
        await wait(500);const sample=[];for(let i=0;i<20;i++){sample.push((await snapshot()).nameTag);await wait(40);}
        const range=key=>Math.max(...sample.map(p=>p[key]))-Math.min(...sample.map(p=>p[key]));
        result.nameTags[rig]={style,xRange:range('left'),yRange:range('top'),text:sample[0].text,passed:style.loaded&&style.font.startsWith('Arial')&&style.weight==='400'&&style.stroke==='2px'&&style.color==='rgba(0, 0, 0, 0.6)'&&style.shadow==='none'&&range('left')<=1.5&&range('top')<=1.5};
        await screenshot(`${rig}-nametag.png`);
      }
      result.passed=Object.values(result.nameTags).every(c=>c.passed);fs.writeFileSync(path.join(directory,'nametags.json'),JSON.stringify(result,null,2));write();return;
    }
    if(flags.has('--verify-performance')){
      b.update({source:'avatar',rig:'R15',roam:true,animation:'auto'});await ready(b,'R15');
      const delay=require('node:perf_hooks').monitorEventLoopDelay({resolution:10});delay.enable();result.performance={};
      for(const lighting of [false]){
        b.update({desktopLighting:lighting});await wait(1000);delay.reset();app.getAppMetrics();const first=await snapshot();const started=performance.now();await wait(4000);const elapsed=performance.now()-started;const last=await snapshot();
        result.performance[lighting?'lightingOn':'lightingOff']={renderFps:(last.frames-first.frames)*1000/elapsed,timing:last.timing,cpu:app.getAppMetrics().map(m=>({type:m.type,cpu:m.cpu.percentCPUUsage})),mainDelayMs:{mean:delay.mean/1e6,max:delay.max/1e6},capture:{...ctx.sampler.stats}};
      }
      b.update({paused:true});await wait(350);const pausedFirst=await snapshot();await wait(500);const pausedLast=await snapshot();result.performance.paused={frames:pausedLast.frames-pausedFirst.frames,passed:pausedLast.frames===pausedFirst.frames};
      delay.disable();result.passed=result.performance.lightingOff.renderFps>45&&result.performance.lightingOff.renderFps<66&&result.performance.lightingOff.capture.captures===0&&result.performance.paused.passed;fs.writeFileSync(path.join(directory,'performance.json'),JSON.stringify(result.performance,null,2));write();return;
    }
    for(const rig of ['R15','R6']){
      const check=result.checks[rig]={};b.update({source:'avatar',rig,roam:false,randomBehavior:false,nameTags:true,animation:'idle',size:360,ragdoll:true,desktopLighting:false});
      check.initial=await ready(b,rig);check.loaded=true;await wait(150);check.nameTag={text:check.initial.nameTag.text,passed:check.initial.nameTag.visible&&check.initial.nameTag.text===b.profile.displayName};await screenshot(`${rig}.png`);write();
      check.animations={};
      for(const animation of ['idle','walk','run','jump','dance1'].filter(n=>b.clips.includes(n))){b.update({animation});await wait(80);const first=await snapshot();await wait(120);const second=await snapshot();const advanced=first.avatar.track?.timePosition!==second.avatar.track?.timePosition,poseChanged=JSON.stringify(first.avatar.pose)!==JSON.stringify(second.avatar.pose);check.animations[animation]={advanced,poseChanged,passed:!!(first.avatar.track?.isPlaying||second.avatar.track?.isPlaying)&&advanced&&(poseChanged||animation==='jump')};}
      b.update({animation:'auto',roam:false});await wait(250);check.autoIdle=(await snapshot()).avatar.animation;b.update({roam:true});await wait(450);check.autoWalk=(await snapshot()).avatar.animation;
      await wait(1000);check.framePacing=(await snapshot()).timing;check.displayHz=b.display().displayFrequency;
      b.update({roam:false,ragdoll:true});const bounds=b.bounds();b.throw({vx:1550,vy:-1500},bounds.left+(bounds.right-bounds.left)*.5,bounds.bottom-180);await wait(450);
      const flying=await snapshot();check.ragdoll={airborne:flying.motion.airborne,angle:flying.motion.angle,weight:flying.avatar.ragdoll.weight,joints:flying.avatar.ragdoll.joints,passed:flying.motion.airborne&&Math.abs(flying.motion.angle)>.25&&flying.avatar.ragdoll.weight>.9&&flying.avatar.ragdoll.joints.some(j=>Math.abs(j.x)+Math.abs(j.z)>.1)};
      await screenshot(`${rig}-ragdoll.png`);write();
      await until(()=>b.recovery,16000);check.recoverySeen=true;await wait(550);await screenshot(`${rig}-getting-up.png`);await until(()=>!b.recovery,4000);b.update({roam:true});await wait(350);check.resumed=(await snapshot()).motion.phase==='walking';
      b.update({roam:false});check.edges={};
      for(const edge of ['left','right','ceiling','floor']){
        b.place();const limits=b.bounds(),center=(limits.left+limits.right)/2;
        const v=edge==='left'?{vx:-2200,vy:0}:edge==='right'?{vx:2200,vy:0}:edge==='ceiling'?{vx:0,vy:-2200}:{vx:500,vy:1800};
        const x=edge==='left'?limits.left:edge==='right'?limits.right:center,y=edge==='ceiling'?limits.top:edge==='floor'?limits.bottom-20:limits.top+250;
        b.throw(v,x,y);b.flight.angle=.65;await wait(180);const pose=await snapshot();const m=pose.motion;
        check.edges[edge]={impulseX:m.impulseX,impulseY:m.impulseY,passed:edge==='left'?m.impulseX>0:edge==='right'?m.impulseX<0:edge==='ceiling'?m.impulseY>0:m.impulseY<0};await screenshot(`${rig}-${edge}-bounce.png`);
      }
      b.place();
      check.passed=check.loaded&&check.nameTag.passed&&Object.values(check.animations).every(a=>a.passed)&&check.autoIdle==='idle'&&check.autoWalk==='walk'&&check.ragdoll.passed&&check.resumed&&Object.values(check.edges).every(e=>e.passed);write();
    }
    if(flags.has('--verify-features')||flags.has('--verify-interactions')){
      const extraState=await settingsWindow.webContents.executeJavaScript('window.buddy.addBuddy()');const extra=ctx.getBuddies().find(x=>x.id===extraState.buddyId);log(extra);extra.update({rig:'R15',roam:false,randomBehavior:false});await ready(extra,'R15');
      result.multiple={count:ctx.getBuddies().length,independent:extra.id!==b.id&&extra.window.id!==b.window.id};extra.throw({vx:-1300,vy:-1200});await wait(300);result.multiple.onlyExtraThrown=!!extra.flight&&!b.flight;await screenshot('second-buddy.png',extra);result.multiple.passed=result.multiple.count>=2&&result.multiple.independent&&result.multiple.onlyExtraThrown;write();
      b.update({roam:false,interactions:true,randomBehavior:false});extra.update({roam:false,interactions:true});b.place();extra.place();
      const collisionBounds=b.bounds();const room=collisionBounds.right-collisionBounds.left;const base=collisionBounds.left+room*.35;
      b.x=base;extra.x=base+Math.min(240,room*.25);b.y=b.bounds().bottom;extra.y=extra.bounds().bottom;
      // Synchronize the pair history before launching through the target.
      ctx.interactions.previous.clear();ctx.interactions.cooldown.clear();await wait(600);const hits=ctx.interactions.stats.impacts;b.throw({vx:1700,vy:0},b.x,b.y);
      try{await until(()=>ctx.interactions.stats.impacts>hits,5000);}catch(e){result.collisionDebug={stats:ctx.interactions.stats,a:{x:b.x,y:b.y,motion:b.motion,settings:b.settings},b:{x:extra.x,y:extra.y,motion:extra.motion,settings:extra.settings}};throw e;}await wait(100);const struck=await snapshot(extra),striker=await snapshot(b);
      result.collisions={impacts:ctx.interactions.stats.impacts-hits,targetRagdoll:struck.motion.airborne&&struck.avatar.ragdoll.weight>.9,strikerRagdoll:striker.motion.airborne&&striker.avatar.ragdoll.weight>.9,targetVelocity:struck.motion.vx};
      await screenshot('collision-target.png',extra);await until(()=>!b.flight&&!extra.flight&&!b.recovery&&!extra.recovery,20000);b.update({roam:true});extra.update({roam:true});await wait(250);result.collisions.recovered=(await snapshot(b)).motion.phase==='walking'&&(await snapshot(extra)).motion.phase==='walking';result.collisions.passed=result.collisions.targetRagdoll&&result.collisions.strikerRagdoll&&result.collisions.recovered;write();
      ctx.removeBuddy(extra);await settingsWindow.webContents.executeJavaScript(`window.buddy.selectBuddy(${JSON.stringify(b.id)})`);
      const {WanderBrain}=require('./behavior.cjs');let seed=42;const brain=new WanderBrain(()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;});const observed=new Set();for(let i=0;i<2000;i++)observed.add(brain.tick(.05,{clips:['idle','walk','dance1']}).animation||brain.mode);result.behaviors={observed:[...observed],passed:observed.has('walk')&&observed.has('idle')&&observed.has('dance1')};
    }
    result.passed=Object.values(result.checks).every(c=>c.passed)&&(!result.multiple||result.multiple.passed)&&(!result.collisions||result.collisions.passed)&&(!result.lighting||result.lighting.passed)&&(!result.behaviors||result.behaviors.passed);write();
  }catch(error){result.errors.push(error.stack || error.message);write();}
  finally{if(background&&!background.isDestroyed())background.destroy();stop();fs.writeFileSync(settingsPath,JSON.stringify(originalConfig,null,2));write();app.exit(result.passed?0:1);}
}
module.exports={run};
