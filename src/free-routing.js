export const FREE_ROUTER = 'openrouter/free';
export const FREE_PROVIDER = Object.freeze({allow_fallbacks:true,require_parameters:true,max_price:Object.freeze({prompt:0,completion:0,request:0,image:0})});
const transient = new Set([408,429,500,502,503,504]);
export function retryable(status){return transient.has(status);}
export function retryDelay(value,attempt,now=Date.now()){
  if(value!==null&&value!==undefined&&String(value).trim()){
    const seconds=Number(value);
    if(Number.isFinite(seconds)&&seconds>=0)return Math.ceil(seconds*1000);
    const date=Date.parse(value);if(Number.isFinite(date))return Math.max(0,date-now);
  }
  return 750*2**attempt+Math.floor(Math.random()*250);
}
export function routingError(status){
  if(status===401)return 'OpenRouter rejected the API key. Check LLM_API_KEY.';
  if(status===402)return 'OpenRouter account or key limit prevents this request. No paid fallback was attempted.';
  if(status===403)return 'OpenRouter blocked this request under its account, privacy, or content policy.';
  if(status===404)return 'No compatible free model is available for these request capabilities. Try again later.';
  if(status===429)return 'Free-model capacity or account rate limit reached. Try again later; no paid fallback was attempted.';
  if(status===503)return 'No free provider can serve this request right now. Try again later.';
  return `Model request failed (HTTP ${status}).`;
}
