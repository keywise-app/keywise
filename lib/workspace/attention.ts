import {localDate,rentSummary,tenancyState} from './records';
export type AttentionItem={id:string;title:string;detail:string;action:string;target:string;priority:number};
type Input={leases:any[];payments:any[];maintenance:any[];tasks?:any[];documents?:any[];drafts?:any[];attempts?:any[]};
export function attentionItems(data:Input,today=localDate()) {
 const items:AttentionItem[]=[];
 const horizon=new Date(`${today}T12:00:00Z`);horizon.setUTCDate(horizon.getUTCDate()+90);const ninety=horizon.toISOString().slice(0,10);
 const add=(id:string,title:string,detail:string,action:string,target:string,priority:number)=>items.push({id,title,detail,action,target,priority});
 for(const lease of data.leases) {
  const state=tenancyState(lease,today);
  if(['archived','ended'].includes(state))continue;
  const target=`tenants&lease=${lease.id}&tab=payments`,charges=data.payments.filter(p=>p.lease_id===lease.id);
  const due=rentSummary(charges,today).overdue;
  if(due>0)add(`balance-${lease.id}`,`${lease.tenant_name} · $${due.toLocaleString()} overdue`,lease.property,'Review balance',target,0);
  if(state==='needs_review')add(`terms-${lease.id}`,`${lease.tenant_name} · confirm current tenancy`,lease.property,'Review terms',`tenants&lease=${lease.id}&tab=overview`,1);
  const currentOrFuture=charges.filter(p=>!['void','voided','cancelled','canceled','refunded'].includes(p.status)&&(!p.type||['rent','Monthly Rent','monthly_rent'].includes(p.type))&&p.due_date>=today);
  if(!currentOrFuture.length)add(`schedule-${lease.id}`,`${lease.tenant_name} · rent schedule needs review`,charges.length?'No current or future rent charges are recorded.':'No rent charges are recorded; setup may have been deferred.','Review rent schedule',target,1);
  if(state==='active_fixed'&&lease.end_date&&lease.end_date>=today&&lease.end_date<=ninety)add(`renewal-${lease.id}`,`${lease.tenant_name} · lease ends ${lease.end_date}`,lease.property,'Review lease',`tenants&lease=${lease.id}&tab=overview`,2);
 }
 for(const attempt of data.attempts || [])if(['failed','review'].includes(attempt.status)){
  const lease=data.leases.find(l=>l.id===attempt.lease_id || data.payments.some(p=>p.id===attempt.payment_id&&p.lease_id===l.id));
  add(`attempt-${attempt.id}`,attempt.status==='review'?'Payment needs reconciliation':'Payment attempt failed',lease?.property || 'Review payment history before retrying.','Review payment',lease?`tenants&lease=${lease.id}&tab=payments`:'tenants',0);
 }
 for(const issue of data.maintenance.filter(m=>!['resolved','closed'].includes(m.status)))add(`repair-${issue.id}`,issue.issue,`${issue.property || 'Maintenance'} · ${issue.priority || 'normal'} priority · ${issue.status}`,'Update request',`operations&tab=maintenance&issue=${issue.id}`,issue.priority==='high'?0:2);
 for(const task of data.tasks || [])if(!task.completed_at&&task.due_date<=today)add(`task-${task.id}`,task.title,`Task due ${task.due_date}`,'Review task','operations&tab=tasks',task.due_date<today?1:2);
 for(const doc of data.documents || [])if(doc.expiry_date&&doc.expiry_date<=ninety)add(`document-${doc.id}`,`${doc.name} · ${doc.expiry_date<today?'expired':'expires'} ${doc.expiry_date}`,doc.property || 'Document expiry needs review.','Review document','operations&tab=documents',doc.expiry_date<today?1:2);
 if(data.drafts?.length)add('imports',`${data.drafts.length} saved rental draft${data.drafts.length===1?' needs':'s need'} review`,'Resume saved setup before importing the same leases again.','Resume rental setup','tenants&setup=1',1);
 return items.sort((a,b)=>a.priority-b.priority||a.id.localeCompare(b.id));
}
