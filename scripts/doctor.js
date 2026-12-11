import { AdbDevice } from '../src/device-adb.js';
import { modelConfig } from '../src/model-config.js';
console.log('Node:',process.version);
const config=modelConfig();console.log('Provider:',config.provider);console.log('Endpoint:',config.base);console.log('Model:',config.name||'not configured');console.log('API key:',config.key?'configured':config.provider==='local'?'not required unless your local server enables authentication':'missing');
const device=new AdbDevice();console.log('adb:',device.adb);
try{console.log((await device.run(['version'])).split('\n')[0]);}catch(e){console.log('adb error:',e.message);process.exitCode=1;}
try{const list=(await device.run(['devices'])).split('\n').slice(1).filter(l=>l.trim());console.log('Devices:',list.length?list.join('; '):'none (start the emulator with npm run emu)');}catch{}
