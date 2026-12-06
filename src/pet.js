import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { makeRig, animateRig } from './rig.js';
import { RobloxAvatar } from './avatar.js';
import {grabArea,contains} from '../lib/grab-area.cjs';
import {createJoint,stepJoint,smoothstep} from '../lib/ragdoll.cjs';
const canvas=document.getElementById('pet'),nameTag=document.getElementById('nametag');
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'default'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3.15,-3.15,.1,100);
camera.position.set(0,3.1,12.4);camera.lookAt(0,3.1,0);
scene.add(new T.HemisphereLight(0xffffff,0x74859a,2.5));
const key=new T.DirectionalLight(0xfff5df,3);key.position.set(-4,7,6);scene.add(key);
const rim=new T.DirectionalLight(0xa8dfff,2);rim.position.set(4,4,-3);scene.add(rim);
const pivot=new T.Group();scene.add(pivot);
let settings={},motion={direction:1,moving:false},rig=null,mixer=null,clips=[],action=null,model=null,lastKey='',generation=0,frames=0,lastTime=performance.now(),elapsed=0,source='demo';
let realAvatar=null;
let lighting=null,demoDynamics=[];
window.buddy.onLighting(value=>{lighting=value;});
const frameIntervals=[],frameCosts=[];
function dispose(object){const textures=new Set();object.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material || [])){for(const v of Object.values(m))if(v?.isTexture)textures.add(v);m.dispose();}});for(const t of textures){t.source?.data?.close?.();t.dispose();}}
function clear(){realAvatar?.destroy();realAvatar=null;if(mixer){mixer.stopAllAction();mixer.uncacheRoot(model);}mixer=null;action=null;clips=[];rig=null;for(const child of [...pivot.children]){pivot.remove(child);dispose(child);}model=null;}
function normalize(object){object.updateMatrixWorld(true);const b=new T.Box3().setFromObject(object),s=b.getSize(new T.Vector3());if(!Number.isFinite(s.y)||s.y<=0)throw new Error('The model has no visible geometry.');const factor=5/Math.max(s.y,s.x/0.82);const wrapper=new T.Group(),placement=new T.Group();placement.add(object);placement.position.set(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);wrapper.add(placement);wrapper.scale.setScalar(factor);return wrapper;}
function report(message){window.buddy.report(message);}
function selectClip(){
  if(!mixer || !clips.length)return;
  let clip;
  if(settings.animation==='auto'){const re=motion.moving?/walk|run/i:/idle|stand/i;clip=clips.find(c=>re.test(c.name)) || clips[0];}
  else clip=clips.find(c=>c.name===settings.animation) || clips[0];
  const next=mixer.clipAction(clip);if(next!==action){action?.fadeOut(.2);next.reset().fadeIn(.2).play();action=next;}
}
async function apply(state){
  settings=state.settings;nameTag.textContent=state.profile?.displayName||state.profile?.name||(settings.source==='demo'?'Buddy':'');nameTag.hidden=!settings.nameTags||!nameTag.textContent;
  const identity=JSON.stringify([settings.source,settings.rig,state.profile?.id,settings.modelPath,!!state.snapshot,state.assetRevision]);
  if(identity===lastKey){selectClip();return;}lastKey=identity;
  const token=++generation;source=settings.source;
  const error=document.getElementById('error');error.hidden=true;
  try {
    if(source==='avatar'){
      clear();
      if(!state.profile){report('Enter a Roblox username and choose Load avatar.');return;}
      const avatar=new RobloxAvatar(renderer,camera,report);realAvatar=avatar;
      await avatar.load(state.profile,settings.rig);
      if(token!==generation){avatar.destroy();return;}
      return;
    }
    realAvatar?.destroy();realAvatar=null;
    let object,localRig=null,localClips=[];
    if(source==='demo'){localRig=makeRig(settings.rig);object=localRig.root;}
    else if(source==='portrait'){
      if(!state.profile?.portrait)throw new Error('Load a Roblox profile with an available portrait first.');
      const original=await new T.TextureLoader().loadAsync(state.profile.portrait);
      const image=original.image,crop=document.createElement('canvas');crop.width=image.width;crop.height=image.height;
      const ctx=crop.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,crop.width,crop.height).data;
      let x0=crop.width,y0=crop.height,x1=0,y1=0;for(let y=0;y<crop.height;y++)for(let x=0;x<crop.width;x++)if(pixels[(y*crop.width+x)*4+3]>8){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
      const width=Math.max(1,x1-x0+1),height=Math.max(1,y1-y0+1);crop.width=width;crop.height=height;ctx.drawImage(image,x0,y0,width,height,0,0,width,height);
      const texture=new T.CanvasTexture(crop);texture.colorSpace=T.SRGBColorSpace;original.dispose();
      object=new T.Mesh(new T.PlaneGeometry(5*width/height,5),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));object.position.y=2.5;
      const wrapper=new T.Group();wrapper.add(object);object=wrapper;
    }else if(source==='snapshot'){
      if(!state.snapshot)throw new Error('Load a 3D snapshot using an Open Cloud API key first.');
      const manager=new T.LoadingManager();
      manager.setURLModifier(url=>{const file=url.split('/').pop();return state.snapshot.textures[file] || Object.entries(state.snapshot.textures).find(([k])=>file.includes(k))?.[1] || 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1sAAAAASUVORK5CYII=';});
      const loader=new OBJLoader(manager);
      if(state.snapshot.mtl){const materials=new MTLLoader(manager).parse(state.snapshot.mtl,'');materials.preload();loader.setMaterials(materials);}
      object=loader.parse(state.snapshot.obj);
    }else{
      if(!state.model)throw new Error('Import a self-contained GLB model first.');
      const manager=new T.LoadingManager();manager.setURLModifier(url=>{if(!/^(blob:|data:)/.test(url))throw new Error('GLB must embed its textures and buffers.');return url;});
      const bytes=Uint8Array.from(atob(state.model),c=>c.charCodeAt(0));
      const gltf=await new GLTFLoader(manager).parseAsync(bytes.buffer,'');object=gltf.scene;localClips=gltf.animations;
    }
    if(token!==generation){dispose(object);return;}
    clear();model=object;rig=localRig;clips=localClips;pivot.add(normalize(object));if(rig){rig.baseY=model.position.y;const aliases={head:'Neck',torso:'Waist',hips:'Root',leftArm:'LeftShoulder',rightArm:'RightShoulder',leftElbow:'LeftElbow',rightElbow:'RightElbow',leftLeg:'LeftHip',rightLeg:'RightHip',leftKnee:'LeftKnee',rightKnee:'RightKnee'};demoDynamics=Object.entries(rig.joints).filter(([name])=>aliases[name]).map(([name,joint],index)=>({joint,state:createJoint(aliases[name],index)}));}
    if(clips.length){mixer=new T.AnimationMixer(model);selectClip();}
    const message=source==='demo'?`${settings.rig} demo · built-in idle, walk, wave and dance`:source==='portrait'?'Roblox portrait · 2D image, no avatar animations':source==='snapshot'?'Roblox 3D snapshot · static mesh, no avatar animations':`Imported model · ${clips.length} embedded animation clip${clips.length===1?'':'s'}${clips.length ? ': '+clips.map(c=>c.name).join(', ') : ''}`;
    report(message);
    // Announce clip names to the control window without exposing renderer internals.
    window.buddy.report(JSON.stringify({type:'clips',names:clips.map(c=>c.name),message}));
  }catch(e){if(token!==generation)return;clear();error.textContent=e.message;error.hidden=false;report(e.message);}
}
function resize(){renderer.setSize(innerWidth,innerHeight,false);camera.left=-3.15*innerWidth/innerHeight;camera.right=-camera.left;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
window.buddy.onState(apply);window.buddy.onMotion(state=>{motion=state;selectClip();});window.buddy.getState().then(apply);
// Match the native grab area without evaluating animated or skinned geometry.
let hoverBounds=null,lastHoverCheck=0,hit=false,dragging=false;
function updateHoverBounds(){hoverBounds=grabArea(innerWidth,innerHeight,!!(motion.airborne||motion.dragging||motion.recovering));}
// Stable camera-space anchor: walking, accessories and limb poses cannot shake it.
const nameAnchor=new T.Vector3();let nameTagPosition={x:0,y:0};
function updateNameTag(){
  if(nameTag.hidden)return;
  nameAnchor.set(0,5.25,0).project(camera);
  const ratio=devicePixelRatio||1;
  const x=Math.round(Math.max(12,Math.min(innerWidth-12,(nameAnchor.x+1)*innerWidth/2))*ratio)/ratio;
  const y=Math.round(Math.max(24,(1-nameAnchor.y)*innerHeight/2)*ratio)/ratio;
  if(x!==nameTagPosition.x||y!==nameTagPosition.y){nameTagPosition={x,y};nameTag.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-100%)`;}
}
function setHit(value){if(value!==hit){hit=value;window.buddy.hit(value);canvas.style.cursor=value?'grab':'default';}}
addEventListener('mousemove',e=>{const now=performance.now();if(now-lastHoverCheck<16&&!dragging)return;lastHoverCheck=now;updateHoverBounds();setHit(dragging||contains(hoverBounds,e.clientX,e.clientY));});
addEventListener('mouseleave',()=>{if(!dragging)setHit(false);});
canvas.addEventListener('pointerdown',e=>{if(e.button===0&&!settings.clickThrough&&!settings.paused){setHit(true);dragging=true;canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';window.buddy.drag(true,false,{x:e.screenX,y:e.screenY});e.preventDefault();}});
canvas.addEventListener('pointermove',e=>{if(dragging)window.buddy.dragMove({x:e.screenX,y:e.screenY});});
function finishDrag(cancel=false,event){if(!dragging)return;dragging=false;canvas.style.cursor=hit?'grab':'default';window.buddy.drag(false,cancel,event?{x:event.screenX,y:event.screenY}:undefined);}
canvas.addEventListener('pointerup',e=>{finishDrag(false,e);if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);});
canvas.addEventListener('pointercancel',()=>finishDrag(true));
canvas.addEventListener('lostpointercapture',()=>finishDrag(true));
addEventListener('blur',()=>{finishDrag(true);setHit(false);});
addEventListener('dblclick',()=>window.buddy.showSettings());
addEventListener('contextmenu',e=>{e.preventDefault();window.buddy.menu();});
let nextFrame=0;
function frame(now){if(settings.paused){lastTime=now;return;}const fps=settings.frameLimit??60;if(fps>0){const period=1000/fps;if(now<nextFrame-.2)return;nextFrame=now+period-Math.max(0,(now-nextFrame)%period);}else nextFrame=now;
  const started=performance.now(),interval=now-lastTime,dt=Math.min(interval/1000,.05);lastTime=now;elapsed+=dt;
  window.buddy.frame();
  frameIntervals.push(interval);if(frameIntervals.length>240)frameIntervals.shift();
  camera.setViewOffset(innerWidth,innerHeight,-(motion.offsetX || 0),-(motion.offsetY || 0),innerWidth,innerHeight);
  if(rig)animateRig(rig,elapsed,motion.moving,settings.animation==='auto' && (motion.airborne||motion.dragging)?'fall':settings.animation);
  mixer?.update(dt);
  if(realAvatar){realAvatar.lighting=lighting;realAvatar.update(dt,settings,motion);}
  const dynamic=settings.ragdoll&&(motion.airborne||motion.dragging||motion.recovering),weight=dynamic?(motion.recovering?1-smoothstep(motion.getUpProgress||0):1):0;
  if(rig&&dynamic)for(const entry of demoDynamics){entry.state=stepJoint(entry.state,dt,motion,settings.ragdollStrength);entry.joint.rotation.x=T.MathUtils.lerp(entry.joint.rotation.x,entry.state.x,weight);entry.joint.rotation.z=T.MathUtils.lerp(entry.joint.rotation.z,entry.state.z,weight);}
  const target=T.MathUtils.degToRad(settings.facing || 0)+(source==='portrait'?0:motion.moving?motion.direction*.48:0)+(motion.look||0)*.35;
  pivot.rotation.y=T.MathUtils.lerp(pivot.rotation.y,target,1-Math.exp(-dt*8));
  pivot.rotation.z=dynamic?(motion.angle||0):T.MathUtils.lerp(pivot.rotation.z,motion.airborne?T.MathUtils.clamp(-motion.vx/6000,-.18,.18):0,1-Math.exp(-dt*10));
  pivot.position.set(Math.sin(pivot.rotation.z)*2.5,2.5-Math.cos(pivot.rotation.z)*2.5,0);
  if(settings.desktopLighting&&lighting?.available){const color=new T.Color().setRGB(...lighting.color).lerp(new T.Color(1,1,1),1-settings.lightingStrength*.7);key.color.lerp(color,1-Math.exp(-dt*4));rim.color.lerp(color,1-Math.exp(-dt*4));}else{key.color.lerp(new T.Color(0xfff5df),1-Math.exp(-dt*4));rim.color.lerp(new T.Color(0xa8dfff),1-Math.exp(-dt*4));}
  renderer.setRenderTarget(null);renderer.render(realAvatar?.scene || scene,camera);updateHoverBounds(now);updateNameTag();frames++;
  frameCosts.push(performance.now()-started);if(frameCosts.length>240)frameCosts.shift();
}
let animationRequest;function renderLoop(now){if(settings.paused){setTimeout(()=>renderLoop(performance.now()),200);return;}animationRequest=requestAnimationFrame(renderLoop);frame(now);}animationRequest=requestAnimationFrame(renderLoop);
window.petStartTestDriver=()=>{cancelAnimationFrame(animationRequest);if(!window.petTestTimer)window.petTestTimer=setInterval(()=>frame(performance.now()),1000/60);};
window.petDiagnostics=()=>({frames,source,motion,nameTag:{text:nameTag.textContent,visible:!nameTag.hidden,left:nameTagPosition.x,top:nameTagPosition.y},timing:{fps:frameIntervals.length*1000/frameIntervals.reduce((a,b)=>a+b,0),medianFrameMs:[...frameIntervals].sort((a,b)=>a-b)[Math.floor(frameIntervals.length/2)],p95FrameMs:[...frameIntervals].sort((a,b)=>a-b)[Math.floor(frameIntervals.length*.95)],meanWorkMs:frameCosts.reduce((a,b)=>a+b,0)/frameCosts.length},rig:rig?.type,joints:rig?Object.keys(rig.joints):[],clips:clips.map(c=>c.name),avatar:realAvatar?.diagnostics(),meshes:renderer.info.render.calls,error:document.getElementById('error').hidden?null:document.getElementById('error').textContent,alpha:renderer.getContext().getContextAttributes().alpha});
