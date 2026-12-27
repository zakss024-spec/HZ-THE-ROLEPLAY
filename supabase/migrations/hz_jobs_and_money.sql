-- Sudah diterapkan ke project Supabase. Disimpan di sini sebagai catatan.
create table public.hz_players (
  user_id uuid primary key references auth.users(id) on delete cascade,
  money bigint not null default 0 check (money >= 0),
  job_kind text,
  job_reward integer,
  job_ready_at timestamptz
);
alter table public.hz_players enable row level security;
create policy "read own wallet" on public.hz_players for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.hz_players from anon, authenticated;

create function public.hz_start_job(p_kind text, p_distance integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  dist integer := least(greatest(coalesce(p_distance, 0), 30), 300);
  reward integer;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_kind is null or p_kind not in ('ojek', 'kurir') then raise exception 'unknown job'; end if;
  reward := (case p_kind when 'ojek' then 8000 else 5000 end) + dist * 50;
  insert into public.hz_players (user_id, job_kind, job_reward, job_ready_at)
  values (uid, p_kind, reward, now() + make_interval(secs => greatest(8, dist / 25.0)))
  on conflict (user_id) do update
    set job_kind = excluded.job_kind, job_reward = excluded.job_reward, job_ready_at = excluded.job_ready_at;
  return reward;
end $$;

create function public.hz_finish_job() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  balance bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  update public.hz_players
     set money = money + job_reward, job_kind = null, job_reward = null, job_ready_at = null
   where user_id = uid and job_reward is not null and now() >= job_ready_at
  returning money into balance;
  if balance is null then raise exception 'job not ready'; end if;
  return balance;
end $$;

revoke execute on function public.hz_start_job(text, integer), public.hz_finish_job() from public, anon;
grant execute on function public.hz_start_job(text, integer), public.hz_finish_job() to authenticated;
