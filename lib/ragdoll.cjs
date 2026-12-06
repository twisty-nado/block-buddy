const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function jointKind(name){const n=name.replaceAll(' ','').toLowerCase();if(n.includes('shoulder'))return 'shoulder';if(n.includes('elbow'))return 'elbow';if(n.includes('wrist'))return 'wrist';if(n.includes('hip'))return 'hip';if(n.includes('knee'))return 'knee';if(n.includes('ankle'))return 'ankle';if(n.includes('neck'))return 'neck';if(n.includes('waist')||n.includes('root'))return 'spine';return null;}
const JOINT_LIMITS={shoulder:{x:[-1.7,1.7],z:[-1.65,1.65]},elbow:{x:[-.04,2.2],z:[-.06,.06]},wrist:{x:[-.35,.35],z:[-.25,.25]},hip:{x:[-1.1,.85],z:[-.6,.6]},knee:{x:[-2.05,.04],z:[-.045,.045]},ankle:{x:[-.4,.4],z:[-.18,.18]},neck:{x:[-.35,.35],z:[-.35,.35]},spine:{x:[-.2,.2],z:[-.22,.22]}};
function createJoint(name,index=0){return {name,kind:jointKind(name),side:/left/i.test(name)?-1:1,x:0,z:0,vx:0,vz:0,index,impactId:-1,lastOmega:0};}
function stepJoint(joint,dt,motion,strength=1){
  const next={...joint},kind=joint.kind,limits=JOINT_LIMITS[kind]||JOINT_LIMITS.spine;
  const lever={shoulder:1,elbow:.65,wrist:.2,hip:.7,knee:.55,ankle:.2,neck:.3,spine:.12}[kind]||.1;
  const hinge=kind==='knee'||kind==='elbow',restX=kind==='knee'?-.16:kind==='elbow'?.16:0,omega=motion.omega||0,rollSign=motion.rollSign??1;
  // Limbs lag changes in spin. No arbitrary, per-index twisting forces.
  next.vz-=rollSign*clamp(omega-(next.lastOmega||0),-8,8)*lever*.35;next.lastOmega=omega;
  if((motion.impactId||0)!==next.impactId){
    next.impactId=motion.impactId||0;
    const ix=motion.impulseX??0,iy=motion.impulseY??0,angle=motion.angle||0;
    const lateral=rollSign*(ix*Math.cos(angle)+iy*Math.sin(angle))/800;
    next.vz+=clamp(lateral*lever*strength,-5,5);
    const flex=Math.min(3,Math.hypot(ix,iy)/850)*lever*strength;
    next.vx+=flex*(kind==='knee'?-1:kind==='elbow'?1:next.side*.25);
  }
  let left=clamp(dt,0,.05);
  while(left>1e-7){const h=Math.min(left,1/240);left-=h;
    const recovering=!!motion.recovering,p=clamp(motion.getUpProgress||0,0,1),supported=!motion.airborne||motion.grounded;
    // Gravity acts on the whole body in free fall, and bends supported limbs.
    const gravity=supported?(motion.gravity||1800)/1800:0;
    const angle=(motion.angle||0)+rollSign*((motion.parentAngle||0)+next.z);
    const air=motion.airborne?clamp((motion.vx||0)/1800,-1.5,1.5):0;
    const forceZ=-rollSign*Math.sin(angle)*gravity*lever*5-rollSign*air*lever*.65;
    const forceX=hinge?0:-(motion.gy||0)*lever*.08;
    const stiffness=recovering?8+p*22:hinge?2.5:.5,damping=recovering?8:hinge?3:1.7;
    next.vz+=(forceZ*strength-stiffness*next.z-damping*next.vz)*h;
    next.vx+=(forceX*strength-stiffness*(next.x-(recovering?0:restX))-damping*next.vx)*h;
    next.vz=clamp(next.vz,-7,7);next.vx=clamp(next.vx,-6,6);
    next.z+=next.vz*h;next.x+=next.vx*h;
    for(const [axis,v]of [['x','vx'],['z','vz']]){const [min,max]=limits[axis];if(next[axis]<min||next[axis]>max){next[axis]=clamp(next[axis],min,max);next[v]*=-.12;}}
  }
  return next;
}
const smoothstep=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
module.exports={jointKind,createJoint,stepJoint,smoothstep,JOINT_LIMITS};
