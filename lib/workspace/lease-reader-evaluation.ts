const normalized=(value:any)=>String(value??'').toLowerCase().replace(/[.,]/g,'').replace(/\s+/g,' ').trim();
export function evaluateLease(actual:any,expected:any){
 if(!expected?.fields||typeof expected.fields!=='object'||Array.isArray(expected.fields)||!Object.keys(expected.fields).length)throw new Error('Provide visually reviewed expected fields.');
 const keys=Object.keys(expected.fields);
 if(expected.critical!==undefined&&(!Array.isArray(expected.critical)||!expected.critical.length||expected.critical.some((k:any)=>typeof k!=='string'||!keys.includes(k))))throw new Error('Critical fields must be named in expected fields.');
 for(const want of Object.values(expected.fields) as any[]){
  if(want?.names&&(!Array.isArray(want.names)||!want.names.length||want.names.some((n:any)=>typeof n!=='string'||!n.trim())))throw new Error('Provide complete reviewed tenant names.');
  if(want?.contains&&(!Array.isArray(want.contains)||!want.contains.length||want.contains.some((n:any)=>typeof n!=='string'||!n.trim())))throw new Error('Provide reviewed address fragments.');
 }
 const fields=Object.entries(expected.fields).map(([key,want]:[string,any])=>{
  const got=actual[key];let correct=false;
  if(want?.names){
   const names=String(got??'').split(/[,;&]|\s+and\s+/i).map(normalized).filter(Boolean);
   correct=JSON.stringify([...new Set(names)].sort())===JSON.stringify([...new Set(want.names.map(normalized))].sort());
  }else if(want?.contains){
   const text=' '+normalized(got)+' ';
   correct=want.contains.every((s:string)=>text.includes(' '+normalized(s)+' '))&&(want.not_contains||[]).every((s:string)=>!text.includes(' '+normalized(s)+' '));
  }else if(typeof want==='number')correct=got!==''&&got!==null&&got!==undefined&&Number.isFinite(Number(got))&&Number(got)===want;
  else correct=normalized(got)===normalized(want);
  if(actual.fields?.[key]?.status==='conflict')correct=false;
  return {field:key,correct,status:actual.fields?.[key]?.status==='conflict'?'conflict':got===''||got===null||got===undefined?'missing':correct?'correct':'mismatch',critical:(expected.critical||Object.keys(expected.fields)).includes(key)};
 });
 if(Array.isArray(expected.tenant_emails)){
  const emails=(actual.tenant_contacts||[]).map((c:any)=>normalized(c.email)).filter(Boolean);
  fields.push({field:'tenant_contacts',correct:JSON.stringify([...new Set(emails)].sort())===JSON.stringify([...new Set(expected.tenant_emails.map(normalized))].sort()),status:'contact_comparison',critical:true});
 }
 const passed=fields.filter(f=>f.correct).length;
 return {checked_fields:fields.length,correct_fields:passed,accuracy:passed/fields.length,critical_pass:fields.filter(f=>f.critical).every(f=>f.correct),fields};
}
