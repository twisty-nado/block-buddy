const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddy',{
  checkUpdates:()=>ipcRenderer.invoke('check-updates'),downloadUpdate:()=>ipcRenderer.invoke('download-update'),installUpdate:()=>ipcRenderer.invoke('install-update'),updatePreferences:autoCheck=>ipcRenderer.invoke('update-preferences',autoCheck),openProjectLink:name=>ipcRenderer.invoke('open-project-link',name),onUpdates:fn=>ipcRenderer.on('updates',(_e,value)=>fn(value)),
  selectBuddy:id=>ipcRenderer.invoke('select-buddy',id),addBuddy:()=>ipcRenderer.invoke('add-buddy'),removeBuddy:()=>ipcRenderer.invoke('remove-buddy'),
  onLighting:fn=>ipcRenderer.on('lighting',(_e,value)=>fn(value)),
  avatarResource:input=>ipcRenderer.invoke('avatar-resource',input),
  signIn:()=>ipcRenderer.invoke('sign-in'),signOut:()=>ipcRenderer.invoke('sign-out'),reloadAvatar:()=>ipcRenderer.invoke('reload-avatar'),
  onAuth:fn=>ipcRenderer.on('auth',(_e,auth)=>fn(auth)),
  getState:()=>ipcRenderer.invoke('get-state'), update:patch=>ipcRenderer.invoke('update',patch),
  loadProfile:input=>ipcRenderer.invoke('profile',input), loadSnapshot:key=>ipcRenderer.invoke('snapshot',key),
  importModel:()=>ipcRenderer.invoke('import-model'), showSettings:()=>ipcRenderer.invoke('settings'), quit:()=>ipcRenderer.invoke('quit'),
  hit:value=>ipcRenderer.send('hit',!!value), drag:(active,cancel=false,point)=>ipcRenderer.send('drag',{active:!!active,cancel:!!cancel,point}),dragMove:point=>ipcRenderer.send('drag-move',point),frame:()=>ipcRenderer.send('motion-frame'),menu:()=>ipcRenderer.send('pet-menu'),
  report:message=>ipcRenderer.send('renderer-status',message),
  onState:fn=>ipcRenderer.on('state',(_e,state)=>fn(state)),
  onMotion:fn=>ipcRenderer.on('motion',(_e,state)=>fn(state)),
  onStatus:fn=>ipcRenderer.on('status',(_e,status)=>fn(status))
});
