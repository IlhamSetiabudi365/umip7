import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { Agent } from './agent.js';
import { startHotkey } from './hotkey.js';
import { createHandler } from './http.js';
const port=Number(process.env.PORT)||4317, host='127.0.0.1', token=randomBytes(24).toString('hex');
const agent=new Agent(),clients=new Set();
agent.on('state',s=>{const message=`data: ${JSON.stringify({...s,busy:agent.busy})}\n\n`;for(const c of clients)c.write(message);});
const stopHotkey=startHotkey(()=>agent.stop('Stopped with Ctrl+Alt+Escape.'),ready=>{agent.state.globalHotkey=ready;agent.publish();});
const server=http.createServer(createHandler({agent,clients,token,port}));
const heartbeat=setInterval(()=>{for(const c of clients)c.write(': heartbeat\n\n');},15000);heartbeat.unref();
server.on('error',e=>{stopHotkey();console.error(`Cannot start UMIP7: ${e.code} on ${host}:${port}. Run from your normal WSL terminal; change PORT in .env if already in use.`);process.exitCode=1;});
server.listen(port,host,()=>console.log(`UMIP7 control window: http://${host}:${port}\nModel: ${agent.state.ready?'configured':'set LLM_MODEL and provider settings in .env'}\nStop active task: Ctrl+C in this terminal.`));
async function shutdown(){stopHotkey();agent.stop('Server shutting down.');for(const c of clients)c.end();await agent.browser?.close().catch(()=>{});server.close();setTimeout(()=>process.exit(0),200).unref();}
process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
