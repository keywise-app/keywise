#!/usr/bin/env node
// Anthropic-only opt-in evaluator. No tenant records, invitations or payment calls.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,f);
const {leaseReaderRequest,productionLeaseModel}=require('../lib/workspace/lease-reader-request.ts');
const {normalizeExtraction}=require('../lib/workspace/extraction.ts');
const {leaseReaderCost}=require('../lib/workspace/lease-reader-metrics.ts');
const {readerFailure}=require('../lib/workspace/lease-reader.ts');
const {evaluateLease}=require('../lib/workspace/lease-reader-evaluation.ts');
const allowed=new Set(['claude-sonnet-4-6','claude-haiku-5-5','claude-sonnet-5-5']);
(async()=>{
 const args=process.argv.slice(2),flags={};
 for(let i=0;i<args.length;i++){
  const k=args[i];if(!['--live','--health','--pdf','--expected','--models','--max-calls','--out','--private-out'].includes(k))throw Error('Unknown benchmark argument.');
  flags[k]=['--live','--health'].includes(k)?true:args[++i];
 }
 for(const flag of ['--out','--private-out'])if(flags[flag]&&fs.existsSync(path.resolve(flags[flag])))throw Error('Output already exists.');
 const privateResults=[];
 const models=String(flags['--models']||(flags['--health']?productionLeaseModel:'claude-sonnet-4-6,claude-haiku-5-5')).split(',');
 const cap=Number(flags['--max-calls']||2);
 if(!Number.isInteger(cap)||cap<1||cap>6||models.length>cap||new Set(models).size!==models.length||models.some(m=>!allowed.has(m)))throw Error('Select unique supported models within the 1–6 request cap.');
 let pdf,expected,pageCount;
 if(!flags['--health']){
  if(!flags['--pdf']||!flags['--expected'])throw Error('Provide a private --pdf and visually reviewed --expected JSON.');
  pdf=fs.readFileSync(path.resolve(flags['--pdf']));
  if(pdf.length>10*1024*1024||pdf.subarray(0,5).toString()!=='%PDF-')throw Error('Use a PDF under 10 MB.');
  expected=JSON.parse(fs.readFileSync(path.resolve(flags['--expected']),'utf8'));
  evaluateLease({},expected); // Validate scoring configuration before any paid request.
  const {PDFParse}=require('pdf-parse'),parser=new PDFParse({data:pdf});
  try{pageCount=(await parser.getInfo()).total;}finally{await parser.destroy();}
  if(!pageCount||pageCount>40)throw Error('Use a PDF of 1–40 pages.');
 }
 const report={mode:flags['--health']?'health':'document_comparison',live:!!flags['--live'],production_changed:false,price_as_of:'2026-11-29',page_count:pageCount||null,source_sha256:pdf?crypto.createHash('sha256').update(pdf).digest('hex'):null,observed_at:new Date().toISOString(),results:[],limitations:['One document is not sufficient evidence to change production models.','Cost uses actual returned usage and published standard rates; missing or unsupported usage is null.','Source excerpts remain unverified; visual review is still required.']};
 let blocked=false;
 for(const model of models){
  if(!flags['--live']){report.results.push({model,status:'dry_run',request_would_be_sent:false});continue;}
  if(!process.env.ANTHROPIC_API_KEY){report.results.push({model,status:'missing_credential'});continue;}
  if(blocked){report.results.push({model,status:'skipped_account_unavailable'});continue;}
  const body=flags['--health']?{model,max_tokens:1,messages:[{role:'user',content:'Reply OK.'}]}:leaseReaderRequest(pdf,'application/pdf',model);
  const started=Date.now();
  try{
   const response=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:AbortSignal.timeout(100000),headers:{'Content-Type':'application/json','x-api-key':process.env.ANTHROPIC_API_KEY,'anthropic-version':'2023-06-01'},body:JSON.stringify(body)});
   const result=await response.json();const common={model,seconds:Number(((Date.now()-started)/1000).toFixed(3)),input_tokens:result.usage?.input_tokens??null,output_tokens:result.usage?.output_tokens??null,estimated_usd:leaseReaderCost(model,result.usage)};
   if(!response.ok){const failure=readerFailure(response.status,result);report.results.push({...common,status:failure.code,retryable:failure.retryable});blocked=['LEASE_READER_CREDITS','LEASE_READER_CONFIGURATION'].includes(failure.code);continue;}
   if(flags['--health']){report.results.push({...common,status:'request_succeeded',note:'Key and billing worked for this probe; document accuracy was not tested.'});continue;}
   if(result.stop_reason!=='end_turn'){report.results.push({...common,status:'incomplete_response'});continue;}
   const text=result.content.filter(c=>c.type==='text').map(c=>c.text).join('').replace(/```json|```/g,'').trim();
   const actual=normalizeExtraction(JSON.parse(text),pageCount);
   if(flags['--private-out'])privateResults.push({model,actual});
   report.results.push({...common,status:'evaluated',...evaluateLease(actual,expected)});
  }catch(e){report.results.push({model,status:['TimeoutError','AbortError'].includes(e.name)?'timeout':'invalid_response_or_network_failure',seconds:Number(((Date.now()-started)/1000).toFixed(3))});}
 }
 const text=JSON.stringify(report,null,2);
 if(flags['--out']){const destination=path.resolve(flags['--out']);fs.writeFileSync(destination,text+'\n',{mode:0o600,flag:'wx'});}
 if(flags['--private-out'])fs.writeFileSync(path.resolve(flags['--private-out']),JSON.stringify(privateResults,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(text);
 if(flags['--live']&&report.results.some(r=>!['evaluated','request_succeeded'].includes(r.status)||r.critical_pass===false))process.exitCode=2;
})().catch(()=>{console.error('Benchmark could not run. Check arguments, expected fields and PDF limits; no private document text or credentials were logged.');process.exitCode=1;});
