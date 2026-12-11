import { FREE_ROUTER } from './free-routing.js';
export function modelConfig(env=process.env){
  const provider=env.LLM_PROVIDER||'openrouter';
  const defaults={local:'http://127.0.0.1:1234/v1',openrouter:'https://openrouter.ai/api/v1',openai:'https://api.openai.com/v1'};
  const base=env.LLM_BASE_URL||env.OPENAI_BASE_URL||defaults[provider]||defaults.local;
  const key=env.LLM_API_KEY|| (provider==='openrouter'?env.OPENROUTER_API_KEY:undefined)||env.OPENAI_API_KEY||'';
  const name=provider==='openrouter'?FREE_ROUTER:(env.LLM_MODEL||env.OPENAI_MODEL||'');
  const jsonMode=provider==='openrouter'||env.LLM_JSON_MODE!=='false';
  const timeout=Math.max(1000,Number(env.LLM_TIMEOUT_MS)||120000);
  return {provider,base,key,name,jsonMode,timeout,ready:Boolean(name&&(provider!=='openrouter'&&provider!=='openai'||key))};
}
