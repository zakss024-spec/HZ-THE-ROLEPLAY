-- Karier berjenjang: pengalaman (XP) dan gaji ditentukan server. Pangkat dihitung dari XP.
create table public.hz_careers (
  user_id uuid not null references auth.users(id) on delete cascade,
  career text not null check (career in ('polisi', 'tentara', 'medis')),
  xp integer not null default 0 check (xp >= 0),
  last_task_at timestamptz,
  primary key (user_id, career)
);
alter table public.hz_careers enable row level security;
create policy "read own career" on public.hz_careers for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.hz_careers from anon, authenticated;

create function public.hz_career_task(p_career text, p_task text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  training boolean := p_task in ('latihan', 'tembak');
  gain integer; pay integer; current_xp integer; balance bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_career is null or p_career not in ('polisi', 'tentara', 'medis') then raise exception 'unknown career'; end if;
  if not coalesce(
       p_task = 'latihan'
    or (p_task = 'tembak' and p_career in ('polisi', 'tentara'))
    or (p_task in ('patroli', 'tangkap') and p_career = 'polisi')
    or (p_task in ('jaga', 'ops') and p_career = 'tentara')
    or (p_task = 'tolong' and p_career = 'medis'), false) then raise exception 'unknown task'; end if;

  select case p_task when 'latihan' then 50 when 'tembak' then 50 when 'patroli' then 30 when 'tangkap' then 60
                     when 'jaga' then 30 when 'ops' then 70 else 40 end,
         case p_task when 'patroli' then 8000 when 'tangkap' then 15000 when 'jaga' then 7000
                     when 'ops' then 18000 when 'tolong' then 10000 else 0 end
    into gain, pay;

  insert into public.hz_careers (user_id, career) values (uid, p_career) on conflict do nothing;
  -- Jeda antar tugas, dihitung untuk semua karier sekaligus.
  perform 1 from public.hz_careers where user_id = uid for update;
  if exists (select 1 from public.hz_careers where user_id = uid and last_task_at > now() - interval '20 seconds') then
    raise exception 'too soon';
  end if;
  select xp into current_xp from public.hz_careers where user_id = uid and career = p_career;
  if training and current_xp >= 100 then gain := 10; end if;          -- latihan ulang setelah lulus
  if not training and current_xp < 100 then raise exception 'not trained'; end if;

  update public.hz_careers set xp = xp + gain, last_task_at = now()
   where user_id = uid and career = p_career returning xp into current_xp;
  insert into public.hz_players (user_id, money) values (uid, pay)
  on conflict (user_id) do update set money = public.hz_players.money + excluded.money
  returning money into balance;
  return json_build_object('xp', current_xp, 'gain', gain, 'pay', pay, 'money', balance);
end $$;

revoke execute on function public.hz_career_task(text, text) from public, anon;
grant execute on function public.hz_career_task(text, text) to authenticated;
