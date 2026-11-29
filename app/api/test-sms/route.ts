import {workspaceAccess,apiError} from '@/lib/workspace/access';
// Retired diagnostic endpoint: a GET request must never send a real SMS.
export async function GET(req:Request){
 try{
  await workspaceAccess(req);
  return Response.json({error:'This SMS diagnostic is retired. Use the authenticated tenancy messaging flow.'},{status:410});
 }catch(error){return apiError(error);}
}
