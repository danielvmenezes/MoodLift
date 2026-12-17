-- A random batch of quotes tagged as helping one mood, skipping quotes the
-- viewer has just seen. Separate from random_quotes rather than a new
-- argument on it: two overloads with defaults are ambiguous to the API.
create function public.random_quotes_for_mood(mood text, n int default 20, exclude bigint[] default '{}')
returns setof public.quotes
language sql
stable
security invoker
set search_path = ''
as $$
  select q.*
  from public.quotes q
  join public.quote_moods qm on qm.quote_id = q.id
  join public.moods m on m.id = qm.mood_id
  where m.slug = random_quotes_for_mood.mood
    and q.id <> all (exclude)
  order by random()
  limit least(greatest(n, 1), 50);
$$;

revoke execute on function public.random_quotes_for_mood(text, int, bigint[]) from public;
grant execute on function public.random_quotes_for_mood(text, int, bigint[]) to anon, authenticated;
