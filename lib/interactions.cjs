const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Body-sized boxes ignore the transparent padding around each native window.
function body(b){const s=b.size();return {x:b.x+s.width/2,y:b.y+s.height-b.settings.size*.43,hx:b.settings.size*.22,hy:b.settings.size*.4,revision:b.placementRevision||0};}
function velocity(b){return b.flight?{x:b.flight.vx,y:b.flight.vy}:{x:b.motion?.moving?b.direction*b.settings.speed:0,y:0};}
function contact(a,b,previousA=a,previousB=b){
  const x=a.x-b.x,y=a.y-b.y,hx=a.hx+b.hx,hy=a.hy+b.hy;
  const px=hx-Math.abs(x),py=hy-Math.abs(y);
  if(px>0&&py>0)return px<py?{nx:x>=0?1:-1,ny:0,depth:px}:{nx:0,ny:y>=0?1:-1,depth:py};
  const start=[previousA.x-previousB.x,previousA.y-previousB.y],delta=[x-start[0],y-start[1]],half=[hx,hy];let enter=0,exit=1,axis=0;
  for(let i=0;i<2;i++){
    if(Math.abs(delta[i])<1e-8){if(Math.abs(start[i])>half[i])return null;continue;}
    const t1=(-half[i]-start[i])/delta[i],t2=(half[i]-start[i])/delta[i];const lo=Math.min(t1,t2),hi=Math.max(t1,t2);
    if(lo>enter){enter=lo;axis=i;}exit=Math.min(exit,hi);if(enter>exit)return null;
  }
  if(enter<=0||enter>1)return null;
  return {nx:axis===0?(delta[0]>0?-1:1):0,ny:axis===1?(delta[1]>0?-1:1):0,depth:0,swept:true,time:enter};
}
class BuddyInteractions{
  constructor(){this.previous=new Map();this.cooldown=new Map();this.lastStep=0;this.stats={bumps:0,impacts:0};}
  step(all,now){
    if(now-this.lastStep<8)return;this.lastStep=now;
    const buddies=all.filter(b=>b.alive()&&b.settings.interactions&&!b.settings.paused),current=new Map(buddies.map(b=>[b.id,body(b)]));
    for(let i=0;i<buddies.length;i++)for(let j=i+1;j<buddies.length;j++){
      const a=buddies[i],b=buddies[j];if(a.drag||b.drag||String(a.display().id)!==String(b.display().id))continue;
      const ba=current.get(a.id),bb=current.get(b.id),oldA=this.previous.get(a.id),oldB=this.previous.get(b.id),pa=oldA?.revision===ba.revision?oldA:ba,pb=oldB?.revision===bb.revision?oldB:bb;
      const key=[a.id,b.id].sort().join('|');const hit=contact(ba,bb,pa,pb);if(!hit){this.cooldown.delete(key);continue;}
      if(now-(this.cooldown.get(key)??-Infinity)<450)continue;
      const va=velocity(a),vb=velocity(b),approach=(va.x-vb.x)*hit.nx+(va.y-vb.y)*hit.ny;
      if(hit.swept){a.x=pa.x+(ba.x-pa.x)*hit.time-a.size().width/2;a.y=pa.y+(ba.y-pa.y)*hit.time-a.size().height+a.settings.size*.43;b.x=pb.x+(bb.x-pb.x)*hit.time-b.size().width/2;b.y=pb.y+(bb.y-pb.y)*hit.time-b.size().height+b.settings.size*.43;}
      const separation=(hit.depth+2)/2;
      for(const [buddy,sign]of [[a,1],[b,-1]]){
        const bounds=buddy.bounds();buddy.x=clamp(buddy.x+hit.nx*separation*sign,bounds.left,bounds.right);buddy.y=clamp(buddy.y+hit.ny*separation*sign,bounds.top,bounds.bottom);
        if(buddy.flight){buddy.flight.x=buddy.x;buddy.flight.y=buddy.y;}
      }
      if(approach<-320&&(a.flight||b.flight)){
        const ma=a.settings.size**2,mb=b.settings.size**2,impulse=-1.45*approach/(1/ma+1/mb);
        const kick=Math.min(500,Math.abs(approach)*.28);
        for(const [buddy,v,mass,sign]of [[a,va,ma,1],[b,vb,mb,-1]]){
          const old=buddy.flight,angle=old?.angle||0,impactId=(old?.impactId||0)+1;
          buddy.throw({vx:clamp(v.x+impulse/mass*hit.nx*sign,-2800,2800),vy:clamp(v.y+impulse/mass*hit.ny*sign-kick,-2800,2800)},buddy.x,buddy.y);
          Object.assign(buddy.flight,{impulseX:impulse/mass*hit.nx*sign,impulseY:impulse/mass*hit.ny*sign-kick,angle,omega:clamp((old?.omega||0)+sign*approach/220,-12,12),gx:hit.nx*sign*Math.min(25,-approach/80),gy:hit.ny*sign*Math.min(25,-approach/80),impact:Math.min(5,-approach/500),impactId});buddy.stats.collisions=(buddy.stats.collisions||0)+1;
        }
        this.stats.impacts++;
      }else if(approach<0||hit.depth>0){
        a.direction=ba.x<=bb.x?-1:1;b.direction=-a.direction;for(const [buddy,nx,ny]of [[a,hit.nx,hit.ny],[b,-hit.nx,-hit.ny]])if(buddy.flight){const dot=buddy.flight.vx*nx+buddy.flight.vy*ny;if(dot<0){buddy.flight.vx-=1.35*dot*nx;buddy.flight.vy-=1.35*dot*ny;}}this.stats.bumps++;
      }
      this.cooldown.set(key,now);
    }
    this.previous=new Map(buddies.map(b=>[b.id,body(b)]));
    const ids=new Set(buddies.map(b=>b.id));for(const key of this.cooldown.keys())if(key.split('|').some(id=>!ids.has(id)))this.cooldown.delete(key);
  }
}
module.exports={body,contact,BuddyInteractions};
