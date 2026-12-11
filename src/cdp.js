import { EventEmitter } from 'node:events';
export class CDP extends EventEmitter {
  pending = new Map(); seq = 0;
  static async connect(url) {
    const c = new CDP(); c.ws = new WebSocket(url);
    await new Promise((resolve,reject)=>{const t=setTimeout(()=>{c.ws.close();reject(Error('CDP connection timed out.'));},8000); c.ws.addEventListener('open',()=>{clearTimeout(t);resolve();},{once:true});c.ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('CDP connection failed.'));},{once:true});});
    c.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=c.pending.get(m.id);if(p){clearTimeout(p.t);c.pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}}else c.emit(m.method,m.params);});
    c.ws.addEventListener('close',()=>{for(const p of c.pending.values()){clearTimeout(p.t);p.reject(Error('Browser disconnected.'));}c.pending.clear();c.emit('disconnected');});
    return c;
  }
  send(method,params={}) { return new Promise((resolve,reject)=>{const id=++this.seq;const t=setTimeout(()=>{this.pending.delete(id);reject(Error(`${method} timed out.`));},10000);this.pending.set(id,{resolve,reject,t});try{this.ws.send(JSON.stringify({id,method,params}));}catch(e){clearTimeout(t);this.pending.delete(id);reject(e);}}); }
  close(){this.ws.close();}
}
