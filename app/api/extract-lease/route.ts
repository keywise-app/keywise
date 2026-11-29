import {leaseReaderSystem,readerFailure} from '@/lib/workspace/lease-reader';
import {readPrivateSource} from '@/lib/workspace/source';
import { workspaceAccess, apiError } from '@/lib/workspace/access';
import { extractionKeys, normalizeExtraction } from '@/lib/workspace/extraction';
import { createHash } from 'node:crypto';
export const maxDuration=120;
export const runtime='nodejs';
export async function POST(req: Request) {
 try {
  const {db,user}=await workspaceAccess(req);
  const {storage_path,fileType,buffer,pageCount}=await readPrivateSource(db,user.id,await req.json());
  if(!process.env.ANTHROPIC_API_KEY) throw new Response('Lease reading is temporarily unavailable. Your document is saved; enter details manually or retry later.',{status:503});
  const source={type:'base64',media_type:fileType,data:buffer.toString('base64')};
  const response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(100000),headers:{'Content-Type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY!,'anthropic-version':'2023-06-01'},body:JSON.stringify({model:'claude-sonnet-4-6',max_tokens:6000,system:leaseReaderSystem,messages:[{role:'user',content:[{type:fileType==='application/pdf'?'document':'image',source},{type:'text',text:`Extract these fields: ${extractionKeys.join(', ')}. Dates YYYY-MM-DD; money in dollars; frequency monthly/weekly/bi-weekly. Missing fields null. Also return tenant_contacts as an array of tenant-only {name,email,phone,quote,page}. Preserve both tenants and their contacts without choosing an arbitrary primary recipient. An amendment does not silently replace conflicting original terms.`}]}]})});
  if (!response.ok) {
   let upstream:any;try{upstream=await response.json();}catch{}
   const failure=readerFailure(response.status,upstream);
   console.error('[lease-reader]',{code:failure.code,status:response.status});
   return Response.json({error:failure.message,code:failure.code,retryable:failure.retryable},{status:failure.status});
  }
  const result=await response.json();
  if(result.stop_reason&&result.stop_reason!=='end_turn')return Response.json({error:'The lease reader did not finish the document. Your PDF is saved; retry before reviewing the extracted details.',code:'LEASE_READER_INCOMPLETE',retryable:true},{status:422});
  let data;
  try {data=normalizeExtraction(JSON.parse((result.content?.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join('') || '').replace(/```json|```/g,'').trim()),pageCount);} catch {throw new Response('The extracted data needs manual entry. Your document is saved.',{status:422});}
  const missing=['tenant_name','property','rent'].filter(key=>(data as Record<string,unknown>)[key]==='');
  return Response.json({...data,missing_fields:missing,source:{storage_path,sha256:createHash('sha256').update(buffer).digest('hex'),page_count:pageCount || null,extracted_at:new Date().toISOString()}});
 } catch(error) {
  if(error instanceof Error && ['TimeoutError','AbortError'].includes(error.name)) return Response.json({error:'Lease reading took too long. Your uploaded document is saved; retry this document or enter its details.'},{status:504});
  return apiError(error);
 }
}
