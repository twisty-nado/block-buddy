const {BrowserWindow,screen}=require('electron');
const path=require('node:path');
const physics=require('./physics.cjs');
const {sanitize,advance}=require('./settings.cjs');
const {WanderBrain}=require('./behavior.cjs');
const {grabArea,contains}=require('./grab-area.cjs');
const {smoothstep}=require('./ragdoll.cjs');
class BuddyWindow{
  constructor({id,settings,index=0,root,onChange,onMenu,onSettings}){
    Object.assign(this,{id,root,onChange,onMenu,onSettings});this.settings=sanitize(settings);this.profile=null;this.snapshot=null;this.model=null;this.status='Loading buddy…';this.clips=[];this.assetRevision=0;
    this.x=0;this.y=0;this.direction=index%2?-1:1;this.drag=null;this.flight=null;this.recovery=null;this.lastTime=performance.now();this.lastFrame=0;this.lastPosition='';this.lastSignature='';this.closed=false;this.brain=new WanderBrain();this.stats={frames:0,watchdog:0};
    this.window=new BrowserWindow({width:300,height:350,transparent:true,frame:false,hasShadow:false,resizable:false,skipTaskbar:true,show:false,focusable:false,backgroundColor:'#00000000',webPreferences:{preload:path.join(root,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
    this.window.webContents.setWindowOpenHandler(()=>({action:'deny'}));this.window.webContents.on('will-navigate',event=>event.preventDefault());
    this.window.once('ready-to-show',()=>{if(!this.alive())return;this.place(true,index);if(!process.argv.includes('--hidden-test'))this.window.showInactive();this.updateHit();});
    this.window.on('closed',()=>{this.closed=true;this.drag=null;this.flight=null;});
    if(process.argv.includes('--hidden-test'))this.window.webContents.on('did-finish-load',()=>{if(this.alive())this.window.webContents.executeJavaScript('window.petStartTestDriver()').catch(()=>{});});
    this.window.loadFile(path.join(root,'ui/pet.html'));
  }
  alive(){return !this.closed && this.window && !this.window.isDestroyed();}
  display(){return screen.getAllDisplays().find(d=>String(d.id)===this.settings.displayId)||screen.getPrimaryDisplay();}
  size(){return {width:Math.round(this.settings.size*1.15),height:Math.round(this.settings.size*1.3)};}
  bounds(){const s=this.size();return physics.limits(this.display().workArea,s.width,s.height,this.settings.bottomOffset);}
  shape(){const s=this.size();return {halfWidth:this.settings.size*.23,halfHeight:this.settings.size*.51,centerX:s.width/2,centerY:s.height*(.5+.6/6.3),windowWidth:s.width,windowHeight:s.height};}
  options(){if(!this.alive())return;this.window.setAlwaysOnTop(this.settings.alwaysOnTop,'floating');this.window.setOpacity(this.settings.opacity);this.window.setContentProtection(this.settings.desktopLighting);this.updateHit();}
  place(reset=false,index=0){
    if(!this.alive())return;this.placementRevision=(this.placementRevision||0)+1;this.drag=null;this.flight=null;this.recovery=null;
    const b=this.bounds(),size=this.size();if(reset)this.x=b.right-50-index*size.width*.85;this.x=Math.max(b.left,Math.min(b.right,this.x));this.y=b.bottom;
    this.window.setBounds({x:Math.round(this.x),y:Math.round(this.y),...size});this.lastPosition=`${Math.round(this.x)},${Math.round(this.y)}`;this.options();
  }
  update(patch){const old=this.settings;this.settings=sanitize({...old,...patch});
    if(['size','bottomOffset','displayId'].some(k=>old[k]!==this.settings[k])||(!this.settings.throwEnabled&&this.flight))this.place(old.displayId!==this.settings.displayId);
    else if(['alwaysOnTop','opacity','clickThrough','desktopLighting'].some(k=>old[k]!==this.settings[k]))this.options();
    this.onChange(this);
  }
  record(point,now){this.drag.point=point;this.drag.samples.push({...point,t:now});this.drag.samples=this.drag.samples.filter(p=>now-p.t<=160);}
  begin(point=screen.getCursorScreenPoint(),now=performance.now()){
    if(!this.alive()||this.settings.clickThrough||this.settings.paused)return;const b=this.window.getBounds();this.flight=null;this.recovery=null;this.x=b.x;this.y=b.y;this.drag={startX:this.x,startY:this.y,dx:point.x-b.x,dy:point.y-b.y,point,samples:[],angle:0,previousVx:0,previousVy:0};this.record(point,now);this.lastTime=now;this.stats.drags=(this.stats.drags||0)+1;
  }
  release(cancel=false,point=screen.getCursorScreenPoint(),now=performance.now()){
    if(!this.drag)return;this.stats.releases=(this.stats.releases||0)+1;this.stats.lastReleaseCancelled=cancel;this.record(point,now);this.x=point.x-this.drag.dx;this.y=point.y-this.drag.dy;const v=physics.releaseVelocity(this.drag.samples,now,this.settings.throwStrength),angle=this.drag.angle;this.drag=null;
    if(this.settings.throwEnabled&&!cancel){this.flight=physics.launch(this.x,this.y,v,this.bounds());this.flight.angle=angle;}else if(this.settings.roam)this.place();
  }
  throw(velocity={vx:1400,vy:-1200},x=this.x,y=this.bounds().bottom-200){this.drag=null;this.recovery=null;this.flight=physics.launch(x,y,velocity,this.bounds());}
  tick(now=performance.now(),fromFrame=true){
    if(!this.alive()||this.settings.paused){this.lastTime=now;this.updateHit();return;}const dt=Math.max(0,Math.min((now-this.lastTime)/1000,.05));this.lastTime=now;if(fromFrame){this.lastFrame=now;this.stats.frames++;}else this.stats.watchdog++;
    let brain={moving:false,speed:1,look:0,animation:''},vx=0,vy=0,gx=0,gy=0;
    if(this.drag){
      this.record(this.drag.point,now);this.x=this.drag.point.x-this.drag.dx;this.y=this.drag.point.y-this.drag.dy;
      this.stats.maxDragTravel=Math.max(this.stats.maxDragTravel||0,Math.hypot(this.x-this.drag.startX,this.y-this.drag.startY));const v=physics.releaseVelocity(this.drag.samples,now,1);vx=v.vx;vy=v.vy;gx=dt?Math.max(-15,Math.min(15,(vx-this.drag.previousVx)/(dt*this.settings.gravity))):0;gy=dt?Math.max(-15,Math.min(15,(vy-this.drag.previousVy)/(dt*this.settings.gravity))):0;
      this.drag.previousVx=vx;this.drag.previousVy=vy;this.drag.angle+=(Math.max(-.65,Math.min(.65,-vx/2500))-this.drag.angle)*(1-Math.exp(-dt*7));
    }else if(this.flight){
      this.flight=physics.step(this.flight,dt,this.bounds(),{...this.settings,shape:this.settings.ragdoll?this.shape():null});this.x=this.flight.x;this.y=this.flight.y;
      if(this.flight.settled){const angle=Math.atan2(Math.sin(this.flight.angle),Math.cos(this.flight.angle));this.recovery=this.settings.ragdoll?{elapsed:0,startedAt:now,startX:this.x,startY:this.y,duration:1.65,angle,impactId:this.flight.impactId}:null;this.flight=null;if(!this.recovery)this.brain.resume();}
    }else if(this.recovery){this.recovery.elapsed=Math.max(0,(now-this.recovery.startedAt)/1000);const b=this.bounds(),blend=smoothstep(this.recovery.elapsed/this.recovery.duration);this.x=this.recovery.startX+(Math.max(b.left,Math.min(b.right,this.recovery.startX))-this.recovery.startX)*blend;this.y=this.recovery.startY+(b.bottom-this.recovery.startY)*blend;if(this.recovery.elapsed>=this.recovery.duration){this.recovery=null;this.brain.resume();}}
    else{
      brain=this.brain.tick(dt,{enabled:this.settings.roam&&this.settings.speed>0,random:this.settings.randomBehavior,clips:this.clips});if(brain.turn)this.direction*=-1;
      if(brain.moving){const next=advance(this.x,this.direction,this.settings.speed*brain.speed,dt,this.display().workArea,this.size().width);this.x=next.x;this.direction=next.direction;this.y=this.bounds().bottom;}
    }
    const nx=Math.round(this.x),ny=Math.round(this.y),position=`${nx},${ny}`;if(position!==this.lastPosition){this.window.setPosition(nx,ny);this.lastPosition=position;}
    this.updateHit();
    const p=this.recovery?Math.max(0,(this.recovery.elapsed-.3)/(this.recovery.duration-.3)):0;
    const state={direction:this.direction,moving:!!brain.moving,dragging:!!this.drag,airborne:!!this.flight,recovering:!!this.recovery,getUpProgress:p,angle:this.flight?.angle ?? (this.drag?.angle ?? (this.recovery?this.recovery.angle*(1-smoothstep(p)):0)),omega:this.flight?.omega||0,gravity:this.settings.gravity,grounded:!!this.flight?.grounded,impulseX:this.flight?.impulseX||0,impulseY:this.flight?.impulseY||0,vx:this.flight?.vx??vx,vy:this.flight?.vy??vy,gx:this.flight?.gx??gx,gy:this.flight?.gy??gy,impact:this.flight?.impact||0,impactId:this.flight?.impactId??this.recovery?.impactId??0,look:brain.look,behaviorAnimation:brain.animation,phase:this.drag?'held':this.flight?'ragdoll':this.recovery?'getting-up':brain.moving?'walking':brain.animation?'gesture':'idle',offsetX:this.x-nx,offsetY:this.y-ny};
    this.motion=state;const signature=JSON.stringify(state);if(signature!==this.lastSignature){this.lastSignature=signature;this.window.webContents.send('motion',state);}
  }
  updateHit(point=screen.getCursorScreenPoint()){
    if(!this.alive())return;const area=grabArea(this.size().width,this.size().height,!!(this.drag||this.flight||this.recovery));
    const inside=contains(area,point.x-Math.round(this.x),point.y-Math.round(this.y));
    const ignore=this.settings.clickThrough||this.settings.paused||(!this.drag&&!inside);
    if(ignore!==this.lastIgnore){this.lastIgnore=ignore;this.window.setIgnoreMouseEvents(ignore,{forward:true});}
  }
  hit(){this.updateHit();}
  send(state){if(this.alive())this.window.webContents.send('state',state);}
  destroy(){this.closed=true;this.drag=null;this.flight=null;this.recovery=null;if(this.window&&!this.window.isDestroyed())this.window.destroy();}
}
module.exports={BuddyWindow};
