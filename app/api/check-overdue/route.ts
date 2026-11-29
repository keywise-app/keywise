import {workspaceAccess,apiError} from '@/lib/workspace/access';
// Overdue display is derived from dates and remaining confirmed balance.
// This compatibility endpoint updates only this authenticated owner's records.
export async function POST(req:Request){
 try{
  const {db,user}=await workspaceAccess(req);
  const {error}=await db.from('payments').update({status:'overdue'}).eq('user_id',user.id).eq('status','pending').lt('due_date',new Date().toISOString().slice(0,10));
  if(error)throw new Response('Unable to refresh payment status.',{status:503});
  return Response.json({success:true});
 }catch(error){return apiError(error);}
}
