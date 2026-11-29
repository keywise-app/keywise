// Actual route and normalizer; service responses are isolated. Never sends a real PDF.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const resolve=Module._resolveFilename;Module._resolveFilename=function(r,p,...a){if(r.startsWith('@/'))r=path.join(root,r.slice(2));return resolve.call(this,r,p,...a)};
const load=Module._load;Module._load=function(r,p,...a){const x=load.call(this,r,p,...a);if(r==='@/lib/workspace/access')return {...x,workspaceAccess:async()=>({db:{},user:{id:'owner'}})};if(r==='@/lib/workspace/source')return {readPrivateSource:async()=>({storage_path:'owner/private',fileType:'application/pdf',buffer:Buffer.from('%PDF-test'),pageCount:35})};return x};
process.env.ANTHROPIC_API_KEY='test-provider-key';let body,request;
global.fetch=async(url,opts)=>{request=JSON.parse(opts.body);return new Response(JSON.stringify(body.data),{status:body.status,headers:{'Content-Type':'application/json'}})};
(async()=>{
 let checks=0;const eq=(a,b,msg)=>{assert.deepEqual(a,b,msg);checks++};
 const route=require('../app/api/extract-lease/route.ts'),{normalizeExtraction}=require('../lib/workspace/extraction.ts');
 const run=()=>route.POST(new Request('https://example.test/api/extract-lease',{method:'POST',body:'{}'}));
 body={status:400,data:{error:{type:'invalid_request_error',message:'Your credit balance is too low to access the Anthropic API.'}}};
 let response=await run(),data=await response.json();eq(response.status,503);eq(data.code,'LEASE_READER_CREDITS');eq(data.retryable,false);eq(!!data.fields,false,'service failure cannot masquerade as extracted data');eq(data.error.includes('Your PDF is saved'),true);eq(data.error.includes('Anthropic'),false,'internal billing details stay out of tenant-facing errors');
 const field=(value,quote='',page=1)=>({value,status:'found',quote,page});
 const raw={tenant_name:field('Alex Example, Morgan Example'),property:field('10 Sample Road Unit A'),rent:field('$2,345.67'),deposit:field('2,345.67'),start_date:field('2026-03-27'),end_date:field('2027-03-26'),payment_day:field(1),email:field('alex@example.test'),tenant_contacts:[{name:'Alex Example',email:'alex@example.test',quote:'Alex Example — alex@example.test',page:8},{name:'Morgan Example',email:'morgan@example.test',quote:'Morgan Example — morgan@example.test',page:8}]};
 body={status:200,data:{stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(raw)}]}};
 response=await run();data=await response.json();eq(response.status,200);eq(data.rent,'2345.67');eq(data.deposit,'2345.67');eq(data.tenant_name,'Alex Example, Morgan Example');eq(data.email,'','multiple contacts must not choose an arbitrary recipient');eq(data.tenant_contacts.length,2);eq(data.fields.tenant_contacts.value.length,2);eq(data.fields.tenant_contacts.verified,false);eq(data.start_date,'2026-03-27');eq(data.end_date,'2027-03-26');eq(data.source.page_count,35);eq(data.missing_fields,[]);eq(request.system.includes('commencement and termination'),true);eq(request.system.includes('prorated rent'),true);
 body.data.stop_reason='max_tokens';response=await run();data=await response.json();eq(response.status,422);eq(data.code,'LEASE_READER_INCOMPLETE');eq(data.fields,undefined,'truncated output must not appear successful');
 body={status:200,data:{stop_reason:'end_turn',content:[{type:'text',text:'{}'}]}};data=await (await run()).json();eq(data.missing_fields,['tenant_name','property','rent'],'missing core facts are explicitly flagged');
 const normalized=normalizeExtraction({rent:field('2,34.00'),deposit:field('€2345'),payment_day:field(32),start_date:field('2026-02-30')});for(const k of ['rent','deposit','payment_day','start_date'])eq(normalized[k],'','ambiguous and invalid values remain unknown');
 console.log(`Lease reader: ${checks} assertions passed (credit failure, formatted money, multiple tenant contacts, term dates and incomplete responses).`);
})().catch(e=>{console.error(e);process.exitCode=1});
