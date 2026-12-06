import * as T from 'three';
import { FLAGS, RBXRenderer, Outfit, OutfitRenderer, Authentication, API, Instance, CACHE } from 'roavatar-renderer';
import {createJoint,stepJoint,smoothstep} from '../lib/ragdoll.cjs';

// All Roblox requests go through the main process, retaining asset-format headers.
// The main process uses the app's isolated Roblox sign-in session for assets.
FLAGS.ONLINE_ASSETS=false;
const localAssets=new URL('avatar-assets/',location.href).href;
FLAGS.ASSETS_PATH=localAssets+'rbxasset/';
FLAGS.RIG_PATH=localAssets;
FLAGS.USE_WORKERS=false;
FLAGS.AUDIO_ENABLED=false;
FLAGS.GEAR_ENABLED=false;
FLAGS.LAYERED_CLOTHING_COOLDOWN=0;
FLAGS.API_REQUEST_RETRY=false;
FLAGS.INCLUDE_REQUEST_CREDENTIALS_OVERRIDE='omit';
let authFailure=false;
FLAGS.FETCH_FUNC=async(input,init={})=>{
  if(init.method && init.method!=='GET')throw new Error('Avatar loader only permits read requests');
  if(String(input).startsWith(localAssets))return fetch(input);
  const result=await window.buddy.avatarResource({url:String(input),headers:Object.fromEntries(new Headers(init.headers).entries())});
  if([401,403].includes(result.status))authFailure=true;
  const bytes=Uint8Array.from(atob(result.body),c=>c.charCodeAt(0));
  return new Response(bytes,{status:result.status,headers:result.headers});
};
FLAGS.IMAGE_FUNC=async url=>{
  if(url.startsWith(localAssets))return url;
  const result=await window.buddy.avatarResource({url});
  if([401,403].includes(result.status))authFailure=true;
  if(result.status!==200)return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1sAAAAASUVORK5CYII=';
  return `data:${result.headers['content-type']};base64,${result.body}`;
};

let setup;
export class RobloxAvatar {
  constructor(renderer,camera,report){
    this.renderer=renderer;this.camera=camera;this.report=report;this.scene=new T.Scene();this.ready=false;this.destroyed=false;this.animation='';this.loadError=null;
    this.ambient=new T.HemisphereLight(0xffffff,0x939bad,2.1);this.scene.add(this.ambient);
    this.keyLight=new T.DirectionalLight(0xffffff,2.6);this.keyLight.position.set(3,7,-8);this.scene.add(this.keyLight);
    this.fillLight=new T.DirectionalLight(0xe5f4ff,1.3);this.fillLight.position.set(-6,4,4);this.scene.add(this.fillLight);
    this.lighting=null;this.clock=0;this.dynamicWeight=0;this.wasDynamic=false;
  }
  async load(profile,rig){
    RBXRenderer.renderer=this.renderer;
    const renderScene=RBXRenderer.addScene(false);this.renderScene=renderScene;
    renderScene.scene=this.scene;renderScene.camera=this.camera;
    setup ||= RBXRenderer.boilerplateSetup();await setup;
    if(this.destroyed)return;
    authFailure=false;
    // Failed responses must be retried after sign-in, and switching account must
    // not reuse the previous session's in-memory resources.
    for(const cache of Object.values(CACHE))if(cache?.map){for(const key of [...cache.map.keys()])cache.delete(key);}
    const outfit=new Outfit();outfit.fromJson(profile.avatar);outfit.playerAvatarType=rig;
    this.rig=rig;this.profile=profile;
    this.report(`Loading @${profile.name} · ${rig} parts, clothing and animations…`);
    const avatar=new OutfitRenderer(new Authentication(),outfit,renderScene);this.avatar=avatar;
    avatar.doCameraUpdateOnLoad=false;avatar.doCameraUpdate=false;avatar.doMoveLoose=false;avatar.doAddInstance=false;
    const loaded=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Avatar loading timed out. Check your connection and retry.')),120000);
      avatar.onSuccess.Connect(()=>{clearTimeout(timer);resolve();});
      avatar.onError.Connect(reason=>{clearTimeout(timer);reject(new Error(authFailure?'Sign in to Roblox to load this avatar’s protected assets.':`Roblox avatar ${reason} could not be loaded.`));});
      avatar.onRenderError.Connect(()=>{this.loadError='One or more avatar parts failed to render.';});
    });
    await loaded;if(this.destroyed)return;
    const headAsset=outfit.assets.find(a=>a.assetType.name==='DynamicHead'||a.assetType.name==='Head');
    // Only an unequipped default head uses the bundled platform classic head.
    // Equipped head assets are always loaded as supplied by Roblox.
    if(!headAsset){
      const head=avatar.currentRig.FindFirstChild('Head');
      if(head?.className==='MeshPart'){head.setProperty('MeshId','rbxasset://avatar/heads/head.mesh');head.setProperty('TextureID','');head.FindFirstChildOfClass('FaceControls')?.Destroy();}
      const mesh=head?.FindFirstChildOfClass('SpecialMesh');if(mesh){mesh.setProperty('MeshId','rbxasset://avatar/heads/head.mesh');mesh.setProperty('TextureId','');}
      if(head && !outfit.containsAssetType('Face') && !head.FindFirstChildOfClass('Decal')){const face=new Instance('Decal');face.setProperty('Texture','rbxasset://textures/face.png');face.setParent(head);}
    }
    avatar.doAddInstance=true;RBXRenderer.addInstance(avatar.currentRig,avatar.auth,renderScene);
    const compiled=await renderScene.waitUntilFullyCompiled(avatar.currentRig.GetDescendants(),45);
    if(authFailure)throw new Error('Sign in to Roblox to load this avatar’s protected meshes and textures.');
    if(!compiled)throw new Error(this.loadError || 'Avatar geometry did not finish loading.');
    await avatar.setMainAnimation('idle');avatar.animateOnce(0);this.renderer.setRenderTarget(null);this.renderer.render(this.scene,this.camera);
    this.scene.rotation.y=Math.PI;
    this.scene.updateMatrixWorld(true);
    const bounds=new T.Box3().setFromObject(this.scene,true),size=bounds.getSize(new T.Vector3());this.initialBounds={min:bounds.min.toArray(),max:bounds.max.toArray()};
    if(!Number.isFinite(size.y) || size.y<=0)throw new Error('Roblox returned no visible avatar geometry.');
    const scale=5/Math.max(size.y,size.x/.82);
    this.localCenter=bounds.getCenter(new T.Vector3()).applyMatrix4(this.scene.matrixWorld.clone().invert());this.centerOffset=new T.Vector3();this.normalScale=scale;this.homeX=-(bounds.min.x+bounds.max.x)*.5*scale;
    this.scene.scale.setScalar(scale);this.scene.position.set(-(bounds.min.x+bounds.max.x)*.5*scale,-bounds.min.y*scale,-(bounds.min.z+bounds.max.z)*.5*scale);
    this.footMeshes=['LeftFoot','RightFoot','Left Leg','Right Leg'].flatMap(name=>{
      const part=avatar.currentRig.FindFirstChild(name);return part?(renderScene.renderDescs.get(part)?.results || []).filter(mesh=>mesh.isMesh):[];
    });
    this.groundBox=new T.Box3();this.footBox=new T.Box3();
    this.bodyMeshes=avatar.currentRig.GetChildren().filter(part=>part.className==='Part'||part.className==='MeshPart').flatMap(part=>(renderScene.renderDescs.get(part)?.results||[]).filter(mesh=>mesh.isMesh));
    this.joints=avatar.currentRig.GetDescendants().filter(joint=>['Motor6D','AnimationConstraint'].includes(joint.className)&&joint.HasProperty('Transform')).map((joint,index)=>({joint,state:createJoint(joint.name,index),restOrientation:[...joint.Prop('Transform').Orientation]})).filter(entry=>entry.state.kind);
    this.bonePoint=new T.Vector3();
    this.ready=true;
    const names=Object.keys(avatar.animatorW?.data.animationSet || {}).filter(name=>avatar.hasAnimationSetAnimation(name));
    this.report(JSON.stringify({type:'clips',names,message:`@${profile.name} · ${rig} · ${names.length} Roblox animation states loaded${rig==='R6'?' · classic R6 animations':''}`}));
  }
  update(dt,settings,motion){
    if(!this.ready || this.destroyed)return;
    this.clock+=dt;const dynamic=settings.ragdoll&&(motion.airborne||motion.dragging||motion.recovering);
    const automatic=dynamic?'idle':motion.behaviorAnimation || ((motion.airborne||motion.dragging)&&this.avatar.hasAnimationSetAnimation('fall')?'fall':motion.moving?'walk':'idle');
    const animation=dynamic?'idle':settings.animation==='auto'?automatic:settings.animation;
    if(animation!==this.animation){this.animation=animation;this.avatar.setMainAnimation(animation).then(()=>{if(!this.avatar.animatorW?.data.currentAnimationTrack && !this.destroyed)this.report(`Animation “${animation}” is unavailable for this ${this.rig} avatar.`);}).catch(e=>this.report(e.message));}
    // Restore the animator's untouched pose before advancing it. Some clips do
    // not key every joint/axis; leaving our last physics pose in Transform makes
    // it feed back into the following frame and persist after getting up.
    for(const entry of this.joints)if(entry.nativeTransform){
      entry.joint.setProperty('Transform',entry.nativeTransform,true);
      if(entry.joint.className==='Motor6D')entry.joint.Changed.Fire('C0');
      entry.nativeTransform=null;
    }
    const adjust=dynamic;
    this.avatar.doAddInstance=!adjust;this.avatar.animateOnce(dt);
    const weight=dynamic?(motion.recovering?1-smoothstep(motion.getUpProgress||0):1):0;
    if(adjust){
      for(const entry of this.joints){
        if(dynamic){
          if(!this.wasDynamic){entry.state.x=0;entry.state.z=0;entry.state.vz=-(Math.cos(this.scene.rotation.y)>=0?1:-1)*(motion.omega||0)*.25;entry.state.vx=0;entry.state.lastOmega=motion.omega||0;entry.state.impactId=-1;}
          const parentKind={knee:'hip',ankle:'knee',elbow:'shoulder',wrist:'elbow'}[entry.state.kind];const parent=parentKind?this.joints.find(e=>e.state.kind===parentKind&&e.state.side===entry.state.side):null;
          entry.state=stepJoint(entry.state,dt,{...motion,rollSign:Math.cos(this.scene.rotation.y)>=0?1:-1,parentAngle:(parent?.state.z||0)+entry.restOrientation[2]*Math.PI/180},settings.ragdollStrength);
          if(/root/i.test(entry.joint.name)){entry.state.x=0;entry.state.z=0;entry.state.vx=0;entry.state.vz=0;}
        }
        entry.nativeTransform=entry.joint.Prop('Transform').clone();
        const cf=entry.nativeTransform.clone();
        if(dynamic){cf.Orientation[1]=T.MathUtils.lerp(cf.Orientation[1],entry.restOrientation[1],weight);const crouch=motion.recovering&&entry.state.kind==='knee'?-Math.sin((motion.getUpProgress||0)*Math.PI)*.4:0;cf.Orientation[0]=T.MathUtils.lerp(cf.Orientation[0],entry.restOrientation[0]+(entry.state.x+crouch)*180/Math.PI,weight);cf.Orientation[2]=T.MathUtils.lerp(cf.Orientation[2],entry.restOrientation[2]+entry.state.z*180/Math.PI,weight);}
        entry.joint.setProperty('Transform',cf,true);
        if(entry.joint.className==='Motor6D')entry.joint.Changed.Fire('C0');
      }
      this.avatar.currentRig.preRender();RBXRenderer.addInstance(this.avatar.currentRig,this.avatar.auth,this.renderScene);
    }
    this.avatar.doAddInstance=true;this.dynamicWeight=weight;this.wasDynamic=dynamic;
    const target=Math.PI+T.MathUtils.degToRad(settings.facing || 0)+(motion.moving?motion.direction*.55:0)+(settings.randomBehavior?(motion.look||0)*.35:0);
    this.scene.rotation.y=T.MathUtils.lerp(this.scene.rotation.y,target,1-Math.exp(-dt*8));
    this.scene.rotation.z=dynamic?(motion.angle||0):T.MathUtils.lerp(this.scene.rotation.z,motion.airborne?T.MathUtils.clamp(-motion.vx/6000,-.18,.18):0,1-Math.exp(-dt*10));
    this.scene.rotation.x=T.MathUtils.lerp(this.scene.rotation.x,motion.dragging?T.MathUtils.clamp((motion.gx||0)*.006,-.1,.1):0,1-Math.exp(-dt*6));
    this.scene.scale.setScalar(this.normalScale);
    if(dynamic){
      // Keep the body's rest centre fixed as it rotates. Grounding on whichever
      // limb is lowest every airborne frame used to make the torso jump around.
      this.centerOffset.copy(this.localCenter).multiplyScalar(this.normalScale).applyQuaternion(this.scene.quaternion);
      this.scene.position.set(0,2.5,0).sub(this.centerOffset);
    }
    this.scene.updateMatrixWorld(true);this.groundBox.makeEmpty();
    if(!dynamic||motion.grounded||motion.recovering){
      for(const mesh of dynamic?this.bodyMeshes:this.footMeshes){if(mesh.isSkinnedMesh)mesh.skeleton.update();this.footBox.setFromObject(mesh,true);this.groundBox.union(this.footBox);}
      if(Number.isFinite(this.groundBox.min.y)){
        const blend=motion.recovering?smoothstep(motion.getUpProgress||0):1;
        this.scene.position.y-=this.groundBox.min.y*blend;
      }
    }
    if(!dynamic)this.scene.position.x=T.MathUtils.lerp(this.scene.position.x,this.homeX,1-Math.exp(-dt*8));
    this.updateLighting(dt,settings);
  }
  updateLighting(dt,settings){
    const input=settings.desktopLighting&&this.lighting?.available?this.lighting:null,strength=input?settings.lightingStrength:0;
    const cast=color=>new T.Color().setRGB(...(color||[1,1,1])).lerp(new T.Color(1,1,1),1-strength*.7);
    const factor=1-Math.exp(-dt*4),brightness=input?input.luminance:.65;
    this.ambient.color.lerp(cast(input?.color),factor);this.keyLight.color.lerp(cast(input?.right),factor);this.fillLight.color.lerp(cast(input?.left),factor);
    this.ambient.intensity=T.MathUtils.lerp(this.ambient.intensity,2.1*(1-strength)+(.6+brightness*2.4)*strength,factor);
    this.keyLight.intensity=T.MathUtils.lerp(this.keyLight.intensity,2.6*(1-strength)+(1+brightness*2.4)*strength,factor);
  }
  diagnostics(){
    const rig=this.avatar?.currentRig;
    const data=this.avatar?.animatorW?.data;
    const track=data?.currentAnimationTrack;
    const pose=[];this.scene.updateMatrixWorld(true);this.scene.traverse(mesh=>{if(mesh.isSkinnedMesh){mesh.skeleton.update();for(const bone of mesh.skeleton.bones.slice(0,18))pose.push([...bone.matrixWorld.elements].map(n=>Math.round(n*10000)/10000));}else if(mesh.isMesh)pose.push([...mesh.matrixWorld.elements].map(n=>Math.round(n*10000)/10000));});
    return {ready:this.ready,rig:this.rig,error:this.loadError,pose,neck:this.joints?.filter(e=>e.state.kind==='neck').map(e=>({name:e.joint.name,orientation:[...e.joint.Prop('Transform').Orientation],physicsOverride:!!e.nativeTransform})),ragdoll:{weight:this.dynamicWeight,joints:this.joints?.map(e=>({name:e.joint.name,x:e.state.x,z:e.state.z}))},lighting:this.lighting,groundingMeshes:this.footMeshes?.length,parts:rig?.GetChildren().filter(p=>p.className==='MeshPart'||p.className==='Part').map(p=>p.name),descendants:rig?.GetDescendants().length,animation:this.animation,animationStates:Object.keys(data?.animationSet || {}),animationAssets:Object.fromEntries(Object.entries(data?.animationSet || {}).map(([k,v])=>[k,v.map(e=>String(e.id))])),track:track?{isPlaying:track.isPlaying,timePosition:track.timePosition,length:track.length,keyframeGroups:track.keyframeGroups.length,curves:track.curves.length}:null,loading:API.Misc.getCurrentlyLoadingLabels()};
  }
  destroy(){this.destroyed=true;this.avatar?.destroy();this.renderScene?.destroy();const index=RBXRenderer.scenes.indexOf(this.renderScene);if(index>0)RBXRenderer.scenes.splice(index,1);this.ready=false;}
}
