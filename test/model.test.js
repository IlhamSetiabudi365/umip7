import test from 'node:test';
import assert from 'node:assert/strict';
import { modelConfig } from '../src/model-config.js';
import { Model } from '../src/model.js';
test('local model configuration does not require a key; OpenRouter requires its own',()=>{
 const local=modelConfig({LLM_PROVIDER:'local',LLM_MODEL:'local-vision'});assert.equal(local.ready,true);assert.equal(local.base,'http://127.0.0.1:1234/v1');assert.equal(local.key,'');
 assert.equal(modelConfig({LLM_PROVIDER:'openrouter',LLM_MODEL:'vision'}).ready,false);
 const router=modelConfig({LLM_PROVIDER:'openrouter',LLM_MODEL:'vision',OPENROUTER_API_KEY:'router-key'});assert.equal(router.ready,true);assert.equal(router.base,'https://openrouter.ai/api/v1');assert.equal(router.key,'router-key');
 const legacy=modelConfig({LLM_PROVIDER:'local',OPENAI_MODEL:'legacy',OPENAI_BASE_URL:'http://localhost:11434/v1'});assert.equal(legacy.ready,true);assert.equal(legacy.base,'http://localhost:11434/v1');
});
test('keyless local request omits Authorization and optional JSON-format parameter',async t=>{
 let captured;t.mock.method(globalThis,'fetch',async(url,options)=>{captured={url,...options};return {ok:true,json:async()=>({choices:[{message:{content:'{"plan":"Search Google."}'}}]})};});
 const model=new Model(modelConfig({LLM_PROVIDER:'local',LLM_MODEL:'local-vision',LLM_JSON_MODE:'false'}));assert.equal(await model.interpret('Search',new AbortController().signal),'Search Google.');assert.equal(captured.headers.Authorization,undefined);assert.equal(captured.url,'http://127.0.0.1:1234/v1/chat/completions');assert.equal(JSON.parse(captured.body).response_format,undefined);
});
test('OpenRouter uses its endpoint and Bearer key, preserving image input',async t=>{
 let captured;t.mock.method(globalThis,'fetch',async(url,options)=>{captured={url,...options};return {ok:true,json:async()=>({choices:[{message:{content:'{"action":"wait","description":"Observe again","ms":100}'}}]})};});
 const model=new Model(modelConfig({LLM_PROVIDER:'openrouter',LLM_MODEL:'vision',LLM_API_KEY:'router-key'}));await model.next('Open settings',{image:'test',mime:'image/png',width:1080,height:2400,app:'com.google.android.apps.nexuslauncher',elements:[{id:1,label:'Settings',x:5,y:5,bounds:[0,0,10,10]}]},[],new AbortController().signal);assert.equal(captured.url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(captured.headers.Authorization,'Bearer router-key');const sent=JSON.parse(captured.body).messages[1].content;assert.match(sent[1].image_url.url,/^data:image\/png;base64,/);const ctx=JSON.parse(sent[0].text);assert.equal(ctx.screen.elements[0].label,'Settings');assert.equal(ctx.screen.elements[0].bounds,undefined);
});

test('OpenRouter is the default provider',()=>{const c=modelConfig({LLM_MODEL:'vision',OPENROUTER_API_KEY:'key'});assert.equal(c.provider,'openrouter');assert.equal(c.base,'https://openrouter.ai/api/v1');assert.equal(c.ready,true);});

function freeModel(sleep=async()=>{}){return new Model(modelConfig({LLM_PROVIDER:'openrouter',LLM_MODEL:'paid/model',LLM_API_KEY:'test-key',LLM_JSON_MODE:'false'}),{sleep});}
function response(status,data,after=null){return {ok:status>=200&&status<300,status,headers:{get:name=>name==='Retry-After'?after:null},json:async()=>data};}
const success=()=>response(200,{model:'example/vision:free',choices:[{message:{content:'{"plan":"Search Google."}'}}]});
test('free routing cannot be changed to paid by old settings and requires JSON-capable zero-price providers',async t=>{
 let body;t.mock.method(globalThis,'fetch',async(url,options)=>{body=JSON.parse(options.body);return success();});
 const model=freeModel();assert.equal(model.name,'openrouter/free');await model.interpret('Search',new AbortController().signal);
 assert.equal(body.model,'openrouter/free');assert.equal(body.models,undefined);assert.equal(body.tools,undefined);assert.equal(body.provider.allow_fallbacks,true);assert.equal(body.provider.require_parameters,true);assert.deepEqual(body.provider.max_price,{prompt:0,completion:0,request:0,image:0});assert.equal(body.response_format.type,'json_object');
});
test('busy free provider is retried via router, respecting Retry-After and logging selection',async t=>{
 let calls=0;const waits=[],events=[];t.mock.method(globalThis,'fetch',async()=>++calls===1?response(429,{error:{code:429}},'2'):success());
 const model=freeModel(async ms=>{waits.push(ms);});model.on('routing',e=>events.push(e));assert.equal(await model.interpret('Search',new AbortController().signal),'Search Google.');assert.equal(calls,2);assert.deepEqual(waits,[2000]);assert.equal(events[0].kind,'retry');assert.equal(events[1].model,'example/vision:free');
});
test('retry exhaustion stops after three free requests',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(503,{error:{code:503}});});await assert.rejects(freeModel().interpret('Search',new AbortController().signal),/No free provider/);assert.equal(calls,3);
});
test('authentication and account errors do not retry',async t=>{
 for(const code of [401,402,403,404]){let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(code,{error:{code}});});await assert.rejects(freeModel().interpret('Search',new AbortController().signal));assert.equal(calls,1);t.mock.restoreAll();}
});
test('embedded upstream errors and non-JSON HTTP failures still route through bounded retries',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;if(calls===1)return response(200,{error:{code:502}});if(calls===2)return {...response(503,{}),json:async()=>{throw Error('HTML response');}};return success();});assert.equal(await freeModel().interpret('Search',new AbortController().signal),'Search Google.');assert.equal(calls,3);
});
test('network errors can retry without changing the free router',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{if(++calls===1)throw new TypeError('fetch failed');return success();});await freeModel().interpret('Search',new AbortController().signal);assert.equal(calls,2);
});
test('Stop during backoff prevents another provider request',async t=>{
 const controller=new AbortController();let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(429,{error:{code:429}});});const model=freeModel(async(ms,unused,{signal})=>{controller.abort(Error('Stopped by user.'));signal.throwIfAborted();});await assert.rejects(model.interpret('Search',controller.signal),/Stopped by user/);assert.equal(calls,1);
});
test('long Retry-After is not shortened to retry too early',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return response(429,{error:{code:429}},'60');});await assert.rejects(freeModel().interpret('Search',new AbortController().signal),/60 seconds/);assert.equal(calls,1);
});
test('small profile: the confirmed plan is the action that runs, and the next part starts from Home',async t=>{
 const bodies=[];t.mock.method(globalThis,'fetch',async(url,options)=>{bodies.push(JSON.parse(options.body));return response(200,{choices:[{message:{content:'{"action":"set_alarm","time":"7:00 AM"}'}}]});});
 const model=new Model(modelConfig({LLM_PROVIDER:'local',LLM_MODEL:'m',LLM_PROFILE:'small'})),signal=new AbortController().signal,task='Set an alarm for 7 AM and turn on dark mode';
 const screen={image:'secret-pixels',app:'com.google.android.deskclock',elements:[]};
 assert.equal(await model.interpret(task,signal),'Set an alarm for 7:00 AM.');const first=await model.next(task,screen,[],signal);assert.equal(first.time,'7:00 AM');assert.equal(bodies.length,1);
 assert.equal(bodies[0].response_format.type,'json_schema');assert.ok(!JSON.stringify(bodies).includes('secret-pixels'));
 const second=await model.next(task,screen,[{action:first,result:'executed'}],signal);assert.equal(second.key,'Home');
 const alone=await model.next('Set an alarm for 7 AM',screen,[{action:first,result:'executed'}],signal);assert.equal(alone.action,'done');assert.equal(bodies.length,1);
});
test('model JSON is accepted bare, fenced, or wrapped in prose',async()=>{
 const {parseJson}=await import('../src/model.js');
 for(const t of ['{"a":1}','```json\n{"a":1}\n```','Here you go: {"a":1} done.'])assert.deepEqual(parseJson(t),{a:1});
 for(const t of ['no json','[1,2]','{"a":'])assert.throws(()=>parseJson(t),/invalid JSON/);
});
