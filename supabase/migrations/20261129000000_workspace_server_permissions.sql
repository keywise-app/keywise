begin;
-- Supabase default privileges can grant browser roles explicitly, even after
-- REVOKE FROM PUBLIC. These SECURITY DEFINER workspace routines trust actor IDs
-- supplied by authenticated server handlers and must not be client RPCs.
do $$
declare routine record;
begin
 for routine in
  select format('%I.%I(%s)',n.nspname,p.proname,oidvectortypes(p.proargtypes)) as signature
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prosecdef and p.prokind='f' and left(p.proname,10)='workspace_'
 loop
  execute format('revoke all on function %s from public, anon, authenticated',routine.signature);
  execute format('grant execute on function %s to service_role',routine.signature);
 end loop;
end $$;
notify pgrst, 'reload schema';
commit;
