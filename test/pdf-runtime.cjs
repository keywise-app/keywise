// Real PDF validator and optional isolated production-deployment asset check.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process'),ts=require('typescript'),PDFDocument=require('pdfkit');
const root=path.resolve(__dirname,'..');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {readPrivateSource}=require('../lib/workspace/source.ts');
(async()=>{
 let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
 const make=(pages,options={})=>new Promise(resolve=>{const chunks=[],doc=new PDFDocument({autoFirstPage:false,...options});doc.on('data',c=>chunks.push(c));doc.on('end',()=>resolve(Buffer.concat(chunks)));for(let i=0;i<pages;i++)doc.addPage().text('Synthetic lease fixture');doc.end();});
 const one=await make(1),forty=await make(40),tooMany=await make(41);
 eq(typeof globalThis.DOMMatrix,'undefined');
 let quotaCalls=0,bytes=one;
 const db={storage:{from:()=>({download:async()=>({data:new Blob([bytes]),error:null})})},rpc:async()=>{quotaCalls++;return {error:null}}};
 const read=()=>readPrivateSource(db,'owner',{storage_path:'owner/lease.pdf',fileType:'application/pdf'});
 eq((await read()).pageCount,1);eq(quotaCalls,1);
 bytes=forty;eq((await read()).pageCount,40);eq(quotaCalls,2);
 bytes=tooMany;await assert.rejects(read,e=>e instanceof Response&&e.status===413);checks++;eq(quotaCalls,2);
 bytes=Buffer.from('%PDF-1.7\nnot a valid document');await assert.rejects(read,e=>e instanceof Response&&e.status===422);checks++;eq(quotaCalls,2);
 bytes=await make(1,{userPassword:'fixture-password',ownerPassword:'owner-fixture-password'});await assert.rejects(read,e=>e instanceof Response&&e.status===422);checks++;eq(quotaCalls,2);
 // Signed leases can restrict editing yet open without a password. Keep support.
 bytes=await make(1,{ownerPassword:'owner-fixture-password'});eq((await read()).pageCount,1);
 if(process.argv.includes('--trace')){
  const traceFile=path.join(root,'.next/server/app/api/extract-lease/route.js.nft.json'),trace=JSON.parse(fs.readFileSync(traceFile,'utf8'));
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'keywise-pdf-trace-'));
  try{
   for(const relative of trace.files){const source=path.resolve(path.dirname(traceFile),relative),target=path.join(temp,path.relative(root,source));assert.ok(!path.relative(root,source).startsWith('..'),'trace must stay in project');fs.mkdirSync(path.dirname(target),{recursive:true});if(fs.lstatSync(source).isSymbolicLink())fs.symlinkSync(fs.readlinkSync(source),target);else fs.copyFileSync(source,target);}
   fs.writeFileSync(path.join(temp,'fixture.pdf'),forty);
   const child="import('pdf-parse').then(async({PDFParse})=>{const p=new PDFParse({data:require('fs').readFileSync('fixture.pdf')});try{if((await p.getInfo()).total!==40)process.exitCode=2}finally{await p.destroy()}}).catch(e=>{console.error(e);process.exitCode=1})";
   const run=spawnSync(process.execPath,['-e',child],{cwd:temp,env:{PATH:process.env.PATH},encoding:'utf8'});
   assert.equal(run.status,0,run.stderr);checks++;
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
 }
 console.log(`PDF runtime: ${checks} assertions passed${process.argv.includes('--trace')?' including isolated Next deployment assets':''}; no provider or production database used.`);
})().catch(e=>{console.error(e);process.exitCode=1});
