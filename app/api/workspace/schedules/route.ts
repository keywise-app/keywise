import {workspaceAccess,requireLease,apiError} from '@/lib/workspace/access';
import {civilDate} from '@/lib/workspace/imports';
import {nextMonthlyDue} from '@/lib/workspace/schedules';
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export async function GET(req:Request){
 try{
  const {db,user}=await workspaceAccess(req),id=new URL(req.url).searchParams.get('lease_id');
  if(!uuid(id))throw new Response('Select a tenancy.',{status:400});
  const lease=await requireLease(db,user,id!);
  if(lease.user_id!==user.id)throw new Response('Tenancy not found.',{status:404});
  const {data:property,error:propertyError}=lease.property_id?await db.from('properties').select('timezone').eq('id',lease.property_id).eq('user_id',user.id).maybeSingle():{data:null,error:null};
  if(propertyError)throw new Response('Unable to load the property time zone.',{status:503});
  const {data:payments,error}=await db.from('payments').select('due_date,type,status').eq('lease_id',lease.id).eq('user_id',user.id).order('due_date',{ascending:false}).limit(2000);
  if(error||(payments||[]).length>=2000)throw new Response('Unable to suggest a schedule. Review the ledger first.',{status:503});
  const timezone=property?.timezone||'UTC';
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const last=(payments||[]).find((p:any)=>p.due_date&&(!p.type||['rent','Monthly Rent','monthly_rent'].includes(p.type))&&!['void','voided','cancelled','canceled','refunded'].includes(p.status));
  return Response.json({first_due:nextMonthlyDue(today,last?.due_date||null,lease.payment_day,lease.start_date),today,timezone});
 }catch(error){return apiError(error);}
}
export async function POST(req:Request){
 try{
  const {db,user}=await workspaceAccess(req);const body=await req.json();
  if(!uuid(body.id)||!uuid(body.lease_id)||!['preview','approve'].includes(body.operation)||!Number.isInteger(body.count)||body.count<1||body.count>12||typeof body.reminder!=='boolean')throw new Response('Review the tenancy, date and 1–12 month schedule.',{status:400});
  const first=civilDate(body.first_due);
  if(body.operation==='approve'&&(typeof body.digest!=='string'||!/^[a-f0-9]{32}$/.test(body.digest)))throw new Response('Preview the schedule before approving it.',{status:400});
  const {data,error}=await db.rpc('workspace_review_rent_schedule',{p_id:body.id,p_actor:user.id,p_lease:body.lease_id,p_first:first,p_count:body.count,p_reminder:body.reminder,p_digest:body.operation==='approve'?body.digest:null});
  if(error){
   const safe=['Confirm an active tenancy before scheduling rent','Review the fixed term before scheduling rent','Review the current monthly rent','Use a current or future due date within the tenancy','Existing rent in this month differs; review the ledger before extending','No due dates fall within the confirmed tenancy','An executed renewal changes upcoming terms; review its schedule first','Terms or ledger changed; preview the schedule again','Approval changed'];
   throw new Response(safe.find(x=>error.message===x)||'Schedule unavailable. Reload the tenancy and review its rent charges.',{status:409});
  }
  if(!data)throw new Response('Unable to load the schedule. Please retry.',{status:503});
  return Response.json({schedule:data});
 }catch(error){return apiError(error);}
}
