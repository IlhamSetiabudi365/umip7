import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run=promisify(execFile);
export async function windowsDebugProbe(port,signal){
  if(!Number.isInteger(Number(port))||Number(port)<1||Number(port)>65535)throw Error('Invalid debug port.');
  const command=`try { $v=Invoke-RestMethod -Uri 'http://127.0.0.1:${Number(port)}/json/version' -TimeoutSec 2; if ($v.webSocketDebuggerUrl) { Write-Output 'UMIP7_CDP_READY' } else { Write-Output 'UMIP7_CDP_INVALID' } } catch { Write-Output 'UMIP7_CDP_UNREACHABLE' }`;
  try{const {stdout}=await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',command],{timeout:5000,signal,windowsHide:true});return stdout.includes('UMIP7_CDP_READY')?'reachable':'unreachable';}
  catch{signal?.throwIfAborted();return 'unknown';}
}
export function bridgeFailure(endpoint,windowsStatus){
  if(windowsStatus==='reachable')return `Chrome debugging works on Windows, but WSL cannot reach ${endpoint}. Check WSL mirrored networking or a local Windows-to-WSL bridge; changing the API key will not fix this.`;
  if(windowsStatus==='unreachable')return 'Chrome debugging is not listening on Windows. Close only the dedicated UMIP7 browser window, then retry. Run npm run doctor to check the debug endpoint.';
  return `Cannot reach Chrome debugging at ${endpoint}; Windows-side status could not be checked. Run npm run doctor from your normal WSL terminal. Check Chrome startup and WSL networking.`;
}
