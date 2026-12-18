import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export function startHotkey(onStop,onStatus){
  let child;
  try{
    const script=fileURLToPath(new URL('../scripts/hotkey.ps1',import.meta.url));
    const path=process.platform==='win32'?script:execFileSync('wslpath',['-w',script],{encoding:'utf8',timeout:2000}).trim();
    child=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path],{stdio:['ignore','pipe','pipe']});
    let buffer='';child.stdout.on('data',chunk=>{buffer+=chunk;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);if(line==='READY')onStatus(true);if(line==='STOP')onStop();if(line==='UNAVAILABLE')onStatus(false);}});
    child.stderr.resume();child.on('error',()=>onStatus(false));child.on('exit',()=>onStatus(false));return ()=>child.kill();
  }catch{onStatus(false);return ()=>{};}
}
