'use client';
import {useState} from 'react';
import {supabase} from '../lib/supabase';
import AddTenantWizard from './AddTenantWizard';
import {T,btn} from '../lib/theme';

export default function Onboarding({onComplete}:{onComplete:()=>void}) {
 const [adding,setAdding]=useState(false);
 const finish=async()=>{const {data:{user}}=await supabase.auth.getUser();if(user)localStorage.setItem(`kw_onboarding_seen:${user.id}`,'1');onComplete();};
 return <main style={{minHeight:'100dvh',background:T.bg,display:'grid',placeItems:'center',padding:20,boxSizing:'border-box'}}><section style={{background:T.surface,padding:28,borderRadius:16,maxWidth:540,width:'100%',boxSizing:'border-box'}}>
  <h1 style={{color:T.navy}}>Add one occupied rental.</h1>
  <p>Start with the address, current rent and tenant details you know. You can enter them manually or upload a lease; missing details can wait.</p>
  <p>Nothing is sent to your tenant. Invitations, online payments and extra documents are later choices.</p>
  <div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button style={btn.primary} onClick={()=>setAdding(true)}>Add my first rental →</button><button style={btn.ghost} onClick={()=>void finish()}>Explore first</button></div>
 </section>{adding&&<AddTenantWizard startManual showPlanNextStep onClose={()=>void finish()}/>}</main>;
}
