// Connects to the phone, takes one observation, and saves the screenshot and element list. No model call, no taps.
import { mkdir, writeFile } from 'node:fs/promises';
import { AdbDevice } from '../src/device-adb.js';
const device=new AdbDevice();
try{
  const signal=AbortSignal.timeout(60000);await device.connect(signal);const view=await device.observe(signal);
  await mkdir('.runtime',{recursive:true});await writeFile('.runtime/phone-smoke.png',Buffer.from(view.image,'base64'));
  console.log(`Phone OK: ${device.serial}, ${view.width}×${view.height}, app ${view.app||'unknown'}, ${view.elements.length} elements.`);
  for(const e of view.elements.slice(0,25))console.log(`  [${e.id}] ${e.type} "${e.label}" @${e.x},${e.y}${e.clickable?' clickable':''}${e.editable?' editable':''}${e.scrollable?' scrollable':''}`);
  console.log('Screenshot: .runtime/phone-smoke.png');
}catch(e){console.error('Phone smoke test failed:',e.message);process.exitCode=1;}finally{await device.close().catch(()=>{});}
