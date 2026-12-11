import { access, mkdir } from 'node:fs/promises';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { CDP } from './cdp.js';
import { windowsDebugProbe, bridgeFailure } from './bridge-diagnostics.js';
import { allowed, WIDTH, HEIGHT } from './policy.js';
const cursorScript = `(()=>{const add=()=>{if(document.getElementById('__umip7_cursor'))return;const c=document.createElement('div');c.id='__umip7_cursor';c.style.cssText='position:fixed;left:40px;top:40px;width:16px;height:16px;background:#a78bfa;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 2px 12px #7c3aed;z-index:2147483647;pointer-events:none;transition:left .12s,top .12s';document.documentElement.append(c);};if(document.documentElement)add();else document.addEventListener('DOMContentLoaded',add,{once:true});window.open=()=>null;document.addEventListener('click',e=>{const a=e.target.closest?.('a[href]');if(a){a.target='_self';const u=new URL(a.href,location.href);if(u.protocol!=='https:'||!['google.com','www.google.com'].includes(u.hostname)||u.username||u.password||u.port){e.preventDefault();e.stopImmediatePropagation();}}},true);})()`;
export async function executable(){
  for(const p of [process.env.CHROME_PATH,'/mnt/c/Program Files/Google/Chrome/Application/chrome.exe','/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium']) {if(p)try{await access(p);return p;}catch{}}
  throw Error('Chrome not found. Set CHROME_PATH in .env.');
}
export class Browser {
  constructor(onEvent=()=>{}){this.onEvent=onEvent;this.endpoint=process.env.CDP_URL||'http://127.0.0.1:9227';}
  async connect(signal){
    signal?.throwIfAborted();
    const exe=await executable();
    let profile;
    if(exe.endsWith('.exe')){
      const local=execFileSync('powershell.exe',['-NoProfile','-Command','[Environment]::GetFolderPath("LocalApplicationData")'],{encoding:'utf8',timeout:10000}).trim();
      profile=local+'\\UMIP7\\ChromeProfile';
    }else{profile=process.cwd()+'/.runtime/chrome-profile';await mkdir(profile,{recursive:true});}
    // Always create our own browser/profile; never attach to the user's existing tabs.
    const port=new URL(this.endpoint).port||'9227';
    this.process=spawn(exe,[`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'--enable-automation','--no-first-run','--no-default-browser-check','--new-window','about:blank'],{stdio:'ignore'});
    let launchError;this.process.on('error',e=>{launchError=e;});this.process.unref();
    let tabs;
    for(let i=0;i<40;i++){signal?.throwIfAborted();if(launchError)throw Error(`Could not launch the controlled browser (${launchError.code||launchError.message}). Check CHROME_PATH and Windows interop.`);try{const r=await fetch(this.endpoint+'/json/list',{signal:AbortSignal.any([signal||new AbortController().signal,AbortSignal.timeout(1000)])});tabs=await r.json();if(tabs.some(t=>t.type==='page'))break;}catch{}await delay(250,undefined,{signal});}
    if(!tabs?.some(t=>t.type==='page')){const status=exe.endsWith('.exe')?await windowsDebugProbe(Number(port),signal):'unknown';throw Error(bridgeFailure(this.endpoint,status));}
    const versionResponse=await fetch(this.endpoint+'/json/version',{signal});
    const version=await versionResponse.json();const browserSocket=new URL(version.webSocketDebuggerUrl),hostEndpoint=new URL(this.endpoint);browserSocket.hostname=hostEndpoint.hostname;browserSocket.port=hostEndpoint.port;
    const owner=await CDP.connect(browserSocket.href);
    try{const {arguments:args}=await owner.send('Browser.getBrowserCommandLine');if(!args.includes(`--user-data-dir=${profile}`))throw Error('Debug port belongs to another browser profile. Choose an unused port in CDP_URL.');}finally{owner.close();}
    const response=await fetch(this.endpoint+'/json/new?about:blank',{method:'PUT',signal});if(!response.ok)throw Error('Cannot create controlled tab.');const tab=await response.json();this.tabId=tab.id;
    const ws=new URL(tab.webSocketDebuggerUrl),endpoint=new URL(this.endpoint);ws.hostname=endpoint.hostname;ws.port=endpoint.port;
    this.cdp=await CDP.connect(ws.href);const c=this.cdp;
    c.on('disconnected',()=>this.onEvent('disconnected'));
    c.on('Page.frameNavigated',()=>{this.dirty=true;this.loaded=false;});
    c.on('Page.loadEventFired',()=>{this.loaded=true;});
    c.on('Fetch.requestPaused',p=>{const ok=allowed(p.request.url);c.send(ok?'Fetch.continueRequest':'Fetch.failRequest',ok?{requestId:p.requestId}:{requestId:p.requestId,errorReason:'BlockedByClient'}).catch(()=>{});if(!ok)this.onEvent('blocked',p.request.url);});
    c.on('Page.javascriptDialogOpening',()=>{this.onEvent('dialog');c.send('Page.handleJavaScriptDialog',{accept:false}).catch(()=>{});});
    await c.send('Page.enable');await c.send('Runtime.enable');
    await c.send('Emulation.setDeviceMetricsOverride',{width:WIDTH,height:HEIGHT,deviceScaleFactor:1,mobile:false});
    await c.send('Browser.setDownloadBehavior',{behavior:'deny'});
    await c.send('Page.setBypassCSP',{enabled:false});
    await c.send('Fetch.enable',{patterns:[{urlPattern:'*',resourceType:'Document',requestStage:'Request'}]});
    await c.send('Page.addScriptToEvaluateOnNewDocument',{source:cursorScript});await this.eval(cursorScript);
    signal?.throwIfAborted();await c.send('Page.navigate',{url:'https://www.google.com/'});await this.settle(signal);
  }
  async eval(expression){const r=await this.cdp.send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error('Page evaluation failed.');return r.result?.value;}
  async settle(signal,ms=350){
    await delay(ms,undefined,{signal});
    for(let i=0;i<25;i++){signal?.throwIfAborted();try{if(this.loaded||await this.eval('document.readyState')==='complete')break;}catch{}await delay(200,undefined,{signal});}
    signal?.throwIfAborted();
  }
  async observe(signal){
    signal.throwIfAborted();await this.settle(signal,100);
    const meta=await this.eval(`({url:location.href,title:document.title,links:[...document.querySelectorAll('a[href]')].filter(a=>{const r=a.getBoundingClientRect();return r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth}).map(a=>({title:(a.innerText||a.getAttribute('aria-label')||'').slice(0,200),url:a.href})).filter(a=>a.title).slice(0,100)})`);
    if(!allowed(meta.url))throw Error('Controlled page left the allowed domain.');
    const {data}=await this.cdp.send('Page.captureScreenshot',{format:'jpeg',quality:75,captureBeyondViewport:false});this.dirty=false;
    return {...meta,image:data,width:WIDTH,height:HEIGHT};
  }
  async execute(a,signal){
    signal.throwIfAborted();const c=this.cdp;this.loaded=false;
    if(!allowed(await this.eval('location.href')))throw Error('Actions blocked outside Google.');
    if(['move','click'].includes(a.action)){
      await this.eval(`(()=>{const c=document.getElementById('__umip7_cursor');if(c){c.style.left=${JSON.stringify(a.x+'px')};c.style.top=${JSON.stringify(a.y+'px')};}})()`);
      signal.throwIfAborted();await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:a.x,y:a.y});
      if(a.action==='click'){signal.throwIfAborted();try{await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:a.x,y:a.y,button:a.button,clickCount:1});}finally{await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:a.x,y:a.y,button:a.button,clickCount:1});}}
    }else if(a.action==='scroll')await c.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:WIDTH/2,y:HEIGHT/2,deltaX:a.dx,deltaY:a.dy});
    else if(a.action==='type')await c.send('Input.insertText',{text:a.text});
    else if(a.action==='key'){
      const codes={Enter:13,Tab:9,Escape:27,Backspace:8,ArrowDown:40,ArrowUp:38,ArrowLeft:37,ArrowRight:39};
      try{await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:a.key,windowsVirtualKeyCode:codes[a.key],...(a.key==='Enter'?{text:'\r'}:{})});}finally{await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:a.key,windowsVirtualKeyCode:codes[a.key]});}
    }else if(a.action==='navigate')await c.send('Page.navigate',{url:a.url});
    else if(a.action==='wait')await delay(a.ms,undefined,{signal});
    signal.throwIfAborted();if(a.action!=='move'&&a.action!=='wait')await this.settle(signal);
  }
  async close(){if(this.cdp){await this.cdp.send('Page.stopLoading').catch(()=>{});await this.cdp.send('Target.closeTarget',{targetId:this.tabId}).catch(()=>{});this.cdp.close();this.cdp=null;}}
}
