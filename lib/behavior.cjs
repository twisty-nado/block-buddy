class WanderBrain{
  constructor(random=Math.random){this.random=random;this.mode='walk';this.remaining=2;this.direction=1;this.speed=1;this.look=0;this.animation='';}
  resume(){this.mode='walk';this.remaining=2+this.random()*2;this.animation='';}
  tick(dt,{enabled=true,random=true,clips=[]}={}){
    if(!enabled)return {moving:false,speed:1,turn:0,look:0,animation:''};
    if(!random)return {moving:true,speed:1,turn:0,look:0,animation:''};
    this.remaining-=dt;let turn=0;
    if(this.remaining<=0){
      if(this.mode==='walk'){
        this.mode='idle';this.remaining=1.2+this.random()*3.5;this.look=(this.random()-.5)*1.15;
        const gestures=clips.filter(name=>/^(dance[123]|wave|cheer|laugh|point)$/.test(name));
        this.animation=gestures.length && this.random()<.35?gestures[Math.floor(this.random()*gestures.length)]:'';
      }else{
        this.resume();this.remaining=2+this.random()*6;this.speed=.65+this.random()*.8;this.look=0;
        if(this.random()<.35)turn=-1;
      }
    }
    return {moving:this.mode==='walk',speed:this.speed,turn,look:this.look,animation:this.animation};
  }
}
module.exports={WanderBrain};
