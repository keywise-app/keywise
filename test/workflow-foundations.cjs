// Executes real handlers/helpers with isolated provider/database doubles. No live calls.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const resolve=Module._resolveFilename;Module._resolveFilename=function(r,p,...a){if(r.startsWith('@/'))r=path.join(root,r.slice(2));return resolve.call(this,r,p,...a);};
process.env.RESEND_API_KEY='re_test';process.env.TWILIO_ACCOUNT_SID='AC_test';process.env.TWILIO_AUTH_TOKEN='test';process.env.TWILIO_PHONE_NUMBER='+15555550000';
let actor='owner',emails=[],sms=[],generated=[],updates=[],providerFailure=false,limitFailure=false,downloads=0,failedTable=null;
let data={leases:[{id:'lease',user_id:'owner',tenant_user_id:'tenant',tenant_name:'Tenant',email:'tenant@example.test',phone:'+15555550101',sms_consent:true,property:'10 Test St',rent:2000}],profiles:[{id:'owner',full_name:'Owner',phone:'+15555550202'}],workspace_tenancy_members:[]};
function query(table){let filters=[],patch;const q={select(){return q;},eq(k,v){filters.push(x=>x[k]===v);return q;},in(k,v){filters.push(x=>v.includes(x[k]));return q;},gte(k,v){filters.push(x=>x[k]>=v);return q;},lte(k,v){filters.push(x=>x[k]<=v);return q;},order(){return q;},limit(){return q;},update(v){patch=v;return q;},maybeSingle:async()=>({data:(data[table]||[]).filter(x=>filters.every(f=>f(x)))[0]||null,error:null}),single:async()=>q.maybeSingle(),then(ok,bad){const rows=(data[table]||[]).filter(x=>filters.every(f=>f(x)));if(patch)updates.push({table,rows,patch});return Promise.resolve({data:rows,error:table===failedTable?new Error('unavailable'):null}).then(ok,bad);}};return q;}
const db={from:query,auth:{admin:{generateLink:async o=>{generated.push(o);return {data:{properties:{action_link:'https://example.test/magic'}},error:null};}}},storage:{from:()=>({download:async()=>{downloads++;return {data:new Blob([Buffer.from([137,80,78,71,13,10,26,10])]),error:null};}})},rpc:async()=>({error:limitFailure?new Error('Extraction limit reached'):null})};
const realLoad=Module._load;
Module._load=function(r,p,...args){
 if(r==='resend')return {Resend:class{emails={send:async o=>{emails.push(o);return providerFailure?{error:new Error('unavailable')}:{data:{id:'email'},error:null};}}}};
 if(r==='twilio')return ()=>({messages:{create:async o=>{sms.push(o);return {sid:'message'};}}});
 const loaded=realLoad.call(this,r,p,...args);
 if((r==='@/lib/workspace/access'||r==='./access')&&loaded.workspaceAccess)return {...loaded,workspaceAccess:async()=>({db,user:{id:actor}})};
 return loaded;
};
global.fetch=async()=>new Response(JSON.stringify({result:'Test insight'}),{headers:{'Content-Type':'application/json'}});
(async()=>{
 let checks=0;const equal=(a,b,msg)=>{assert.deepEqual(a,b,msg);checks++;};const rejects=async(p,status)=>{await assert.rejects(p,e=>e instanceof Response&&e.status===status);checks++;};
 for(const [route,method] of [['send-receipt','POST'],['test-sms','GET']]) {
  const handler=require('../app/api/'+route+'/route.ts');
  equal((await handler[method](new Request('https://example.test/api/'+route,{method}))).status,410,'retired endpoints cannot trigger providers even for an authenticated user');
 }
 equal(emails.length,0);equal(sms.length,0);
 const {sendLeaseSms}=require('../lib/workspace/sms.ts');
 actor='foreign';await rejects(sendLeaseSms(db,{id:actor},{lease_id:'lease',message:'Hi'}),404);equal(sms.length,0);
 actor='tenant';await rejects(sendLeaseSms(db,{id:actor},{lease_id:'lease',message:'Hi'}),403);equal(sms.length,0);
 actor='owner';await rejects(sendLeaseSms(db,{id:actor},{lease_id:'lease',message:'Hi',to:'+15555550999'}),403);
 await sendLeaseSms(db,{id:actor},{lease_id:'lease',message:'Hi'});equal(sms.at(-1).to,'+15555550101');
 data.leases[0].sms_consent=false;await rejects(sendLeaseSms(db,{id:actor},{lease_id:'lease',message:'Hi'}),403);data.leases[0].sms_consent=true;
 await sendLeaseSms(db,{id:'tenant'},{lease_id:'lease',to_role:'landlord',message:'Help'});equal(sms.at(-1).to,'+15555550202');
 data.workspace_tenancy_members=[{lease_id:'lease',user_id:'tenant',role:'occupant',status:'revoked'}];await rejects(sendLeaseSms(db,{id:'tenant'},{lease_id:'lease',to_role:'landlord',message:'Help'}),404);data.workspace_tenancy_members=[];
 const invite=require('../app/api/invite-tenant/route.ts');
 const inviteRequest=()=>new Request('https://example.test/api/invite-tenant',{method:'POST',body:JSON.stringify({lease_id:'lease',tenant_email:'attacker@example.test',tenant_phone:'+15555550999',sendSMS:false})});
 actor='foreign';equal((await invite.POST(inviteRequest())).status,404);equal(generated.length,0);
 actor='owner';equal((await invite.POST(inviteRequest())).status,200);equal(generated[0].email,'tenant@example.test');equal(emails.at(-1).to,'tenant@example.test');equal(updates.at(-1).patch.invite_sent,true);
 providerFailure=true;const before=updates.length;equal((await invite.POST(inviteRequest())).status,503);equal(updates.length,before,'unconfirmed delivery cannot mark invitation sent');providerFailure=false;
 const {readPrivateSource}=require('../lib/workspace/source.ts');
 await rejects(readPrivateSource(db,'owner',{fileUrl:'http://169.254.169.254/'}),400);equal(downloads,0);
 await rejects(readPrivateSource(db,'owner',{storage_path:'foreign/file',fileType:'image/png'}),400);equal(downloads,0);
 limitFailure=true;await rejects(readPrivateSource(db,'owner',{storage_path:'owner/file',fileType:'image/png'}),429);limitFailure=false;
 equal((await readPrivateSource(db,'owner',{storage_path:'owner/file',fileType:'image/png'})).buffer.length,8);
 const {attentionItems}=require('../lib/workspace/attention.ts');
 const leases=[{id:'a',tenant_name:'A',property:'A',lifecycle_state:'month_to_month',end_date:'2026-12-01'},{id:'b',tenant_name:'B',property:'B',lifecycle_state:'ended'},{id:'c',tenant_name:'C',property:'C',lifecycle_state:'needs_review'}];
 const items=attentionItems({leases,payments:[{id:'charge',lease_id:'a',amount:2000,received_cents:75000,due_date:'2026-11-01',type:'rent'},{id:'deposit',lease_id:'a',amount:1000,due_date:'2026-10-01',type:'deposit'}],maintenance:[],tasks:[{id:'task',title:'Call roofer',due_date:'2026-11-27'}],documents:[{id:'doc',name:'Insurance',expiry_date:'2026-11-27'}],drafts:[{id:'draft'}],attempts:[{id:'attempt',payment_id:'charge',status:'review'}]},'2026-11-28');
 equal(items.find(x=>x.id==='balance-a').title,'A · $1,250 overdue');equal(items.some(x=>x.id==='renewal-a'),false,'month-to-month does not expire at original term end');equal(items.some(x=>x.id==='schedule-b'),false,'ended tenancies do not prompt new schedules');
 for(const id of ['schedule-a','terms-c','task-task','document-doc','imports','attempt-attempt'])equal(items.some(x=>x.id===id),true);
 data.payments=[];data.maintenance=[];data.documents=[];data.workspace_payment_attempts=[];
 data.workspace_import_drafts=[{id:'own-draft',user_id:'owner',state:'draft',form:{tenant_name:'Own draft'}},{id:'foreign-draft',user_id:'foreign',state:'draft',form:{tenant_name:'Foreign draft'}}];
 data.workspace_tasks=[{id:'own-task',user_id:'owner',title:'Own task',due_date:'2020-01-01'},{id:'foreign-task',user_id:'foreign',title:'Foreign task',due_date:'2020-01-01'}];
 const attentionRoute=require('../app/api/workspace/attention/route.ts');
 const attentionResponse=await attentionRoute.GET(new Request('https://example.test/api/workspace/attention'));
 equal(attentionResponse.status,200);const attentionBody=await attentionResponse.json();equal(attentionBody.items.some(x=>x.title==='Foreign task'),false);equal(attentionBody.items.some(x=>x.title==='Own task'),true);equal(attentionBody.items.find(x=>x.id==='imports').title,'1 saved rental draft needs review');
 failedTable='payments';equal((await attentionRoute.GET(new Request('https://example.test/api/workspace/attention'))).status,503,'missing records cannot look like an empty portfolio');failedTable=null;
 const now=new Date(),due=new Date(now.getFullYear(),now.getMonth()-1,1).toISOString().slice(0,10);
 data.payments=[{user_id:'owner',id:'p',due_date:due,type:'rent',amount:'2000',received_cents:75000,status:'pending'},{user_id:'owner',id:'d',due_date:due,type:'deposit',amount:1000,status:'paid'}];data.maintenance=[];data.expenses=[];
 const {sendMonthlySnapshot}=require('../app/api/cron/monthly-snapshot/route.ts');
 await sendMonthlySnapshot({id:'owner',full_name:'Owner',email:'owner@example.test'},db);
 equal(emails.at(-1).subject.includes('$750 collected'),true,'monthly snapshot includes confirmed partial receipts and excludes deposit');
 equal(emails.at(-1).html.includes('$2,000'),true);
 console.log(`Workflow foundations: ${checks} assertions passed (recipient isolation, revoked access, delivery uncertainty, private source limits, attention priorities and partial-rent reporting).`);
})().catch(e=>{console.error(e);process.exitCode=1;});
