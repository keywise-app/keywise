import {workspaceAccess,apiError} from '@/lib/workspace/access';
// The unused legacy sender trusted client-supplied amounts and recipients.
// Receipts must be based on confirmed ledger records, never request payloads.
export async function POST(req:Request){
 try{
  await workspaceAccess(req);
  return Response.json({error:'This legacy receipt sender is retired. Review confirmed rent in the tenancy ledger.'},{status:410});
 }catch(error){return apiError(error);}
}
