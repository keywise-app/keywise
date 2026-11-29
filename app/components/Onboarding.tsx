'use client';
import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import AddTenantWizard from './AddTenantWizard';
import {T,btn,input,label} from '../lib/theme';

export default function Onboarding({onComplete}:{onComplete:()=>void}) {
 const [name,setName]=useState(''),[importing,setImporting]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;(async()=>{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data}=await supabase.from('profiles').select('full_name').eq('id',user.id).maybeSingle();if(active)setName(data?.full_name || '');})();return()=>{active=false;};},[]);
 async function start(){
  setBusy(true);setError('');
  try {
   const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Please sign in again.');
   if(name.trim()) {const {error}=await supabase.from('profiles').update({full_name:name.trim()}).eq('id',user.id);if(error)throw new Error('Your name could not be saved. Please retry.');}
   setImporting(true);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <main style={{minHeight:'100dvh',background:T.bg,display:'grid',placeItems:'center',padding:20,boxSizing:'border-box'}}><section style={{background:T.surface,padding:28,borderRadius:16,maxWidth:540,width:'100%',boxSizing:'border-box'}}>
  <h1 style={{color:T.navy}}>Your rentals, under control.</h1><p>Start with your existing leases. Review the building, units and tenants together before saving.</p>
  <label style={label}>Your name (optional)<input style={{...input,width:'100%',boxSizing:'border-box',margin:'8px 0 18px'}} value={name} maxLength={200} onChange={e=>setName(e.target.value)}/></label>
  <p>Tenant invitations and payment setup can wait. Add insurance, invoices and other files later in Documents.</p>
  {error&&<p role="alert">{error}</p>}
  <div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button style={btn.primary} disabled={busy} onClick={start}>Add rentals from leases</button><button style={btn.ghost} disabled={busy} onClick={onComplete}>Explore first</button></div>
 </section>{importing&&<AddTenantWizard onClose={onComplete}/>}</main>;
}
