-- Jajan di warung: harga ditentukan server, uang hanya bisa berkurang lewat fungsi ini.
create function public.hz_buy(p_item text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  price integer := case p_item when 'es_teh' then 3000 when 'kopi' then 4000 when 'gorengan' then 2000 when 'nasi_goreng' then 15000 end;
  balance bigint;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if price is null then raise exception 'unknown item'; end if;
  update public.hz_players set money = money - price
   where user_id = uid and money >= price
  returning money into balance;
  if balance is null then raise exception 'not enough money'; end if;
  return balance;
end $$;

revoke execute on function public.hz_buy(text) from public, anon;
grant execute on function public.hz_buy(text) to authenticated;
