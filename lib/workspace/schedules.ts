/** Suggest a future monthly date; the owner still reviews and approves it. */
export function nextMonthlyDue(today:string,lastDue:string|null,paymentDay:unknown,startDate?:string|null){
 const day=Number(paymentDay);
 const anchor=Number.isInteger(day)&&day>=1&&day<=31?day:lastDue?Number(lastDue.slice(8,10)):1;
 let month=new Date(`${lastDue&&lastDue>=today?lastDue:today}T00:00:00Z`);
 month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+(lastDue&&lastDue>=today?1:0),1));
 const floor=startDate&&startDate>today?startDate:today;
 // A future start date may be years away; bound work without iterating each month.
 if(month.toISOString().slice(0,7)<floor.slice(0,7))month=new Date(`${floor.slice(0,7)}-01T00:00:00Z`);
 for(let i=0;i<2;i++){
  const last=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
  const due=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth(),Math.min(anchor,last))).toISOString().slice(0,10);
  if(due>=floor)return due;
  month.setUTCMonth(month.getUTCMonth()+1);
 }
 throw new Error('Unable to suggest a due date.');
}
