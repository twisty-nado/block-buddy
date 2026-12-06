const fs=require('node:fs');
class Updates{
  constructor({updater,version,installed,preferencesPath,send=()=>{},beforeInstall=()=>{}}){
    Object.assign(this,{updater,version,installed,preferencesPath,send,beforeInstall});
    this.preferences={autoCheck:true};try{const saved=JSON.parse(fs.readFileSync(preferencesPath,'utf8'));if(typeof saved.autoCheck==='boolean')this.preferences.autoCheck=saved.autoCheck;}catch{}
    this.state={phase:installed?'idle':'unavailable',currentVersion:version,latestVersion:null,progress:0,checkedAt:null,message:installed?'Ready to check for updates.':'Install Block Buddy to enable in-app updates.'};
    updater.autoDownload=false;updater.autoInstallOnAppQuit=false;updater.allowPrerelease=false;updater.allowDowngrade=false;updater.logger=null;
    updater.on('checking-for-update',()=>this.set({phase:'checking',message:'Checking GitHub Releases…',progress:0}));
    updater.on('update-available',info=>this.set({phase:'available',latestVersion:info.version,message:`Block Buddy ${info.version} is available.`,checkedAt:new Date().toISOString()}));
    updater.on('update-not-available',()=>this.set({phase:'current',latestVersion:null,message:'You’re up to date.',checkedAt:new Date().toISOString()}));
    updater.on('download-progress',p=>this.set({phase:'downloading',progress:Math.max(0,Math.min(100,p.percent||0)),message:`Downloading update · ${Math.round(p.percent||0)}%`}));
    updater.on('update-downloaded',info=>this.set({phase:'downloaded',progress:100,latestVersion:info.version,message:'Your update is ready. Restart to install it.'}));
    updater.on('error',()=>this.fail());
  }
  snapshot(){return {...this.state,autoCheck:this.preferences.autoCheck,installed:this.installed};}
  set(patch){if(this.stopped)return;this.state={...this.state,...patch};this.send(this.snapshot());}
  fail(){this.set({phase:'error',progress:0,message:'The update could not be completed. Check your connection and try again.'});}
  setAutoCheck(value){if(typeof value!=='boolean')throw new Error('Invalid automatic update setting');this.preferences.autoCheck=value;fs.writeFileSync(this.preferencesPath,JSON.stringify(this.preferences,null,2));this.send(this.snapshot());return this.snapshot();}
  async check(){
    if(!this.installed||this.stopped||['checking','downloading','downloaded'].includes(this.state.phase))return this.snapshot();
    this.set({phase:'checking',message:'Checking GitHub Releases…'});
    try{await this.updater.checkForUpdates();}catch{this.fail();}return this.snapshot();
  }
  async download(){
    if(!this.installed||this.stopped||this.state.phase!=='available')return this.snapshot();
    this.set({phase:'downloading',progress:0,message:'Starting download…'});
    try{await this.updater.downloadUpdate();}catch{this.fail();}return this.snapshot();
  }
  install(){if(!this.installed||this.state.phase!=='downloaded'||this.stopped)return false;this.beforeInstall();this.updater.quitAndInstall(false,true);return true;}
  start(){if(!this.installed)return;this.startup=setTimeout(()=>{if(this.preferences.autoCheck)this.check();},15000);this.interval=setInterval(()=>{if(this.preferences.autoCheck)this.check();},4*60*60*1000);this.startup.unref?.();this.interval.unref?.();}
  stop(){this.stopped=true;clearTimeout(this.startup);clearInterval(this.interval);}
}
module.exports={Updates};
