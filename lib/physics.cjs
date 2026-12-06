const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
function limits(area,width,height,offset=0){return {left:area.x,right:Math.max(area.x,area.x+area.width-width),top:area.y,bottom:Math.max(area.y,Math.min(area.y+area.height-height,area.y+area.height-height-offset))};}
function releaseVelocity(samples,now,strength=1){
  const recent=samples.filter(p=>now-p.t<=110);
  if(recent.length<2)return {vx:0,vy:0};
  const mean=recent.reduce((a,p)=>({t:a.t+p.t,x:a.x+p.x,y:a.y+p.y}),{t:0,x:0,y:0});
  for(const key of ['t','x','y'])mean[key]/=recent.length;
  let denominator=0,vx=0,vy=0;
  for(const p of recent){const t=(p.t-mean.t)/1000;denominator+=t*t;vx+=t*(p.x-mean.x);vy+=t*(p.y-mean.y);}
  if(denominator<.00002)return {vx:0,vy:0};
  return {vx:clamp(vx/denominator*strength,-2800,2800),vy:clamp(vy/denominator*strength,-2800,2800)};
}
function shapeGeometry(bounds,angle,shape){
  if(!shape)return {bounds,rx:0,ry:0,cross:0,inertia:Infinity};
  const w=shape.halfWidth,h=shape.halfHeight,c=Math.cos(angle),s=Math.sin(angle);
  const rx=Math.hypot(w*c,h*s),ry=Math.hypot(w*s,h*c),cov=(h*h-w*w)*s*c;
  return {bounds:{left:bounds.left-shape.centerX+rx,right:bounds.right+shape.windowWidth-shape.centerX-rx,top:bounds.top-shape.centerY+ry,bottom:bounds.bottom+shape.windowHeight-shape.centerY-ry},rx,ry,cov,inertia:(w*w+h*h)/4};
}
function launch(x,y,velocity,bounds){return {x:clamp(x,bounds.left,bounds.right),y:clamp(y,bounds.top,bounds.bottom),vx:velocity.vx,vy:velocity.vy,angle:0,omega:clamp(velocity.vx/650-velocity.vy/1800,-5,5),gx:0,gy:0,impulseX:0,impulseY:0,impact:0,impactId:0,grounded:false,restTime:0,settled:false};}
function step(body,dt,bounds,{gravity=1800,bounce=.55,shape}={}){
  const next={...body},duration=clamp(dt,0,.05),startVx=next.vx,startVy=next.vy;let remaining=duration,hadImpact=false;
  while(remaining>1e-7&&!next.settled){
    const h=Math.min(remaining,1/240);remaining-=h;
    let geometry=shapeGeometry(bounds,next.angle||0,shape);
    if(shape&&next.grounded)next.omega+=gravity*(geometry.cov/geometry.ry)/geometry.inertia*h;
    next.angle=(next.angle||0)+(next.omega||0)*h;next.omega=(next.omega||0)*Math.exp(-.35*h);next.impact=(next.impact||0)*Math.exp(-6*h);
    next.x+=next.vx*h;next.y+=next.vy*h+gravity*h*h/2;next.vy+=gravity*h;next.vx*=Math.exp(-.3*h);next.grounded=false;
    geometry=shapeGeometry(bounds,next.angle,shape);const b=geometry.bounds;
    function collide(nx,ny,rx,ry){
      const cross=shape?ry*nx-rx*ny:0,normal=next.vx*nx+next.vy*ny+next.omega*cross;
      if(normal>=0)return;
      const incomingLinear=next.vx*nx+next.vy*ny;const restitution=-normal>120?bounce:0;let j=-(1+restitution)*normal/(1+cross*cross/geometry.inertia);
      next.vx+=j*nx;next.vy+=j*ny;next.omega=clamp(next.omega+j*cross/geometry.inertia,-8,8);
      if(shape&&incomingLinear< -120){const separating=next.vx*nx+next.vy*ny,minimum=-incomingLinear*bounce*.35;if(separating<minimum){const extra=minimum-separating;next.vx+=extra*nx;next.vy+=extra*ny;j+=extra;}}
      if(-normal>120){if(!hadImpact){next.impulseX=0;next.impulseY=0;hadImpact=true;}next.impulseX+=j*nx;next.impulseY+=j*ny;next.impact=Math.min(5,Math.hypot(next.impulseX,next.impulseY)/750);next.impactId=(next.impactId||0)+1;}
    }
    if(next.x<b.left){next.x=b.left;collide(1,0,-geometry.rx,geometry.rx?-geometry.cov/geometry.rx:0);}
    if(next.x>b.right){next.x=b.right;collide(-1,0,geometry.rx,geometry.rx?geometry.cov/geometry.rx:0);}
    if(next.y<b.top){next.y=b.top;collide(0,1,geometry.ry?-geometry.cov/geometry.ry:0,-geometry.ry);}
    if(next.y>=b.bottom){
      next.y=b.bottom;collide(0,-1,geometry.ry?geometry.cov/geometry.ry:0,geometry.ry);
      if(Math.abs(next.vy)<120){next.vy=0;next.grounded=true;}next.vx*=Math.exp(-8*h);next.omega*=Math.exp(-5*h);
    }
    if(next.grounded&&Math.abs(next.vx)<12&&Math.abs(next.omega)<.18){next.vx=0;next.restTime=(next.restTime||0)+h;if(next.restTime>.25){next.omega=0;next.settled=true;}}else next.restTime=0;
  }
  if(duration){next.gx=clamp((next.vx-startVx)/(duration*gravity),-25,25);next.gy=clamp((next.vy-startVy-gravity*duration)/(duration*gravity),-25,25);}
  return next;
}
module.exports={limits,releaseVelocity,launch,step,shapeGeometry};
