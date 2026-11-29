import {workspaceAccess,apiError} from '@/lib/workspace/access';
import {attentionItems} from '@/lib/workspace/attention';
export async function GET(req:Request){
 try{
  const {db,user}=await workspaceAccess(req);
  const specs=[['leases','id,tenant_name,property,status,archived,lifecycle_state,start_date,end_date'],['payments','id,lease_id,amount,received_cents,type,status,due_date'],['maintenance','id,issue,property,priority,status'],['workspace_tasks','id,title,due_date,completed_at'],['documents','id,name,property,expiry_date'],['workspace_import_drafts','id,state,source:payload->source,form:payload->form'],['workspace_payment_attempts','id,payment_id,status']];
  const results=await Promise.all(specs.map(([table,cols])=>{
   let q=db.from(table).select(cols).eq('user_id',user.id);
   if(table==='workspace_import_drafts')q=q.eq('state','draft');
   if(table==='workspace_payment_attempts')q=q.in('status',['failed','review']);
   return q.limit(2000);
  }));
  if(results.some(r=>r.error))throw new Response('The attention list could not load all records. Please retry.',{status:503});
  if(results.some(r=>r.data?.length===2000))throw new Response('Your portfolio exceeds this attention view’s current limit. Review records directly.',{status:503});
  const rows:any[][]=results.map(r=>(r.data || []) as any[]);
  // Do not expose draft contents; blank autosaved shells are not unfinished rentals.
  const drafts=rows[5].filter(d=>d.source||d.form?.tenant_name||d.form?.address).map(d=>({id:d.id}));
  return Response.json({items:attentionItems({leases:rows[0],payments:rows[1],maintenance:rows[2],tasks:rows[3],documents:rows[4],drafts,attempts:rows[6]})},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){return apiError(error);}
}
