'use client';
import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {workspaceApi} from '../lib/workspace-api';
import {uploadLease,extractUploadedLease} from '../lib/lease-upload';
import {trackGrowth} from '../lib/growth';
import styles from './LeaseIntake.module.css';
import {uniqueUnitMatch} from '../../lib/workspace/unit-match';

type Props={onClose:()=>void;onComplete?:(lease:any)=>void;initialFiles?:File[];startManual?:boolean;showPlanNextStep?:boolean;onManualBuilding?:()=>void;onManualUnit?:()=>void;preselectedUnit?:{id:string;address?:string;unit_number?:string;building_id?:string;current_rent?:number}|null};
const blank={property_id:'',building_address:'',address:'',unit_number:'',tenant_name:'',email:'',phone:'',rent:'',deposit:'',start_date:'',end_date:'',lifecycle_state:'needs_review',timezone:'America/Los_Angeles',defer_schedule:true,first_due:'',frequency:'monthly',horizon:'3'};
type Form=typeof blank;
type Entry={id:string;revision:number;form:Form;source:any;fields:Record<string,any>;status?:string;error?:string;retryable?:boolean;file?:File;preview?:any;current:boolean};
const newEntry=(form:Partial<Form>={}):Entry=>({id:crypto.randomUUID(),revision:0,form:{...blank,...form},source:null,fields:{},current:false});
export default function AddTenantWizard({onClose,onComplete,preselectedUnit,initialFiles,startManual=false,showPlanNextStep=false,onManualBuilding,onManualUnit}:Props) {
 const [entries,setEntries]=useState<Entry[]>([]),[units,setUnits]=useState<any[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(''),[reviewing,setReviewing]=useState(false),[created,setCreated]=useState<any[]|null>(null);
 const [savedDrafts,setSavedDrafts]=useState<Entry[]>([]);
 const items=useRef(entries);items.current=entries;
 const unitChoices=useRef<any[]>([]);unitChoices.current=units;
 const owner=useRef<string|null>(null),active=useRef(true),pending=useRef(0),queue=useRef<Promise<any>>(Promise.resolve());
 const heading=useRef<HTMLHeadingElement>(null),fileInput=useRef<HTMLInputElement>(null),returnFocus=useRef<HTMLElement|null>(null);
 const patch=(id:string,update:Partial<Entry>)=>setEntries(old=>old.map(e=>e.id===id?{...e,...update}:e));
 const change=(id:string,key:keyof Form,value:any)=>{setEntries(old=>old.map(e=>e.id===id?{...e,form:{...e.form,[key]:value,...(!e.form.property_id&&(key==='building_address'||key==='unit_number')&&(key==='building_address'?value:e.form.building_address)?{address:`${key==='building_address'?value:e.form.building_address}${(key==='unit_number'?value:e.form.unit_number)?`, Unit ${key==='unit_number'?value:e.form.unit_number}`:''}`}:{})},current:false,preview:undefined}:e));setReviewing(false);setError('');};
 const persist=(operation:'save'|'preview',snapshot:Entry[])=>{
  const actor=owner.current;
  const task=queue.current.then(async()=>{
   if(!active.current||actor!==owner.current)throw new Error('Your session changed. Reopen setup.');
   // Resolve revisions at execution time so queued autosaves cannot overwrite a newer revision.
   const result=await workspaceApi('/api/workspace/imports/batch',{method:'POST',body:JSON.stringify({operation,items:snapshot.map(e=>({id:e.id,revision:items.current.find(x=>x.id===e.id)?.revision ?? e.revision,payload:{form:e.form,source:e.source,fields:e.fields}}))})});
   if(!active.current||actor!==owner.current)throw new Error('Your session changed. Reopen setup.');
   setEntries(old=>old.map(e=>{const r=result.items.find((x:any)=>x.draft.id===e.id);return r?{...e,revision:r.draft.revision,preview:r.preview}:e;}));
   // Keep the revision synchronously available to the next queued request.
   items.current=items.current.map(e=>{const r=result.items.find((x:any)=>x.draft.id===e.id);return r?{...e,revision:r.draft.revision}:e;});
   return result;
  });
  queue.current=task.catch(()=>{});return task;
 };
 const readLease=async(entry:Entry,file?:File)=>{
  pending.current++;setBusy(true);patch(entry.id,{status:'Uploading…',error:''});
  try {
   let source=entry.source;
   if(!source) {if(!file)throw new Error('Choose the lease again to retry.');source=await uploadLease(file);if(!active.current)return;patch(entry.id,{source});}
   patch(entry.id,{status:'Reading lease…'});
   const data=await extractUploadedLease(source);
   if(!active.current)return;
   setEntries(old=>old.map(e=>{
    if(e.id!==entry.id)return e;
    const form={...e.form};
    // Replace prior suggestions on an explicit reread, while retaining owner edits.
    const suggested=(key:string,value:string)=>value!==''&&e.fields[key]?.value!=null&&String(e.fields[key].value)===value;
    for(const k of ['tenant_name','email','phone','rent','deposit','start_date','end_date','unit_number'] as const){
     if(suggested(k,form[k]))form[k]=data[k]!==''&&data[k]!=null?String(data[k]):'';
     else if(!form[k]&&data[k]!==''&&data[k]!=null)form[k]=String(data[k]);
    }
    if(!form.property_id&&(!form.address||suggested('property',form.address)))form.address=data.property||'';
    if(!form.building_address||suggested('building_address',form.building_address))form.building_address=data.building_address||'';
    if(!form.property_id&&form.address){
     const match=uniqueUnitMatch(unitChoices.current,form.address,form.unit_number);
     if(match){form.property_id=match.id;form.address=match.address;}
    }
    if(data.payment_frequency) form.frequency=data.payment_frequency;
    return {...e,form,source:{...source,...data.source},fields:data.fields,status:data.missing_fields?.length?`Please check: ${data.missing_fields.map((k:string)=>k.replaceAll('_',' ')).join(', ')}.`:'Ready to review',error:'',retryable:true,current:false};
   }));
  }catch(e:any){if(active.current)patch(entry.id,{status:'Needs attention',error:e.message,retryable:e.retryable});}
  finally{pending.current--;if(active.current)setBusy(pending.current>0);}
 };
 const addFiles=async(files:File[])=>{
  if(!files.length)return;
  const old=items.current;
  const onlyEmpty=old.length===1&&!old[0].source&&!old[0].file;
  const base=onlyEmpty?[]:old;
  if(base.length+files.length>10){setError('Add up to ten leases at a time.');return;}
  if(preselectedUnit&&base.length+files.length>1){setError('This unit accepts one lease. Start from Leases to add several units.');return;}
  const next=files.map(file=>({...newEntry(onlyEmpty?old[0].form:preselectedUnit?{property_id:preselectedUnit.id,address:preselectedUnit.address || '',unit_number:preselectedUnit.unit_number || ''}:{}),file}));
  setEntries([...base,...next]);items.current=[...base,...next];setReviewing(false);setError('');
  // Two documents at a time keeps requests responsive without overwhelming extraction.
  let cursor=0;
  await Promise.all(Array.from({length:Math.min(2,next.length)},async()=>{while(cursor<next.length){const e=next[cursor++];await readLease(e,e.file);}}));
 };
 useEffect(()=>{
  let cancelled=false;
  active.current=true;returnFocus.current=document.activeElement as HTMLElement;heading.current?.focus();
  (async()=>{try{
   const {data:{user}}=await supabase.auth.getUser();if(!user)throw new Error('Please sign in again.');owner.current=user.id;
   const [{data,error:unitError},drafts]=await Promise.all([supabase.from('properties').select('id,address,unit_number,current_rent,building_id').eq('user_id',user.id).order('address'),workspaceApi('/api/workspace/imports?all=1')]);
   if(unitError)throw new Error('Unable to load existing units.');if(cancelled||!active.current)return;
   setUnits(data || []);unitChoices.current=data||[];
   const restored=drafts.drafts.filter((d:any)=>!preselectedUnit||d.payload.form?.property_id===preselectedUnit.id);
   const available:Entry[]=restored.map((d:any)=>({id:d.id,revision:d.revision,form:{...blank,...d.payload.form},source:d.payload.source,fields:d.payload.fields || {},current:false}));
   setSavedDrafts(available);const initial=startManual&&!available.length?[newEntry()]:[];items.current=initial;setEntries(initial);setReady(true);trackGrowth('import_opened','occupied-import');
   if(initialFiles?.length)await addFiles(initialFiles);
  }catch(e:any){if(!cancelled&&active.current)setError(e.message);}})();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{if(owner.current&&session?.user.id!==owner.current){active.current=false;items.current=[];setEntries([]);setBusy(false);setReady(false);setError('Your session changed. Close setup and sign in again.');}});
  return()=>{cancelled=true;active.current=false;subscription.unsubscribe();returnFocus.current?.focus();};
 },[]);
 useEffect(()=>{
  if(!ready||busy||reviewing||created||!entries.length||startManual&&entries.every(e=>!e.form.address&&!e.form.building_address&&!e.form.tenant_name&&!e.form.rent&&!e.source))return;
  const timer=setTimeout(()=>{setSaved('Saving draft…');persist('save',entries).then(()=>setSaved('Draft saved.')).catch((e:any)=>{setSaved('Draft not saved.');setError(e.message);});},900);
  return()=>clearTimeout(timer);
 },[entries.map(e=>JSON.stringify([e.id,e.form,e.source,e.fields])).join('|'),ready,busy,reviewing,created]);
 const close=async()=>{if(busy)return;setBusy(true);try{if(ready&&!created&&entries.length&&(!startManual||items.current.some(e=>e.form.address||e.form.building_address||e.form.tenant_name||e.form.rent||e.source)))await persist('save',items.current);onClose();}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const remove=async(id:string)=>{
  setBusy(true);setError('');
  try {
   await queue.current;
   const e=items.current.find(x=>x.id===id);
   if(e?.revision)await workspaceApi('/api/workspace/imports',{method:'DELETE',body:JSON.stringify({id,revision:e.revision})});
   setEntries(old=>old.filter(x=>x.id!==id));setReviewing(false);
  }catch(e:any){setError(e.message);}finally{setBusy(false);}
 };
 const review=async()=>{
  if(entries.some(e=>!e.current)){setError('Confirm the current terms for each rental before reviewing.');return;}
  setBusy(true);setError('');try{await persist('preview',items.current);setReviewing(true);trackGrowth('import_reviewed','occupied-import');heading.current?.focus();}catch(e:any){setError(e.message);}finally{setBusy(false);}
 };
 const commit=async()=>{setBusy(true);setError('');try{await queue.current;const result=await workspaceApi('/api/workspace/imports/batch',{method:'POST',body:JSON.stringify({operation:'commit',items:items.current.map(e=>({id:e.id,revision:e.revision,digest:e.preview?.digest}))})});setCreated(result.leases);trackGrowth('import_saved','occupied-import');heading.current?.focus();}catch(e:any){setError(e.message);}finally{setBusy(false);}};
 const newEntries=entries.filter(e=>!e.form.property_id);
 const commonBuilding=newEntries.length>1&&newEntries.every(e=>e.form.building_address.trim()===newEntries[0].form.building_address.trim())?newEntries[0].form.building_address:'';
 const field=(e:Entry,key:keyof Form,title:string,type='text',full=false)=><label className={`${styles.field} ${full?styles.full:''}`} key={key}>{title}<input type={type} className={styles.control} value={String(e.form[key])} onChange={event=>change(e.id,key,event.target.value)}/>{e.fields[key]?.status==='conflict'&&<span className={styles.fieldError}>Conflicting terms — check your lease.</span>}</label>;
 const uploadIcon=<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5" strokeLinecap="round" strokeLinejoin="round"/></svg>;
 const stage=created?3:reviewing?3:entries.length?2:1;
 return <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="occupied-title" onKeyDown={e=>{if(e.key==='Escape'&&!busy)void close();if(e.key==='Tab'){const els=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')).filter(el=>el.getClientRects().length);const first=els[0],last=els[els.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===heading.current)){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}}}>
 <section className={styles.dialog}>
  <header className={styles.header}>
   <div className={styles.headingRow}><div>
    <h2 id="occupied-title" ref={heading} tabIndex={-1} className={styles.title}>{created?'Rental setup complete':reviewing?'Ready to save?':onManualBuilding?'Add a building':preselectedUnit?'Add a tenant':startManual?'Add one occupied rental':'Add your rentals'}</h2>
    <p className={styles.subtitle}>{created?'Your building, unit and tenant records are connected.':reviewing?'A final look at what will be added.':entries.length?'Check the details below. Edit anything that needs a correction.':'One lease. Building, unit and tenant — together.'}</p>
   </div><button className={styles.close} aria-label="Close rental setup" disabled={busy} onClick={close}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
   {!created&&<ol className={styles.steps} aria-label="Setup progress">{(startManual?['Start','Details','Save']:['Upload','Review','Save']).map((name,i)=><li key={name} className={stage===i+1?styles.active:undefined} aria-current={stage===i+1?'step':undefined}><span>{i+1}</span>{name}</li>)}</ol>}
  </header>
  <div className={styles.content}>
   {error&&<div role="alert" className={styles.error}>{error}</div>}
   <input ref={fileInput} id="lease-source" aria-label="Lease documents" type="file" multiple={!preselectedUnit} accept=".pdf,.jpg,.jpeg,.png,.webp" disabled={!ready||busy} onChange={e=>{void addFiles(Array.from(e.target.files || []));e.target.value='';}} style={{display:'none'}}/>
   {created?<div className={styles.success}><div className={styles.uploadIcon}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m5 12 4 4L19 6" strokeLinecap="round" strokeLinejoin="round"/></svg></div><h3>{created.length} rental{created.length===1?'':'s'} saved</h3><p>You can invite tenants or set up payments when you’re ready.</p>{showPlanNextStep&&<p style={{marginTop:16}}>Need online rent collection or more than one unit? <a href="/pricing">Compare Pro plans and the founding rate if spots remain →</a></p>}</div>:<>
   {!entries.length&&<>
    <div className={styles.drop} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(ready&&!busy)void addFiles(Array.from(e.dataTransfer.files));}}>
     <div className={styles.uploadIcon}>{uploadIcon}</div><h3>Start with your lease</h3><p>Drop a document here. We’ll fill in the details.</p>
     <button className={styles.primary} disabled={!ready||busy} onClick={()=>fileInput.current?.click()}>{!ready?'Getting ready…':'Upload a lease'}</button>
     <p className={styles.formats}>PDF or photo · Up to 10 MB{!preselectedUnit?' · Multiple leases welcome':''}</p>
    </div>
    <div className={styles.alternatives}>
     <button className={styles.textButton} disabled={!ready||busy} onClick={()=>setEntries([newEntry(preselectedUnit?{property_id:preselectedUnit.id,address:preselectedUnit.address||'',unit_number:preselectedUnit.unit_number||'',rent:String(preselectedUnit.current_rent||'')}:{})])}>No lease handy? Enter details manually</button>
     {onManualBuilding&&<button className={styles.textButton} disabled={!ready||busy} onClick={onManualBuilding}>Add a vacant building</button>}
     {onManualUnit&&<button className={styles.textButton} disabled={!ready||busy} onClick={onManualUnit}>Add a vacant unit</button>}
    </div>
    {savedDrafts.length>0&&<details className={styles.resume}><summary>Resume a saved rental ({savedDrafts.length})</summary>{savedDrafts.map(d=><button key={d.id} className={styles.textButton} style={{display:'block',marginTop:8}} disabled={busy} onClick={()=>{setEntries([d]);items.current=[d];setSavedDrafts(old=>old.filter(x=>x.id!==d.id));setSaved('Resumed your saved rental.');}}>{d.form.tenant_name||d.source?.filename||d.form.address||'Unfinished rental'}</button>)}{savedDrafts.length>1&&<button className={styles.textButton} onClick={()=>{setEntries(savedDrafts);items.current=savedDrafts;setSavedDrafts([]);}}>Resume all saved rentals</button>}</details>}
   </>}
   <fieldset disabled={!ready||busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
    {!reviewing&&entries.length>1&&<div className={styles.shared}><label className={styles.field} htmlFor="shared-building">Same building? Apply one address to your new units<input id="shared-building" className={styles.control} placeholder="Street address, city, state and ZIP" value={commonBuilding} onChange={event=>{const address=event.target.value;setEntries(old=>old.map(x=>x.form.property_id?x:{...x,current:false,form:{...x.form,building_address:address,address:address+(x.form.unit_number?`, Unit ${x.form.unit_number}`:'')}}));}}/></label></div>}
    {entries.map((e,index)=><article key={e.id} className={styles.rental}>
     <div className={styles.rentalHead}><div><h3>{e.form.unit_number?`Unit ${e.form.unit_number}`:`Rental ${index+1}`}</h3>{e.source?.filename&&<p className={styles.caption}>{e.source.filename}</p>}</div>{!reviewing&&<div className={styles.actions}>{e.source&&<button className={styles.textButton} onClick={()=>void readLease(e,e.file)}>Read saved lease</button>}<button className={styles.textButton} onClick={()=>void remove(e.id)}>Remove</button></div>}</div>
     {e.status&&e.status!=='Ready to review'&&<p role="status" className={styles.status}>{e.status}</p>}
     {e.error&&<div role="alert" className={styles.error}>{e.error}{e.retryable!==false&&<div><button className={styles.textButton} onClick={()=>void readLease(e,e.file)}>Retry document</button></div>}</div>}
     {['Uploading…','Reading lease…'].includes(e.status||'')?<div className={styles.grid} aria-hidden="true">{[0,1,2,3].map(n=><div key={n} className={styles.skeleton}/>)}</div>:reviewing&&e.preview?<div className={styles.preview}>
      <dl><div className={styles.full}><dt>Rental</dt><dd>{e.preview.plan.address}</dd></div><div><dt>Tenant</dt><dd>{e.preview.plan.tenant_name}</dd></div><div><dt>Rent</dt><dd>${(e.preview.plan.rent_cents/100).toFixed(2)}</dd></div><div><dt>Tenancy</dt><dd>{({needs_review:'Review later',active_fixed:'Current fixed term',month_to_month:'Month-to-month',future:'Future tenancy'} as Record<string,string>)[e.preview.plan.lifecycle_state]}</dd></div><div><dt>Lease dates</dt><dd>{e.preview.plan.start_date||'Not recorded'} → {e.preview.plan.end_date||'No fixed end'}</dd></div><div><dt>Deposit</dt><dd>{e.preview.plan.deposit_cents===null?'Not recorded':`$${(e.preview.plan.deposit_cents/100).toFixed(2)}`}</dd></div></dl>
      {e.preview.plan.schedule.length?<details className={styles.details} open><summary>{e.preview.plan.schedule.length} rent charges to create</summary><ul>{e.preview.plan.schedule.map((p:any)=><li key={p.due_date}>{p.due_date} · ${(p.amount_cents/100).toFixed(2)}</li>)}</ul></details>:<p className={styles.caption} style={{marginTop:18}}>Rent charges: set up later</p>}
     </div>:<>
      <div className={styles.grid}>
       {units.length>0&&<label className={`${styles.field} ${styles.full}`}>Rental unit<select className={styles.control} value={e.form.property_id} onChange={event=>{const unit=units.find(u=>u.id===event.target.value);patch(e.id,{current:false,form:{...e.form,property_id:unit?.id||'',address:unit?.address||e.form.address,unit_number:unit?.unit_number||e.form.unit_number,rent:String(e.form.rent||unit?.current_rent||'')}});}}><option value="">Create a new unit from this lease</option>{units.map(u=><option value={u.id} key={u.id}>{u.address}</option>)}</select></label>}
       {!e.form.property_id&&!commonBuilding&&(e.form.building_address?field(e,'building_address','Building address','text',true):field(e,'address','Rental address','text',true))}
       {(commonBuilding||e.form.property_id)&&<div className={styles.full}><p className={styles.caption}>{e.form.address}</p></div>}
       {field(e,'tenant_name','Tenant name')}{!e.form.property_id&&field(e,'unit_number','Unit · optional')}{field(e,'rent','Rent ($)','number')}
       <label className={styles.field}>Tenancy status<select className={styles.control} value={e.form.lifecycle_state} onChange={event=>change(e.id,'lifecycle_state',event.target.value)}><option value="needs_review">Not sure — review later</option><option value="active_fixed">Current fixed-term lease</option><option value="month_to_month">Tenant continues month-to-month</option><option value="future">Starts in the future</option></select></label>
      </div>
      <details className={styles.details}><summary>Lease dates & deposit</summary><div className={`${styles.grid} ${styles.detailsBody}`}>{field(e,'start_date','Lease start','date')}{field(e,'end_date','Fixed-term end','date')}{field(e,'deposit','Deposit ($) · optional','number')}</div></details>
      <details className={styles.details}><summary>Contact & property details</summary><div className={`${styles.grid} ${styles.detailsBody}`}>{Array.isArray(e.fields.tenant_contacts?.value)&&e.fields.tenant_contacts.value.length>1&&<label className={`${styles.field} ${styles.full}`}>Primary contact · optional<select className={styles.control} value="" onChange={event=>{const contact=e.fields.tenant_contacts.value[Number(event.target.value)];if(contact){change(e.id,'email',contact.email||'');change(e.id,'phone',contact.phone||'');}}}><option value="">Choose a tenant contact to fill in below</option>{e.fields.tenant_contacts.value.map((c:any,i:number)=><option key={i} value={i}>{c.name}{c.email?' · '+c.email:''}</option>)}</select></label>}{field(e,'email','Email · optional','email')}{field(e,'phone','Phone · optional','tel')}{field(e,'timezone','Property time zone')}{!e.form.property_id&&!e.form.building_address&&field(e,'building_address','Building address, if different')}</div></details>
      <details className={styles.details}><summary>Rent charges</summary><label className={styles.check}><input type="checkbox" checked={e.form.defer_schedule} onChange={event=>change(e.id,'defer_schedule',event.target.checked)}/>Set up rent charges later</label>{!e.form.defer_schedule&&<div className={`${styles.grid} ${styles.detailsBody}`}>{field(e,'first_due','First full rent due date','date')}<label className={styles.field}>Frequency<select className={styles.control} value={e.form.frequency} onChange={event=>change(e.id,'frequency',event.target.value)}><option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="bi-weekly">Every two weeks</option></select></label>{field(e,'horizon','Charges to create (1–12)','number')}</div>}</details>
      {Object.values(e.fields).some((f:any)=>f.quote||f.status==='conflict')&&<details className={styles.details}><summary>Check source excerpts</summary>{Object.entries(e.fields).filter(([,f])=>f.quote||f.status==='conflict').map(([key,f])=><p key={key} className={styles.caption} style={{marginTop:14}}><strong>{key.replaceAll('_',' ')}</strong><br/>{f.quote||'Conflicting terms need review.'}{f.suggested_page?` · Suggested page ${f.suggested_page} (unverified)`:''}</p>)}</details>}
      <label className={styles.check}><input type="checkbox" checked={e.current} onChange={event=>patch(e.id,{current:event.target.checked})}/>I’ve checked these details and the current tenancy status.</label>
     </>}
    </article>)}
   </fieldset>
   {!reviewing&&entries.length>0&&<div className={styles.addMore}>{!preselectedUnit&&<button className={styles.textButton} disabled={!ready||busy} onClick={()=>fileInput.current?.click()}>{busy?'Reading lease…':'Upload another lease'}</button>}{!preselectedUnit&&<button className={styles.textButton} disabled={!ready||busy||entries.length>=10} onClick={()=>setEntries(old=>[...old,newEntry(commonBuilding?{building_address:commonBuilding,address:commonBuilding}:{})])}>Add another rental manually</button>}</div>}
   </>}
  </div>
  <footer className={styles.footer}>
   <div><p>{created?'No invitations or messages have been sent.':'You review before saving. No tenant messages are sent.'}</p>{(busy||saved)&&<p role="status" aria-live="polite">{busy?'Working on your lease…':saved}</p>}</div>
   <div className={styles.actions}>{created?<button className={styles.primary} onClick={()=>{onComplete?.(created[0]);onClose();}}>Done</button>:entries.length>0&&(reviewing?<><button className={styles.secondary} disabled={busy} onClick={()=>setReviewing(false)}>Back</button><button className={styles.primary} disabled={busy} onClick={commit}>{busy?'Saving…':`Save ${entries.length===1?'rental':`${entries.length} rentals`}`}</button></>:<button className={styles.primary} disabled={!ready||busy} onClick={review}>Review details</button>)}</div>
  </footer>
 </section>
 </div>;
}
