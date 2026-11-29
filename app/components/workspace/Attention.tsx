'use client';
import {useEffect,useState} from 'react';
import {workspaceApi} from '../../lib/workspace-api';
import {T,card,btn} from '../../lib/theme';
import type {AttentionItem} from '@/lib/workspace/attention';
export default function Attention({leases,payments,maintenance,onNavigate}:{leases:any[];payments:any[];maintenance:any[];onNavigate:(page:string)=>void}) {
 const [items,setItems]=useState<AttentionItem[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(true);
 async function load(){setBusy(true);setError('');try{const data=await workspaceApi('/api/workspace/attention');setItems(data.items);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 useEffect(()=>{void load();},[leases,payments,maintenance]);
 return <section style={card}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><h3 style={{marginTop:0,color:T.navy}}>Needs attention {!busy&&!error&&<span style={{fontSize:14,color:T.inkMuted}}>{items.length} items</span>}</h3><button style={btn.ghost} disabled={busy} onClick={load}>Refresh</button></div>
 {busy&&<p role="status">Checking rent, setup, repairs and deadlines…</p>}{error&&<p role="alert">{error}</p>}
 {!busy&&!error&&items.length===0&&<p>No recorded items need attention.</p>}
 {!busy&&!error&&<div style={{maxHeight:460,overflowY:'auto'}}>{items.map(a=><div key={a.id} style={{display:'flex',flexWrap:'wrap',gap:12,alignItems:'center',borderTop:`1px solid ${T.border}`,padding:'12px 0'}}><div style={{flex:'1 1 200px',fontSize:14}}><strong>{a.title}</strong><div style={{marginTop:4,color:T.inkMuted}}>{a.detail}</div></div><button style={btn.ghost} onClick={()=>onNavigate(a.target)}>{a.action}</button></div>)}</div>}
 </section>;
}
