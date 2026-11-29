import {workspaceAccess,apiError} from '@/lib/workspace/access';
// The legacy importer accepted arbitrary URLs and wrote disconnected records.
// All lease setup now uses the private-source import/review/commit flow.
export async function POST(req:Request) {
 try {
  await workspaceAccess(req);
  return Response.json({error:'This importer has been replaced. Reopen rental setup to upload leases, or use Documents for other records.'},{status:410});
 }catch(error){return apiError(error);}
}
