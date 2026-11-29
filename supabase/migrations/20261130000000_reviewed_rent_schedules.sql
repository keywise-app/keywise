begin;
create table public.workspace_rent_schedule_approvals (
 id uuid primary key,
 user_id uuid not null references auth.users(id),
 lease_id uuid not null references public.leases(id),
 request jsonb not null,
 digest text not null,
 result jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.workspace_rent_schedule_approvals enable row level security;
create index if not exists workspace_rent_schedule_dates on public.payments(lease_id,due_date);

-- Serialize new rent dates across the reviewed flow, renewals and legacy writers.
-- Existing duplicate history is left intact for review rather than rewritten.
create function public.workspace_guard_rent_date() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.lease_id is null or coalesce(new.type,'rent') not in ('rent','Monthly Rent','monthly_rent') or coalesce(new.status,'pending') in ('void','voided','cancelled','canceled','refunded') then return new;end if;
 if TG_OP='UPDATE' and (new.due_date,new.lease_id,new.type) is not distinct from (old.due_date,old.lease_id,old.type) and coalesce(old.status,'pending') not in ('void','voided','cancelled','canceled','refunded') then return new;end if;
 perform 1 from leases where id=new.lease_id and user_id=new.user_id for update;
 if not found then raise exception 'Rent must belong to the tenancy owner';end if;
 if exists(select 1 from payments p where p.lease_id=new.lease_id and p.due_date=new.due_date and p.id<>new.id and coalesce(p.type,'rent') in ('rent','Monthly Rent','monthly_rent') and coalesce(p.status,'pending') not in ('void','voided','cancelled','canceled','refunded')) then raise exception 'A rent charge already exists for this date';end if;
 return new;
end $$;
create trigger workspace_unique_new_rent_date before insert or update of due_date,lease_id,type,status on public.payments for each row execute function public.workspace_guard_rent_date();

create function public.workspace_review_rent_schedule(p_id uuid,p_actor uuid,p_lease uuid,p_first date,p_count integer,p_reminder boolean,p_digest text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare l public.leases;a public.workspace_rent_schedule_approvals;u public.properties;
 request jsonb;plan jsonb='[]';snapshot jsonb;token text;result jsonb;e jsonb;p public.payments;
 d date;m date;last_day integer;rent_cents bigint;created integer=0;kept integer=0;today date;remind_on date;task_id uuid;
begin
 if p_id is null or p_actor is null or p_lease is null or p_first is null or p_count is null or p_count<1 or p_count>12 or p_reminder is null then raise exception 'Review the first due date and 1–12 month horizon';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,12));
 select * into l from leases where id=p_lease and user_id=p_actor for update;
 if l.id is null then raise exception 'Tenancy not found';end if;
 request=jsonb_build_object('lease_id',p_lease,'first_due',p_first,'count',p_count,'reminder',p_reminder);
 select * into a from workspace_rent_schedule_approvals where id=p_id;
 if a.id is not null then
  if a.user_id<>p_actor or a.lease_id<>p_lease or a.request<>request or a.digest is distinct from p_digest then raise exception 'Approval changed';end if;
  return a.result;
 end if;
 select * into u from properties where id=l.property_id and user_id=p_actor;
 today=(now() at time zone coalesce(nullif(u.timezone,''),'UTC'))::date;
 if coalesce(l.archived,false) or coalesce(l.status,'') in ('archived','ended','terminated','inactive') or l.lifecycle_state is null or l.lifecycle_state not in ('active_fixed','month_to_month','future') then raise exception 'Confirm an active tenancy before scheduling rent';end if;
 if l.lifecycle_state='active_fixed' and (l.end_date is null or l.end_date<today) then raise exception 'Review the fixed term before scheduling rent';end if;
 if l.rent is null or l.rent<=0 or l.rent*100<>round(l.rent*100) or l.rent>1000000 then raise exception 'Review the current monthly rent';end if;
 rent_cents=round(l.rent*100);
 if p_first<today or (l.start_date is not null and p_first<l.start_date) then raise exception 'Use a current or future due date within the tenancy';end if;
 for i in 0..p_count-1 loop
  m=(date_trunc('month',p_first)+make_interval(months=>i))::date;
  last_day=extract(day from (m+interval '1 month - 1 day'))::integer;
  d=m+least(extract(day from p_first)::integer,last_day)-1;
  if l.lifecycle_state<>'month_to_month' and l.end_date is not null and d>l.end_date then exit;end if;
  select * into p from payments where lease_id=l.id and date_trunc('month',due_date)=date_trunc('month',d) and coalesce(type,'rent') in ('rent','Monthly Rent','monthly_rent') and coalesce(status,'pending') not in ('void','voided','cancelled','canceled','refunded') order by id limit 1;
  if p.id is not null and (p.user_id<>p_actor or p.due_date<>d or round(p.amount*100) is distinct from rent_cents or (select count(*) from payments where lease_id=l.id and date_trunc('month',due_date)=date_trunc('month',d) and coalesce(type,'rent') in ('rent','Monthly Rent','monthly_rent') and coalesce(status,'pending') not in ('void','voided','cancelled','canceled','refunded'))>1) then raise exception 'Existing rent in this month differs; review the ledger before extending';end if;
  plan=plan||jsonb_build_array(jsonb_build_object('due_date',d,'amount_cents',rent_cents,'action',case when p.id is null then 'create' else 'keep' end,'payment_id',p.id));
 end loop;
 if jsonb_array_length(plan)=0 then raise exception 'No due dates fall within the confirmed tenancy';end if;
 d=(plan->-1->>'due_date')::date;
 if exists(select 1 from workspace_renewals r where r.lease_id=l.id and r.state='executed' and (r.plan->>'effective_date')::date<=d) then raise exception 'An executed renewal changes upcoming terms; review its schedule first';end if;
 -- Include recorded activity in approval identity. Never overwrite existing charges.
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into snapshot from (select recorded.id,recorded.amount,recorded.status,recorded.received_cents,recorded.paid_date,recorded.due_date from payments recorded where recorded.lease_id=l.id and recorded.due_date between date_trunc('month',p_first)::date and (date_trunc('month',d)+interval '1 month - 1 day')::date) x;
 if p_reminder then remind_on=greatest(today,d-30);end if;
 token=md5(jsonb_build_object('request',request,'lease',to_jsonb(l),'charges',plan,'activity',snapshot,'reminder_on',remind_on)::text);
 result=jsonb_build_object('id',p_id,'digest',token,'lease_id',l.id,'tenant_name',l.tenant_name,'property',l.property,'charges',plan,'reminder_on',remind_on,'committed',false);
 if p_digest is null then return result;end if;
 if p_digest<>token then raise exception 'Terms or ledger changed; preview the schedule again';end if;
 for e in select * from jsonb_array_elements(plan) loop
  if e->>'action'='create' then
   insert into payments(id,user_id,lease_id,property_id,property,tenant_name,amount,due_date,status,type,description)
   values(gen_random_uuid(),p_actor,l.id,l.property_id,l.property,l.tenant_name,rent_cents::numeric/100,(e->>'due_date')::date,'pending','rent','Reviewed rent schedule');created=created+1;
  else kept=kept+1;end if;
 end loop;
 if p_reminder then
  task_id=gen_random_uuid();
  insert into workspace_tasks(id,user_id,property_id,title,due_date) values(task_id,p_actor,l.property_id,left('Review rent schedule · '||coalesce(l.tenant_name,l.property,'Rental'),300),remind_on);
 end if;
 result=result||jsonb_build_object('committed',true,'created',created,'kept',kept,'reminder_task_id',task_id);
 insert into workspace_rent_schedule_approvals(id,user_id,lease_id,request,digest,result) values(p_id,p_actor,l.id,request,token,result);
 return result;
end $$;
revoke all on function public.workspace_review_rent_schedule(uuid,uuid,uuid,date,integer,boolean,text) from public,anon,authenticated;
grant execute on function public.workspace_review_rent_schedule(uuid,uuid,uuid,date,integer,boolean,text) to service_role;
notify pgrst,'reload schema';
commit;
