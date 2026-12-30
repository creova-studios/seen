-- SEEN engagement analytics (creator stats). Events are append-only, written only through
-- record_engagement(), and readable in aggregate only by the story's author via my_story_stats().
-- Raw events are staff-only. Actor ids cascade away with the account (see delete_my_account).

create table public.engagement_events (
  id bigint generated always as identity primary key,
  story_id text not null references public.stories(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('open','chapter','finish')),
  created_at timestamptz not null default now()
);
create index engagement_story_idx on public.engagement_events (story_id, kind);
create index engagement_actor_idx on public.engagement_events (actor_id, created_at);
alter table public.engagement_events enable row level security;
-- Raw events are moderation evidence only; creators see aggregates via my_story_stats().
create policy engagement_staff_read on public.engagement_events for select to authenticated using (public.is_staff());
revoke all on public.engagement_events from anon, authenticated;
grant select on public.engagement_events to authenticated;

-- Clients never insert directly: the RPC validates the story is published, the kind is known,
-- and caps abuse per account per day.
create function public.record_engagement(p_story_id text, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_kind not in ('open','chapter','finish') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.stories where id = p_story_id and status = 'published') then
    raise exception 'story not available' using errcode = '22023';
  end if;
  if (select count(*) from public.engagement_events where actor_id = uid and created_at > now() - interval '24 hours') >= 2000 then
    raise exception 'daily event limit reached' using errcode = '54000';
  end if;
  insert into public.engagement_events (story_id, actor_id, kind) values (p_story_id, uid, p_kind);
end $$;
revoke execute on function public.record_engagement(text, text) from public, anon;
grant execute on function public.record_engagement(text, text) to authenticated;

-- Aggregate stats for stories the caller authored. Returns counts only — never reader identities.
create function public.my_story_stats() returns table(story_id text, opens bigint, chapters bigint, finishes bigint, readers bigint)
language sql stable security definer set search_path = public as $$
  select e.story_id,
         count(*) filter (where e.kind = 'open') as opens,
         count(*) filter (where e.kind = 'chapter') as chapters,
         count(*) filter (where e.kind = 'finish') as finishes,
         count(distinct e.actor_id) as readers
    from public.engagement_events e
    join public.stories s on s.id = e.story_id
   where s.author_id = auth.uid()
   group by e.story_id
$$;
revoke execute on function public.my_story_stats() from public, anon;
grant execute on function public.my_story_stats() to authenticated;
