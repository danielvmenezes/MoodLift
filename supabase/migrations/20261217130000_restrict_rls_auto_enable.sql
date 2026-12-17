-- The helper that turns on row level security for new tables runs with its
-- owner's rights. Only its event trigger needs it, so nobody else may call it.
-- It is created by Supabase's dashboard, so a fresh database may not have it.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
