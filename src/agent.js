import { EventEmitter } from 'node:events';
import { mkdirSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { AdbDevice } from './device-adb.js';
import { Model } from './model.js';
import { validate, allowedApps, PolicyBlock } from './policy.js';
const CORRECTABLE=/Action|action|Unknown|Unexpected|element|Element|Coordinates|coordinates|Invalid|invalid|requires|must|Unsupported|Wait|Text|JSON/;
export class Agent extends EventEmitter {
  constructor({model=new Model(),deviceFactory=cb=>new AdbDevice(cb,{allowedApps:allowedApps()}),logDir='.runtime/sessions',maxSteps=Number(process.env.MAX_STEPS)||25,timeout=Number(process.env.TASK_TIMEOUT_MS)||300000}={}){
    super();Object.assign(this,{model,deviceFactory,logDir,maxSteps,timeout});this.state={status:'greeting',task:'',plan:'',logs:[],report:null,question:null,approval:false,screenshot:null,screenshotType:null,screen:null,pointer:null,step:0,ready:model.ready()};mkdirSync(logDir,{recursive:true});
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
    this.state={...this.state,task:task.trim(),plan:'',logs:[],report:null,question:null,approval:false,pointer:null,step:0};this.set('interpreting');
    try{const plan=await this.model.interpret(this.state.task,this.controller.signal);this.controller.signal.throwIfAborted();this.set('awaiting_confirmation',{plan});this.log('Plan ready. Waiting for your confirmation.');}
    catch(e){this.fail(e);this.busy=false;this.publish();}
  }
  cancel(){if(this.state.status!=='awaiting_confirmation')throw Error('No confirmation pending.');this.busy=false;this.set('greeting');this.log('Task cancelled.');}
  stop(reason='Stopped by user.'){
    if(!this.busy||['finished','error','stopped'].includes(this.state.status))return;this.stopReason=reason;this.controller?.abort(Error(reason));this.replyReject?.(Error(reason));this.replyResolve=null;this.replyReject=null;
    if(this.state.status==='awaiting_confirmation'){this.busy=false;this.set('stopped',{question:null,approval:false});this.log(reason,'stopped');}
  }
  answer(text){if(this.state.status!=='waiting_user'||!this.replyResolve)throw Error('No question pending.');if(typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Enter a short reply.');this.replyResolve(text.trim());this.replyResolve=null;this.replyReject=null;}
  fail(e){this.set(this.controller.signal.aborted?'stopped':'error',{question:null,approval:false,phase:null});this.log(this.controller.signal.aborted?(this.stopReason||'Task timed out.'):e.message,this.state.status);}
  async ask(question,approval=false){
    const reply=new Promise((resolve,reject)=>{this.replyResolve=resolve;this.replyReject=reject;});
    this.set('waiting_user',{question,approval,phase:null});const text=await reply;this.controller.signal.throwIfAborted();this.set('running',{question:null,approval:false});return text;
  }
  show(observation){Object.assign(this.state,{screenshot:observation.image,screenshotType:observation.mime,screen:{width:observation.width,height:observation.height,app:observation.app}});this.publish();}
  async run(){
    if(this.state.status!=='awaiting_confirmation')throw Error('Confirm a prepared task first.');
    this.stopReason=null;const timer=setTimeout(()=>this.stop('Task timeout reached.'),this.timeout);const signal=this.controller.signal;
    this.set('running');let device;
    try{
      device=this.deviceFactory(()=>{});this.device=device;
      this.log('Connecting to the phone.','pending');await device.connect(signal);signal.throwIfAborted();this.log(`Connected to ${device.serial||'the phone'}.`);
      let observation=await device.observe(signal);this.show(observation);const history=[];
      for(let step=1;step<=this.maxSteps;step++){
        signal.throwIfAborted();this.state.step=step;this.set('running',{phase:'thinking'});
        const ctx={width:observation.width,height:observation.height,elementIds:new Set(observation.elements.map(e=>e.id))};
        let action,correction='';
        for(let attempt=0;attempt<2;attempt++)try{action=validate(await this.model.next(this.state.task,observation,history,signal,correction),ctx);break;}catch(e){signal.throwIfAborted();if(attempt||!CORRECTABLE.test(e.message))throw e;correction=`Your previous output was rejected: ${e.message} Return one valid action.`;this.log(`Model action rejected (${e.message}); asking for a correction.`,'retry');}
        signal.throwIfAborted();
        if(action.action==='done'){this.set('finished',{phase:null,report:{summary:action.summary,basis:'Based on what the agent saw on the phone screen.'}});this.log('Task finished.','done',{report:this.state.report});return;}
        if(action.action==='ask_user'){this.log(action.description,'pending',{action:action.action});const text=await this.ask(action.question);history.push({action,reply:text});this.log('You replied.');}
        else{
          const reason=action.sensitive?'the agent marked it as sensitive':(device.sensitiveReason?.(action)&&`it touches "${device.sensitiveReason(action)}"`);
          let approved=true;
          if(reason){this.log(`Approval needed: ${action.description}`,'pending',{action:action.action});approved=(await this.ask(`Allow this step? ${action.description} (${reason})`,true))==='Allow';}
          if(!approved){history.push({action,result:'The user denied this action. Do not retry it; find another way or finish with done.'});this.log('You denied this step.','blocked');}
          else{
            this.set('running',{phase:'acting'});this.log(action.description,'pending',{action:action.action});
            try{const point=await device.execute(action,signal);this.state.pointer=point?{x:point.x,y:point.y}:null;history.push({action,result:'executed'});const hit=point?.element?` → [${point.element.id}] "${point.element.label.slice(0,60)}"`:point?` → at ${point.x},${point.y}`:'';this.log(action.description+hit,'done',{action:action.action,...(point?{point:{x:point.x,y:point.y,element:point.element?.id??null}}:{})});}
            catch(e){if(!(e instanceof PolicyBlock))throw e;signal.throwIfAborted();history.push({action,result:`blocked: ${e.message}`});this.log(`Blocked: ${e.message}`,'blocked');}
          }
        }
        signal.throwIfAborted();observation=await device.observe(signal);this.show(observation);
      }
      throw Error(`Step limit reached (${this.maxSteps}).`);
    }catch(e){this.fail(e);}
    finally{clearTimeout(timer);this.replyReject=null;this.replyResolve=null;await device?.close().catch(()=>{});this.device=null;this.busy=false;this.publish();}
  }
}
