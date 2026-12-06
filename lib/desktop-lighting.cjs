const {desktopCapturer,screen}=require('electron');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function average(bitmap,width,height,rect){
  const x0=clamp(Math.floor(rect.x),0,width-1),y0=clamp(Math.floor(rect.y),0,height-1),x1=clamp(Math.ceil(rect.x+rect.width),x0+1,width),y1=clamp(Math.ceil(rect.y+rect.height),y0+1,height);
  let r=0,g=0,b=0,n=0;
  for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){const i=(y*width+x)*4;b+=bitmap[i];g+=bitmap[i+1];r+=bitmap[i+2];n++;}
  return n?[r/n/255,g/n/255,b/n/255]:[.5,.5,.5];
}
class DesktopLighting{
  constructor(getBuddies){this.getBuddies=getBuddies;this.active=false;this.stopped=false;this.timer=null;this.stats={captures:0,failures:0};}
  start(){this.timer=setInterval(()=>this.sample(),2000);this.sample();}
  stop(){this.stopped=true;clearInterval(this.timer);}
  async sample(){
    const buddies=this.getBuddies().filter(b=>b.alive()&&b.settings.desktopLighting&&!b.settings.paused);if(this.active||this.stopped||!buddies.length)return;this.active=true;const started=performance.now();
    try{
      const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:240,height:135},fetchWindowIcons:false});if(this.stopped)return;
      this.stats.captures++;const displays=screen.getAllDisplays();
      for(const buddy of buddies){if(!buddy.alive())continue;const win=buddy.window.getBounds(),display=screen.getDisplayMatching(win),source=sources.find(s=>s.display_id===String(display.id)) || (displays.length===1?sources[0]:null);if(!source||source.thumbnail.isEmpty())continue;
        const image=source.thumbnail,size=image.getSize(),bitmap=image.toBitmap(),sx=size.width/display.bounds.width,sy=size.height/display.bounds.height;
        const rect={x:(win.x-display.bounds.x+win.width*.22)*sx,y:(win.y-display.bounds.y+win.height*.25)*sy,width:win.width*.56*sx,height:win.height*.7*sy};
        const color=average(bitmap,size.width,size.height,rect),left=average(bitmap,size.width,size.height,{...rect,width:rect.width/2}),right=average(bitmap,size.width,size.height,{...rect,x:rect.x+rect.width/2,width:rect.width/2});
        const luminance=.2126*color[0]+.7152*color[1]+.0722*color[2];const value={available:true,color,left,right,luminance,strength:buddy.settings.lightingStrength};buddy.lighting=value;buddy.window.webContents.send('lighting',value);
      }
    }catch{this.stats.failures++;}finally{this.stats.lastCaptureMs=performance.now()-started;this.stats.maxCaptureMs=Math.max(this.stats.maxCaptureMs||0,this.stats.lastCaptureMs);this.active=false;}
  }
}
module.exports={DesktopLighting,average};
