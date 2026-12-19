export const providers:Record<string,string> = {
 OpenAI:'https://api.openai.com/v1', Anthropic:'https://api.anthropic.com/v1', 'Google Gemini':'https://generativelanguage.googleapis.com/v1beta/openai', OpenRouter:'https://openrouter.ai/api/v1', Groq:'https://api.groq.com/openai/v1', DeepSeek:'https://api.deepseek.com/v1', 'Mistral AI':'https://api.mistral.ai/v1', xAI:'https://api.x.ai/v1', 'Together AI':'https://api.together.xyz/v1', 'Fireworks AI':'https://api.fireworks.ai/inference/v1'
};
export function guess(key:string){return Object.entries({'sk-proj-':'OpenAI','sk-svcacct-':'OpenAI','sk-ant-':'Anthropic','AIza':'Google Gemini','sk-or-v1-':'OpenRouter','gsk_':'Groq','xai-':'xAI','together_':'Together AI','tgp_v1_':'Together AI','fw_':'Fireworks AI'}).find(([prefix])=>key.startsWith(prefix))?.[1]}
export async function discover(provider:string,key:string){
 if(!Object.hasOwn(providers,provider))throw Error('Select the provider for this key.');
 const base=providers[provider], gem=provider==='Google Gemini', claude=provider==='Anthropic';
 const headers:Record<string,string>=gem?{'x-goog-api-key':key}:claude?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:`Bearer ${key}`};
 const signal=AbortSignal.timeout(20000);
 async function get(url:string){const res=await fetch(url,{headers,cache:'no-store',signal,redirect:'error'}).catch(()=>{throw Error(`${provider} could not be reached. Check your connection and retry.`)});
 if(!res.ok)throw Error(`${provider} (${res.status}): `+([400,401,403].includes(res.status)?'Check your API key and permissions.':res.status===429?'Rate limit reached. Retry later.':'Could not fetch models. Retry later.'));
 return res.json().catch(()=>{throw Error('Unexpected model response.')})}
 if(provider==='OpenRouter')await get(base+'/key');
 const url=new URL(gem?base.replace('/openai','/models?pageSize=1000'):base+'/models'+(claude?'?limit=1000':''));
 const ids=new Set<string>(), free=new Set<string>();
 for(let page=0;page<30;page++){
 const payload=await get(url.href);const list=payload.models??payload.data??payload;
 if(!Array.isArray(list))throw Error('Unsupported model list format.');
 for(const m of list){const id=gem?m.name?.replace(/^models\//,''):m.id;
 if(typeof id!=='string'||!id||gem&&!m.supportedGenerationMethods?.includes('generateContent'))continue;
 ids.add(id);if(id.endsWith(':free')||id==='openrouter/free'||(m.pricing?.prompt==='0'&&m.pricing?.completion==='0'))free.add(id)}
 if(gem&&payload.nextPageToken)url.searchParams.set('pageToken',payload.nextPageToken);
 else if(claude&&payload.has_more&&payload.last_id)url.searchParams.set('after_id',payload.last_id);else break;
 }
 if(!ids.size)throw Error(`${provider} returned no available models.`);
 return [...ids].sort((a,b)=>Number(free.has(b))-Number(free.has(a))||a.localeCompare(b));
}
