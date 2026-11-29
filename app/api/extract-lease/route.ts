import {readerFailure} from '@/lib/workspace/lease-reader';
import {leaseReaderRequest,productionLeaseModel} from '@/lib/workspace/lease-reader-request';
import {leaseReaderEvent} from '@/lib/workspace/lease-reader-metrics';
import {readPrivateSource} from '@/lib/workspace/source';
import { workspaceAccess, apiError } from '@/lib/workspace/access';
import { normalizeExtraction } from '@/lib/workspace/extraction';
import { createHash } from 'node:crypto';
export const maxDuration=120;
export const runtime='nodejs';
export async function POST(req: Request) {
 try {
  const {db,user}=await workspaceAccess(req);
  const {storage_path,fileType,buffer,pageCount}=await readPrivateSource(db,user.id,await req.json());
  if(!process.env.ANTHROPIC_API_KEY) throw new Response('Lease reading is temporarily unavailable. Your document is saved; enter details manually or retry later.',{status:503});
  const started=Date.now();
  const response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(100000),headers:{'Content-Type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY!,'anthropic-version':'2023-06-01'},body:JSON.stringify(leaseReaderRequest(buffer,fileType))});
  if (!response.ok) {
   let upstream:any;try{upstream=await response.json();}catch{}
   const failure=readerFailure(response.status,upstream);
   console.error('[lease-reader]',{...leaseReaderEvent(productionLeaseModel,upstream,Date.now()-started,failure.code),status:response.status});
   return Response.json({error:failure.message,code:failure.code,retryable:failure.retryable},{status:failure.status});
  }
  const result=await response.json();
  console.info('[lease-reader]',leaseReaderEvent(productionLeaseModel,result,Date.now()-started,result.stop_reason==='end_turn'?'response_received':'incomplete'));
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
