import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export function makeRig(type) {
  const root=new T.Group(), joints={};
  const skin=new T.MeshStandardMaterial({color:0xf7ca69,roughness:0.65});
  const shirt=new T.MeshStandardMaterial({color:0x82d9b0,roughness:0.75});
  const pants=new T.MeshStandardMaterial({color:0x374c69,roughness:0.8});
  const shoes=new T.MeshStandardMaterial({color:0x202b40,roughness:0.7});
  function part(name,parent,pos,size,material,offset=[0,0,0]) {
    const joint=new T.Group();joint.name=name;joint.position.set(...pos);parent.add(joint);joints[name]=joint;
    const mesh=new T.Mesh(new RoundedBoxGeometry(...size,2,0.075),material);mesh.position.set(...offset);joint.add(mesh);return joint;
  }
  const r15=type==='R15';
  const hips=part('hips',root,[0,2.15,0],[1.65,r15?0.65:1.85,0.85],shirt,r15?[0,.25,0]:[0,.8,0]);
  const torso=r15?part('torso',hips,[0,.85,0],[1.9,1.15,.9],shirt,[0,.35,0]):hips;
  const head=part('head',torso,[0,r15?1.35:2.35,0],[1.2,1.12,1.08],skin);
  const ink=new T.MeshBasicMaterial({color:0x2c2730});
  for(const sx of [-1,1]) {const eye=new T.Mesh(new T.SphereGeometry(.062,12,12),ink);eye.scale.y=1.25;eye.position.set(sx*.22,.07,.55);head.add(eye);}
  const smile=new T.Line(new T.BufferGeometry().setFromPoints(Array.from({length:17},(_,i)=>{const a=Math.PI+(i/16)*Math.PI;return new T.Vector3(Math.cos(a)*.23,-.1+Math.sin(a)*.13,.551);})),new T.LineBasicMaterial({color:0x2c2730}));head.add(smile);
  for(const side of [-1,1]) {
    const tag=side<0?'left':'right';
    const arm=part(`${tag}Arm`,torso,[side*1.28,r15?.8:1.65,0],[.63,r15?.85:1.8,.73],skin,[0,r15?-.35:-.72,0]);
    if(r15){const elbow=part(`${tag}Elbow`,arm,[0,-.85,0],[.6,.7,.68],skin,[0,-.3,0]);part(`${tag}Hand`,elbow,[0,-.76,0],[.6,.38,.68],skin);}
    const leg=part(`${tag}Leg`,hips,[side*.46,-.12,0],[.8,r15?.88:1.94,.82],pants,[0,r15?-.4:-.93,0]);
    if(r15){const knee=part(`${tag}Knee`,leg,[0,-.92,0],[.77,.8,.8],pants,[0,-.35,0]);part(`${tag}Foot`,knee,[0,-.82,.12],[.8,.35,1.05],shoes);}
  }
  const badge=new T.Mesh(new RoundedBoxGeometry(.45,.45,.04,1,.04),new T.MeshStandardMaterial({color:0xe9fff1}));badge.rotation.z=.2;badge.position.set(.38,r15?.5:1.15,.47);torso.add(badge);
  return {root,joints,type};
}
export function animateRig(rig,time,moving,animation) {
  const j=rig.joints;
  for(const joint of Object.values(j)) joint.rotation.set(0,0,0);
  const mode=animation==='auto'?(moving?'walk':'idle'):animation;
  const stride=Math.sin(time*7), opposite=Math.sin(time*7+Math.PI);
  if(mode==='walk') {
    j.leftLeg.rotation.x=stride*.5;j.rightLeg.rotation.x=opposite*.5;
    j.leftArm.rotation.x=opposite*.5;j.rightArm.rotation.x=stride*.5;
    if(j.leftKnee){j.leftKnee.rotation.x=Math.max(0,-stride)*.6;j.rightKnee.rotation.x=Math.max(0,stride)*.6;j.leftElbow.rotation.x=-.18;j.rightElbow.rotation.x=-.18;}
    rig.root.position.y=Math.abs(stride)*.06;
  } else if(mode==='fall') {
    j.leftArm.rotation.z=-1.1;j.rightArm.rotation.z=1.1;j.leftLeg.rotation.x=.18;j.rightLeg.rotation.x=-.18;rig.root.position.y=0;
  } else if(mode==='wave') {
    j.rightArm.rotation.z=2.5+Math.sin(time*7)*.18;j.rightArm.rotation.x=-.2;j.head.rotation.z=Math.sin(time*2)*.08;
    rig.root.position.y=0;
  } else if(mode==='dance') {
    j.hips.rotation.z=Math.sin(time*5)*.15;j.leftArm.rotation.z=-1.1+Math.sin(time*5)*.4;j.rightArm.rotation.z=1.1+Math.cos(time*5)*.4;
    j.leftLeg.rotation.x=stride*.2;j.rightLeg.rotation.x=opposite*.2;rig.root.position.y=Math.abs(Math.sin(time*5))*.2;
  } else {
    j.leftArm.rotation.z=-.04-Math.sin(time*1.8)*.03;j.rightArm.rotation.z=.04+Math.sin(time*1.8)*.03;j.head.rotation.y=Math.sin(time*.7)*.08;
    rig.root.position.y=Math.sin(time*1.8)*.025;
  }
  rig.root.position.y+=rig.baseY || 0;
}
