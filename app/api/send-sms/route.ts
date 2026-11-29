import {workspaceAccess,apiError} from '@/lib/workspace/access';
import {sendLeaseSms} from '@/lib/workspace/sms';
export async function POST(req:Request) {
 try {
  const {db,user}=await workspaceAccess(req);
  return Response.json(await sendLeaseSms(db,user,await req.json()));
 }catch(error){return apiError(error);}
}
