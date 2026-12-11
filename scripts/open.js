import { spawn, execFileSync } from 'node:child_process';
import { access } from 'node:fs/promises';
async function executable(){
  for(const p of [process.env.CHROME_PATH,'/mnt/c/Program Files/Google/Chrome/Application/chrome.exe','/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium']){if(p)try{await access(p);return p;}catch{}}
  throw Error('Chrome not found. Set CHROME_PATH in .env.');
}
const url=`http://127.0.0.1:${Number(process.env.PORT)||4317}`;
try{
  const exe=await executable();let profile;
  if(exe.endsWith('.exe')){const local=execFileSync('powershell.exe',['-NoProfile','-Command','[Environment]::GetFolderPath("LocalApplicationData")'],{encoding:'utf8',timeout:10000}).trim();profile=local+'\\UMIP7\\ControlProfile';}
  else profile=process.cwd()+'/.runtime/control-profile';
  const child=spawn(exe,[`--app=${url}`,`--user-data-dir=${profile}`,'--no-first-run','--no-default-browser-check'],{stdio:'ignore',detached:true});child.on('error',e=>{console.error(e.message);process.exitCode=1;});child.unref();console.log('Opening control window:',url);
}catch(e){console.error('Cannot open app window:',e.message,`\nOpen ${url} manually.`);process.exitCode=1;}
