import { readFile } from 'node:fs/promises';
export function createHandler({agent,clients,token,port}){
const files={'/':['index.html','text/html'],'/app.js':['app.js','text/javascript'],'/style.css':['style.css','text/css']};
return async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const origin=`http://${req.headers.host}`;
  if(![`127.0.0.1:${port}`,`localhost:${port}`].includes(req.headers.host)){res.writeHead(403);return res.end('Invalid host');}
  const path=new URL(req.url,origin).pathname;
  try{
    if(req.method==='GET'&&files[path]){const [file,type]=files[path];res.setHeader('Content-Type',type+'; charset=utf-8');return res.end(await readFile(new URL('../public/'+file,import.meta.url)));}
    if(req.method==='GET'&&path==='/api/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({...agent.state,busy:agent.busy,token}));}
    if(req.method==='GET'&&path==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});clients.add(res);res.write(`data: ${JSON.stringify({...agent.state,busy:agent.busy})}\n\n`);req.on('close',()=>clients.delete(res));return;}
    if(req.method==='POST'&&path.startsWith('/api/')){
      if(req.headers.origin!==origin||req.headers['x-umip7-token']!==token) {res.writeHead(403);return res.end('Invalid request origin or token.');}
      let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>16384)throw Error('Request too large.');}const data=JSON.parse(body||'{}');
      if(path==='/api/prepare'){if(agent.busy)throw Error('A task is already active.');if(typeof data.task!=='string'||!data.task.trim()||data.task.length>4000)throw Error('Enter a task of 1–4000 characters.');void agent.prepare(data.task).catch(()=>{});}
      else if(path==='/api/confirm'){if(agent.state.status!=='awaiting_confirmation')throw Error('No task awaiting confirmation.');void agent.run().catch(()=>{});}
      else if(path==='/api/cancel')agent.cancel();
      else if(path==='/api/stop')agent.stop();
      else if(path==='/api/reply')agent.answer(data.text);
      else {res.writeHead(404);return res.end();}
      res.setHeader('Content-Type','application/json');return res.end('{"ok":true}');
    }
    res.writeHead(404);res.end('Not found');
  }catch(e){res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}));}
};
}
