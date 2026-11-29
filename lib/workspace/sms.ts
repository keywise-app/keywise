import twilio from 'twilio';
import {requireLease} from './access';
export function normalizePhone(raw:unknown):string|null {
 if(typeof raw!=='string')return null;
 const digits=raw.replace(/\D/g,'');
 if(digits.length===10)return '+1'+digits;
 if(digits.length===11&&digits.startsWith('1'))return '+'+digits;
 return raw.startsWith('+')&&digits.length>=8&&digits.length<=15?'+'+digits:null;
}
export async function sendLeaseSms(db:any,user:{id:string},body:any) {
 if(typeof body.message!=='string'||!body.message.trim()||body.message.length>1600)throw new Response('Enter a message of up to 1,600 characters.',{status:400});
 if(typeof body.lease_id!=='string')throw new Response('Select a tenancy.',{status:400});
 if(body.to_role && !['tenant','landlord'].includes(body.to_role))throw new Response('Select a valid recipient role.',{status:400});
 const lease=await requireLease(db,user,body.lease_id,'write');
 const role=body.to_role || 'tenant';
 let recipient:string|null;
 if(role==='tenant') {
  if(lease.user_id!==user.id)throw new Response('Only the landlord can send this tenant message.',{status:403});
  if(!lease.sms_consent||lease.sms_opted_out_at)throw new Response('Tenant SMS consent is required and must not be revoked.',{status:403});
  recipient=normalizePhone(lease.phone);
 }else{
  if(lease.user_id===user.id)throw new Response('Use the tenant recipient for landlord messages.',{status:403});
  const {data:owner,error}=await db.from('profiles').select('phone').eq('id',lease.user_id).maybeSingle();
  if(error)throw new Response('Unable to load the recipient.',{status:503});
  recipient=normalizePhone(owner?.phone);
 }
 if(!recipient)throw new Response('Add a valid recipient phone number to the tenancy record.',{status:409});
 if(body.to && normalizePhone(body.to)!==recipient)throw new Response('Recipient does not match the stored tenancy.',{status:403});
 if(!process.env.TWILIO_ACCOUNT_SID||!process.env.TWILIO_AUTH_TOKEN||!process.env.TWILIO_PHONE_NUMBER)throw new Response('SMS is temporarily unavailable.',{status:503});
 const result=await twilio(process.env.TWILIO_ACCOUNT_SID,process.env.TWILIO_AUTH_TOKEN).messages.create({body:body.message.trim(),from:process.env.TWILIO_PHONE_NUMBER,to:recipient});
 return {success:true,status:'provider_accepted',sid:result.sid,phone:recipient};
}
