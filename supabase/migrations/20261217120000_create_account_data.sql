-- What a signed-in person keeps: journal entries, check-ins, breathing
-- sessions and practice ticks. Each row belongs to one account, only that
-- account can touch it, and it goes when the account does.
--
-- Ids come from the device that made the row, so they're only unique within
-- an account: every primary key starts with user_id (which also indexes the
-- row-level security checks below).

-- The quote is copied in, not referenced: an entry keeps its quote even if
-- that quote is later removed from the collection.
create table public.journal_entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  quote_id text not null check (char_length(quote_id) <= 64),
  quote_text text not null check (char_length(quote_text) <= 1000),
  quote_form text not null check (quote_form in ('prose', 'verse')),
  quote_author text not null check (char_length(quote_author) <= 200),
  quote_work text check (char_length(quote_work) <= 500),
  text text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null,
  updated_at timestamptz,
  primary key (user_id, id)
);

create table public.checkins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 64),
  at timestamptz not null,
  day date not null,
  level text not null check (level in ('great', 'good', 'okay', 'low', 'rough')),
  reasons text[] not null default '{}' check (cardinality(reasons) <= 10),
  mood text check (mood in ('anxiety', 'burnout', 'overwhelm', 'sadness')),
  intensity text check (intensity in ('mild', 'moderate', 'strong')),
  primary key (user_id, id)
);

comment on column public.checkins.day is 'The calendar day where the person was, not the UTC day.';

create table public.breath_sessions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null,
  primary key (user_id, at)
);

create table public.practice_ticks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week text not null check (week ~ '^\d{4}-W\d{2}$'),
  day smallint not null check (day between 0 and 6),
  primary key (user_id, week, day)
);

comment on column public.practice_ticks.day is '0 = Monday … 6 = Sunday.';

alter table public.journal_entries enable row level security;
alter table public.checkins enable row level security;
alter table public.breath_sessions enable row level security;
alter table public.practice_ticks enable row level security;

create policy "own journal entries" on public.journal_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own checkins" on public.checkins for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own breath sessions" on public.breath_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own practice ticks" on public.practice_ticks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- The project's defaults grant everything to everyone; signed-out visitors
-- have no business with these tables at all.
revoke all on public.journal_entries, public.checkins, public.breath_sessions, public.practice_ticks
  from anon, authenticated;
grant select, insert, update, delete
  on public.journal_entries, public.checkins, public.breath_sessions, public.practice_ticks
  to authenticated;

-- Deleting your own account. Removing a row from auth.users needs elevated
-- rights, so that part sits in a schema the API doesn't expose and can only
-- ever delete the caller; the public function is just the way in.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.delete_current_user() returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

create function public.delete_account() returns void
  language sql security invoker set search_path = ''
as $$ select private.delete_current_user(); $$;

revoke execute on function private.delete_current_user(), public.delete_account() from public, anon;
grant execute on function private.delete_current_user(), public.delete_account() to authenticated;
