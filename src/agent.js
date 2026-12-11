import { EventEmitter } from 'node:events';
import { mkdirSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Browser } from './browser.js';
import { Model } from './model.js';
import { validate } from './policy.js';
export class Agent extends EventEmitter {
  constructor({model=new Model(),browserFactory=cb=>new Browser(cb),logDir='.runtime/sessions',maxSteps=Number(process.env.MAX_STEPS)||25,timeout=Number(process.env.TASK_TIMEOUT_MS)||180000}={}){
    super();Object.assign(this,{model,browserFactory,logDir,maxSteps,timeout});this.state={status:'greeting',task:'',plan:'',logs:[],report:null,question:null,screenshot:null,step:0,ready:model.ready()};mkdirSync(logDir,{recursive:true});
    this.model.on?.('routing',event=>{if(this.session&&this.busy)this.log(event.description,event.kind==='retry'?'retry':'done',{routing:event});});
  }
  publish(){this.emit('state',this.state);}
  log(description,status='done',extra={}){
    const entry={time:new Date().toISOString(),step:this.state.step,description,status,...extra};
    appendFileSync(`${this.logDir}/${this.session}.jsonl`,JSON.stringify(entry)+'\n',{mode:0o600});
    this.state.logs.push(entry);this.publish();return entry;
  }
  set(status,extra={}){Object.assign(this.state,{status},extra);this.publish();}
  async prepare(task){
    if(this.busy)throw Error('A task is already active.');if(typeof task!=='string'||!task.trim()||task.length>4000)throw Error('Enter a task of 1–4000 characters.');
    this.stopReason=null;this.busy=true;this.session=randomUUID();this.controller=new AbortController();
    this.state={...this.state,task:task.trim(),plan:'',logs:[],report:null,question:null,screenshot:null,step:0};this.set('interpreting');
    try{const plan=await this.model.interpret(this.state.task,this.controller.signal);this.controller.signal.throwIfAborted();this.set('awaiting_confirmation',{plan});this.log('Task interpreted. Waiting for confirmation.');}
    catch(e){this.fail(e);this.busy=false;this.publish();}
  }
  cancel(){if(this.state.status!=='awaiting_confirmation')throw Error('No confirmation pending.');this.busy=false;this.set('greeting');this.log('Task cancelled.');}
  stop(reason='Stopped by user.'){
    if(!this.busy||['finished','error','stopped'].includes(this.state.status))return;this.stopReason=reason;this.controller?.abort(Error(reason));this.replyReject?.(Error(reason));this.replyResolve=null;this.replyReject=null;
    if(this.state.status==='awaiting_confirmation'){this.busy=false;this.set('stopped',{question:null});this.log(reason,'stopped');}
  }
  answer(text){if(this.state.status!=='waiting_user'||!this.replyResolve)throw Error('No question pending.');if(typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Enter a short reply.');this.replyResolve(text.trim());this.replyResolve=null;this.replyReject=null;}
  fail(e){this.set(this.controller.signal.aborted?'stopped':'error',{question:null});this.log(this.controller.signal.aborted?(this.stopReason||'Task timed out.'):e.message,this.state.status);}
  async run(){
    if(this.state.status!=='awaiting_confirmation')throw Error('Confirm a prepared task first.');
    this.stopReason=null;const timer=setTimeout(()=>this.stop('Task timeout reached.'),this.timeout);const signal=this.controller.signal;
    this.set('running');let browser;
    try{
      browser=this.browserFactory((kind,value)=>{if(kind==='disconnected')this.stop('Browser disconnected.');else if(kind==='blocked')this.log('Blocked navigation outside Google.','blocked',{url:value});else if(kind==='dialog')this.log('Dismissed unexpected page dialog.','blocked');});this.browser=browser;
      this.log('Connecting to the dedicated browser.','pending');await browser.connect(signal);signal.throwIfAborted();
      let observation=await browser.observe(signal);this.state.screenshot=observation.image;this.publish();let history=[],seen=new Set(observation.links.map(l=>l.url));
      for(let step=1;step<=this.maxSteps;step++){
        signal.throwIfAborted();this.state.step=step;this.set('running',{phase:'thinking'});
        let action;
        for(let attempt=0;attempt<2;attempt++)try{action=validate(await this.model.next(this.state.task,observation,history,signal,attempt?'Previous output was invalid. Return one valid action with only its required fields.':''));break;}catch(e){signal.throwIfAborted();if(attempt||!(/invalid|Invalid|Unknown|Coordinates|Unsupported|Wait|Only|requires/.test(e.message)))throw e;this.log('Invalid model action; requesting one correction.','retry');}
        signal.throwIfAborted();this.log(action.description,'pending',{action:action.action});
        if(action.action==='done'){
          if(action.sources.some(s=>!seen.has(s.url)))throw Error('Report cited a link that was not observed.');
          this.set('finished',{phase:null,report:{summary:action.summary,sources:action.sources,basis:'Based on visible Google search results; linked pages were not opened.'}});this.log('Findings report ready.','done',{report:this.state.report});return;
        }
        if(action.action==='ask_user'){
          const reply=new Promise((resolve,reject)=>{this.replyResolve=resolve;this.replyReject=reject;});
          this.set('waiting_user',{question:action.question,phase:null});const text=await reply;signal.throwIfAborted();history.push({action,reply:text});this.log('User replied.');this.set('running',{question:null});
        }else{this.set('running',{phase:'acting'});await browser.execute(action,signal);history.push(action);this.log(action.description,'done',{action:action.action});}
        signal.throwIfAborted();if(action.action!=='move'||browser.dirty){observation=await browser.observe(signal);for(const l of observation.links)seen.add(l.url);this.state.screenshot=observation.image;this.publish();}
      }
      throw Error(`Step limit reached (${this.maxSteps}).`);
    }catch(e){this.fail(e);}
    finally{clearTimeout(timer);this.replyReject=null;this.replyResolve=null;await browser?.close().catch(()=>{});this.browser=null;this.busy=false;this.publish();}
  }
}
