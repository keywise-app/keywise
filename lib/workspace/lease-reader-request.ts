import {leaseReaderSystem} from './lease-reader';
import {extractionKeys} from './extraction';
export const productionLeaseModel='claude-sonnet-4-6';
export function leaseReaderRequest(buffer:Buffer,fileType:string,model=productionLeaseModel){
 return {model,max_tokens:6000,system:leaseReaderSystem,messages:[{role:'user',content:[{type:fileType==='application/pdf'?'document':'image',source:{type:'base64',media_type:fileType,data:buffer.toString('base64')}},{type:'text',text:`Extract these fields: ${extractionKeys.join(', ')}. Dates YYYY-MM-DD; money in dollars; frequency monthly/weekly/bi-weekly. Missing fields null. Also return tenant_contacts as an array of tenant-only {name,email,phone,quote,page}. Preserve both tenants and their contacts without choosing an arbitrary primary recipient. An amendment does not silently replace conflicting original terms.`}]}]};
}
