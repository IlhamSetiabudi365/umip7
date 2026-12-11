import { executable } from '../src/browser.js';
import { modelConfig } from '../src/model-config.js';
import { windowsDebugProbe, bridgeFailure } from '../src/bridge-diagnostics.js';
console.log('Node:',process.version);
try{console.log('Browser:',await executable());}catch(e){console.log('Browser:',e.message);process.exitCode=1;}
const config=modelConfig();console.log('Provider:',config.provider);console.log('Endpoint:',config.base);console.log('Model:',config.name||'not configured');console.log('API key:',config.key?'configured':config.provider==='local'?'not required unless your local server enables authentication':'missing');
const url=process.env.CDP_URL||'http://127.0.0.1:9227';
try{const r=await fetch(url+'/json/version',{signal:AbortSignal.timeout(2000)});const v=await r.json();console.log('Browser bridge:',v.Browser);}catch{const status=await windowsDebugProbe(Number(new URL(url).port)||9227);console.log('WSL debug connection: unreachable');console.log('Windows debug connection:',status);console.log(bridgeFailure(url,status));console.log('Before the first confirmed task, the debug endpoint may simply not be running yet.');}
