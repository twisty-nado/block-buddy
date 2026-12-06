const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Updates}=require('../lib/updates.cjs');
function fixture(t,installed=true){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'buddy-updates-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const updater=new EventEmitter();const calls=[];updater.checkForUpdates=async()=>calls.push('check');updater.downloadUpdate=async()=>calls.push('download');updater.quitAndInstall=(silent,restart)=>calls.push(['install',silent,restart]);const options={updater,installed,version:'0.7.0',preferencesPath:path.join(dir,'preferences.json'),beforeInstall:()=>calls.push('save')};const manager=new Updates(options);t.after(()=>manager.stop());return {manager,updater,calls,options};}
test('update checks, downloads and restart require the correct states and explicit actions',async t=>{
  const {manager,updater,calls}=fixture(t);assert.equal(updater.autoDownload,false);assert.equal(updater.autoInstallOnAppQuit,false);assert.equal(manager.install(),false);await manager.download();assert.deepEqual(calls,[]);
  await manager.check();assert.deepEqual(calls,['check']);updater.emit('update-available',{version:'0.8.0'});await manager.download();assert.equal(calls[1],'download');updater.emit('download-progress',{percent:54});assert.equal(manager.snapshot().progress,54);updater.emit('update-downloaded',{version:'0.8.0'});assert.equal(manager.install(),true);assert.deepEqual(calls.slice(-2),['save',['install',false,true]]);
});
test('unpacked builds do not check, download or install',async t=>{const {manager,calls}=fixture(t,false);await manager.check();await manager.download();assert.equal(manager.install(),false);assert.deepEqual(calls,[]);assert.equal(manager.snapshot().phase,'unavailable');});
test('network errors are recoverable and automatic-check preferences persist',async t=>{
  const {manager,updater,options}=fixture(t);updater.checkForUpdates=async()=>{throw new Error('network unavailable');};await manager.check();assert.equal(manager.snapshot().phase,'error');manager.setAutoCheck(false);const restored=new Updates(options);t.after(()=>restored.stop());assert.equal(restored.snapshot().autoCheck,false);updater.emit('update-not-available');assert.equal(manager.snapshot().phase,'current');
});
