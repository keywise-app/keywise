'use client';
import {useState,useEffect} from 'react';
import {workspaceApi} from '../../lib/workspace-api';
import {localDate} from '@/lib/workspace/records';
import {T,btn,input,label,card} from '../../lib/theme';
type Preview={id:string;digest:string;tenant_name:string;property:string;charges:{due_date:string;amount_cents:number;action:'create'|'keep'}[];reminder_on:string|null;committed:boolean;created?:number;kept?:number};
export default function RentSchedule({leaseId,onSaved,onCancel}:{leaseId:string;onSaved:()=>void;onCancel?:()=>void}){
 const [first,setFirst]=useState(localDate()),[count,setCount]=useState(6),[reminder,setReminder]=useState(false);
 const [preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[success,setSuccess]=useState('');
 // Retain the request identity after an uncertain response so a retry cannot duplicate charges/tasks.
 const [requestId,setRequestId]=useState('');
 const [loading,setLoading]=useState(true),[earliest,setEarliest]=useState(localDate());
 useEffect(()=>{
  let current=true;
  workspaceApi('/api/workspace/schedules?lease_id='+encodeURIComponent(leaseId)).then(data=>{if(current){setFirst(data.first_due);setEarliest(data.today);}}).catch(e=>{if(current)setError(e.message);}).finally(()=>{if(current)setLoading(false);});
  return()=>{current=false;};
 },[leaseId]);
 function change(){setPreview(null);setError('');setSuccess('');setRequestId('');}
 async function submit(approve=false){
  setBusy(true);setError('');
  try{
   const id=requestId||crypto.randomUUID();setRequestId(id);
   const {schedule}=await workspaceApi('/api/workspace/schedules',{method:'POST',body:JSON.stringify({id,lease_id:leaseId,first_due:first,count,reminder,operation:approve?'approve':'preview',digest:approve?preview?.digest:undefined})});
   setPreview(schedule);
   if(schedule.committed){setSuccess(`${schedule.created} rent charges created · ${schedule.kept} existing charges kept${schedule.reminder_on?' · Review task saved for '+schedule.reminder_on:''}.`);onSaved();}
  }catch(e:any){setError(e.message||'Schedule could not be saved. Retry the same approval.');}
  finally{setBusy(false);}
 }
 return <section style={{...card,marginBottom:16}}>
  <h3 style={{marginTop:0,color:T.navy}}>Create or extend monthly rent</h3>
  <p style={{fontSize:13}}>Uses the tenancy’s current monthly rent. Review the first due date against your agreement. Existing charges are kept; conflicting charges or upcoming executed renewals require review.</p>
  <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
   <label style={label}>First due date<input type="date" required min={earliest} style={input} value={first} disabled={busy||loading||!!success} onChange={e=>{change();setFirst(e.target.value);}} /></label>
   <label style={label}>Months to review<select style={input} value={count} disabled={busy||loading||!!success} onChange={e=>{change();setCount(Number(e.target.value));}}>{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
  </div>
  <label style={{display:'block',fontSize:13,margin:'12px 0'}}><input type="checkbox" checked={reminder} disabled={busy||loading||!!success} onChange={e=>{change();setReminder(e.target.checked);}} /> Add an owner review task 30 days before the last charge (or today if sooner).</label>
  <p style={{fontSize:12,color:T.inkMid}}>The task appears in Tasks and the attention queue. Approval creates ledger charges; it does not collect money or send tenant messages. Dates on the 29th–31st clamp to month end without shifting later months.</p>
  {error&&<p role="alert" style={{color:T.coral}}>{error}</p>}
  {success&&<p role="status" style={{color:T.greenDark}}>{success}</p>}
  {preview&&<div style={{margin:'12px 0'}}>
   <strong>{preview.tenant_name} · {preview.property}</strong>
   <table style={{width:'100%',fontSize:13,marginTop:10}}><thead><tr><th align="left">Due</th><th align="right">Rent</th><th align="right">Action</th></tr></thead><tbody>{preview.charges.map(c=><tr key={c.due_date}><td>{c.due_date}</td><td align="right">{(c.amount_cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})}</td><td align="right">{c.action==='keep'?'Keep existing':'Create charge'}</td></tr>)}</tbody></table>
   {preview.reminder_on&&<p style={{fontSize:13}}>Owner review task due: {preview.reminder_on}</p>}
  </div>}
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
   {!success&&<button style={btn.ghost} disabled={busy||loading} onClick={()=>submit()}>{loading?'Loading suggested date…':busy?'Working…':'Preview schedule'}</button>}
   {preview&&!success&&<button style={btn.primary} disabled={busy} onClick={()=>submit(true)}>Approve reviewed schedule</button>}
   {onCancel&&<button style={btn.ghost} disabled={busy} onClick={onCancel}>{success?'Done':'Close'}</button>}
  </div>
 </section>;
}
