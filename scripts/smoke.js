import { mkdir, writeFile } from 'node:fs/promises';
import { Browser } from '../src/browser.js';
const browser=new Browser(kind=>console.log('Browser:',kind));
try{
  const signal=AbortSignal.timeout(30000);await browser.connect(signal);
  await browser.execute({action:'move',x:300,y:250},signal);
  const view=await browser.observe(signal);await mkdir('.runtime',{recursive:true});await writeFile('.runtime/bridge-smoke.jpg',Buffer.from(view.image,'base64'));
  console.log(`Bridge passed: ${view.title}, ${view.width}×${view.height}. Screenshot: .runtime/bridge-smoke.jpg`);
}catch(e){console.error('Bridge smoke test failed:',e.message);process.exitCode=1;}finally{await browser.close().catch(()=>{});}
