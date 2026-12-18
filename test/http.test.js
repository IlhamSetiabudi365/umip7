import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHandler } from '../src/http.js';
const port=4317;
async function request(path,{method='GET',body,headers={},raw,voice}={}){
 const agent={state:{status:'greeting',ready:false},busy:false,async prepare(task){this.task=task;},stop(){this.stopped=true;}};
 const handler=createHandler({agent,clients:new Set(),token:'test-token',port,...(voice?{voice}:{})});
 const req=Readable.from(raw?[raw]:body?[JSON.stringify(body)]:[]);Object.assign(req,{url:path,method,headers:{host:'127.0.0.1:4317',...headers}});
 const response={status:200,headers:{},setHeader(k,v){this.headers[k]=v;},writeHead(s,h={}){this.status=s;Object.assign(this.headers,h);},end(v){this.body=v;}};
 await handler(req,response);return {...response,agent};
}
test('serves local interface and model setup state',async()=>{const page=await request('/');assert.equal(page.status,200);assert.match(page.body.toString(),/Phone agent/);const status=await request('/api/state');assert.equal(JSON.parse(status.body).ready,false);assert.equal(JSON.parse(status.body).token,'test-token');});
test('rejects DNS rebinding hosts and cross-origin mutations',async()=>{assert.equal((await request('/api/state',{headers:{host:'evil.example'}})).status,403);assert.equal((await request('/api/stop',{method:'POST',headers:{origin:'https://evil.example','x-umip7-token':'test-token'}})).status,403);assert.equal((await request('/api/stop',{method:'POST',headers:{origin:'http://127.0.0.1:4317'}})).status,403);});
test('valid task preparation and authenticated stop reach orchestrator',async()=>{const headers={origin:'http://127.0.0.1:4317','x-umip7-token':'test-token'};const r=await request('/api/prepare',{method:'POST',body:{task:'Find rainbows'},headers});assert.equal(r.status,200);assert.equal(r.agent.task,'Find rainbows');const stop=await request('/api/stop',{method:'POST',headers});assert.equal(stop.agent.stopped,true);});
test('rejects empty tasks and oversized request bodies',async()=>{const headers={origin:'http://127.0.0.1:4317','x-umip7-token':'test-token'};for(const task of ['', 'x'.repeat(17000)]){const r=await request('/api/prepare',{method:'POST',body:{task},headers});assert.equal(r.status,400);}});

test('voice endpoint needs the token, limits size and returns text without starting a task',async()=>{
 const headers={origin:'http://127.0.0.1:4317','x-umip7-token':'test-token'};let heard;const voice={ready:()=>true,transcribe:async(audio,language)=>{heard={size:audio.length,language};return 'Set an alarm for 8 AM';}};
 const ok=await request('/api/transcribe?language=ms',{method:'POST',raw:Buffer.alloc(100),headers,voice});assert.equal(JSON.parse(ok.body).text,'Set an alarm for 8 AM');assert.deepEqual(heard,{size:100,language:'ms'});assert.equal(ok.agent.task,undefined);
 assert.equal((await request('/api/transcribe',{method:'POST',raw:Buffer.alloc(100),headers:{origin:'http://127.0.0.1:4317'},voice})).status,403);
 assert.equal((await request('/api/transcribe',{method:'POST',raw:Buffer.alloc(3*1024*1024),headers,voice})).status,400);
});
