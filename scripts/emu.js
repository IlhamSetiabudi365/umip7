// Starts the Android emulator (Windows SDK from WSL, or Linux SDK) and waits until it has booted.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AdbDevice } from '../src/device-adb.js';
const avd=process.env.AVD_NAME||'Medium_Phone_API_37.0';
function emulatorPath(){
  if(process.env.EMULATOR_PATH)return process.env.EMULATOR_PATH;
  if(process.platform==='win32'&&process.env.LOCALAPPDATA){const p=join(process.env.LOCALAPPDATA,'Android','Sdk','emulator','emulator.exe');if(existsSync(p))return p;}
  try{for(const u of readdirSync('/mnt/c/Users')){const p=`/mnt/c/Users/${u}/AppData/Local/Android/Sdk/emulator/emulator.exe`;if(existsSync(p))return p;}}catch{}
  return 'emulator';
}
const device=new AdbDevice();
const running=async()=>{try{return (await device.run(['devices'])).split('\n').some(l=>/^emulator-\d+\s+device/.test(l.trim()));}catch{return false;}};
if(await running())console.log('An emulator is already running.');
else{const child=spawn(emulatorPath(),['-avd',avd,'-no-snapshot-save'],{stdio:'ignore',detached:true});child.on('error',e=>{console.error('Cannot start emulator:',e.message);process.exit(1);});child.unref();console.log(`Starting ${avd}…`);}
try{await device.run(['wait-for-device'],{timeout:180000});const t=Date.now();while(Date.now()-t<240000){if((await device.shell('getprop sys.boot_completed').catch(()=>'')).trim()==='1'){console.log('Emulator booted.');process.exit(0);}await new Promise(r=>setTimeout(r,2000));}console.error('Emulator did not finish booting in time.');process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=1;}
