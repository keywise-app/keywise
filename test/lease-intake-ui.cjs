// Exercise real component event handlers with a minimal hook driver and isolated services.
const ts=require('typescript'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
require.extensions['.tsx']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
require.extensions['.ts']=require.extensions['.tsx'];
let availableUnits=[];
let values=[],cursor=0,effects=[],mounted=false,uploads=0,extractions=0,requests=[];
const hooks={useState(initial){const i=cursor++;if(!(i in values))values[i]=typeof initial==='function'?initial():initial;return [values[i],v=>values[i]=typeof v==='function'?v(values[i]):v]},useRef(initial){const i=cursor++;return values[i]||=( {current:initial})},useEffect(fn){cursor++;if(!mounted)effects.push(fn)}};
const unit={id:'unit-a',address:'10 Test St, Unit A',unit_number:'A',current_rent:2000};
const supabase={auth:{getUser:async()=>({data:{user:{id:'owner'}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>({select(){return this},eq(){return this},order:async()=>({data:availableUnits,error:null})})};
const load=Module._load;Module._load=function(r,p,...a){if(r.endsWith('.module.css'))return {__esModule:true,default:new Proxy({},{get:(_,k)=>String(k)})};if(r==='react'&&p?.filename.endsWith('AddTenantWizard.tsx'))return hooks;if(p?.filename.endsWith('AddTenantWizard.tsx')){if(r==='../lib/supabase')return {supabase};if(r==='../lib/growth')return {trackGrowth(){}};if(r==='../lib/lease-upload')return {uploadLease:async()=>{uploads++;return {storage_path:'owner/private',filename:'lease.pdf'}},extractUploadedLease:async()=>{extractions++;return {tenant_name:extractions===3?'':extractions===2?'Updated Tenant':'Document Tenant',property:'10 Test St, Unit A',building_address:'10 Test St',unit_number:'A',rent:'999.50',fields:{tenant_name:{value:extractions===3?'':extractions===2?'Updated Tenant':'Document Tenant'},rent:{value:'999.50'}}}}};if(r==='../lib/workspace-api')return {workspaceApi:async(url,o)=>{requests.push({url,o});return {drafts:[{id:'saved-draft',revision:1,payload:{form:{tenant_name:'Saved Tenant'},source:null}}]}}};}return load.call(this,r,p,...a)};
global.document={activeElement:null};
const Wizard=require('../app/components/AddTenantWizard.tsx').default;
function render(props={}){cursor=0;return Wizard({onClose(){},...props})}
function nodes(node,out=[]){if(!node||typeof node!=='object')return out;if(Array.isArray(node)){node.forEach(n=>nodes(n,out));return out}out.push(node);nodes(node.props?.children,out);return out}
function text(node){if(node==null||typeof node==='boolean')return '';if(typeof node==='string'||typeof node==='number')return String(node);if(Array.isArray(node))return node.map(text).join(' ');return text(node.props?.children)}
const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 let checks=0;const equal=(a,b,msg)=>{assert.deepEqual(a,b,msg);checks++};
 let manualBuilding=0,tree=render({onManualBuilding:()=>manualBuilding++});
 equal(text(tree).includes('Start with your lease'),true);
 equal(nodes(tree).filter(n=>n.type==='input'&&n.props.type!=='file').length,0,'no blank manual form before choosing an intake method');
 effects.forEach(fn=>fn());mounted=true;await flush();tree=render({onManualBuilding:()=>manualBuilding++});
 equal(text(tree).includes('Resume a saved rental ( 1 )'),true,'saved drafts remain available without opening them automatically');
 const manual=nodes(tree).find(n=>n.type==='button'&&text(n).includes('No lease handy?'));equal(!!manual,true);equal(manual.props.disabled,false);
 nodes(tree).find(n=>n.type==='button'&&text(n).includes('Add a vacant building')).props.onClick();equal(manualBuilding,1);
 const file=nodes(tree).find(n=>n.type==='input'&&n.props.type==='file');
 file.props.onChange({target:{files:[{name:'lease.pdf'}],value:'lease.pdf'}});await flush();await flush();tree=render();
 equal(uploads,1);equal(extractions,1);equal(text(tree).includes('Document Tenant'),false,'tenant is an editable input rather than prose');
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='Document Tenant'),true,'document populates tenant name');
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='999.50'),true,'fractional rent preserved');
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='10 Test St'),true,'building populated from lease');
 equal(nodes(tree).filter(n=>n.type==='input'&&n.props.value==='10 Test St, Unit A').length,0,'no repeated full address input when building address is available');
 equal(requests.filter(x=>x.o?.method==='POST').length,0,'upload alone never commits records');
 // Reread the saved source without another upload; retain explicit owner corrections.
 nodes(tree).find(n=>n.type==='input'&&n.props.value==='999.50').props.onChange({target:{value:'888.88'}});tree=render();
 nodes(tree).find(n=>n.type==='button'&&text(n)==='Read saved lease').props.onClick();await flush();await flush();tree=render();
 equal(uploads,1,'reread reuses the saved private source');equal(extractions,2);
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='Updated Tenant'),true,'old extraction suggestions are refreshed');
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='888.88'),true,'owner corrections survive a reread');
 nodes(tree).find(n=>n.type==='button'&&text(n)==='Read saved lease').props.onClick();await flush();await flush();tree=render();
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='Updated Tenant'),false,'an unsupported old suggestion is cleared when rereading returns unknown');
 // Existing unit imports keep identity but read rent from the uploaded document.
 availableUnits=[unit];values=[];cursor=0;effects=[];mounted=false;tree=render({preselectedUnit:unit});effects.forEach(fn=>fn());mounted=true;await flush();tree=render({preselectedUnit:unit});
 nodes(tree).find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[{name:'lease.pdf'}],value:''}});await flush();await flush();tree=render({preselectedUnit:unit});
 equal(nodes(tree).some(n=>n.type==='input'&&n.props.value==='999.50'),true,'stale unit rent cannot mask extracted lease rent');
 equal(nodes(tree).find(n=>n.type==='select').props.value,'unit-a','existing unit identity retained');
 values=[];cursor=0;effects=[];mounted=false;tree=render();effects.forEach(fn=>fn());mounted=true;await flush();tree=render();
 nodes(tree).find(n=>n.type==='input'&&n.props.type==='file').props.onChange({target:{files:[{name:'lease.pdf'}],value:''}});await flush();await flush();tree=render();
 equal(nodes(tree).find(n=>n.type==='select').props.value,'unit-a','unique exact owner-scoped unit match avoids duplicate setup');
 console.log(`Lease intake UI: ${checks} assertions passed (upload-first entry, draft choice, manual fallback, extracted fields and unit identity).`);
})().catch(e=>{console.error(e);process.exitCode=1});
