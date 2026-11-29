// Standard uncached/billed token rates verified 2026-11-29; never infer missing usage.
export function leaseReaderCost(model:string,usage:any):number|null{
 const valid=(n:any)=>Number.isSafeInteger(n)&&n>=0;
 if(!valid(usage?.input_tokens)||!valid(usage?.output_tokens))return null;
 const read=usage.cache_read_input_tokens??0,write=usage.cache_creation_input_tokens??0;
 if(!valid(read)||!valid(write))return null;
 const total=usage.input_tokens+read+write;
 if(!Number.isSafeInteger(total))return null;
 let rates:number[];
 if(model==='claude-sonnet-4-6')rates=[3,15,.3,3.75,6];
 else if(model==='claude-sonnet-5-5')rates=[2,10,.1,2.5,4];
 else if(model==='claude-haiku-5-5')rates=total>100000?[.5,2.5,.05,.625,1]:[.1,.5,.01,.125,.2];
 else return null;
 const five=usage.cache_creation?.ephemeral_5m_input_tokens??0,hour=usage.cache_creation?.ephemeral_1h_input_tokens??0;
 if(!valid(five)||!valid(hour)||five+hour!==write)return null;
 return Number(((usage.input_tokens*rates[0]+usage.output_tokens*rates[1]+read*rates[2]+five*rates[3]+hour*rates[4])/1000000).toFixed(8));
}
export function leaseReaderEvent(model:string,result:any,milliseconds:number,outcome:string){
 return {event:'lease_reader_request',provider:'anthropic',model,outcome,duration_ms:Math.max(0,Math.round(milliseconds)),input_tokens:Number.isSafeInteger(result?.usage?.input_tokens)?result.usage.input_tokens:null,output_tokens:Number.isSafeInteger(result?.usage?.output_tokens)?result.usage.output_tokens:null,estimated_usd:leaseReaderCost(model,result?.usage),price_as_of:'2026-11-29'};
}
