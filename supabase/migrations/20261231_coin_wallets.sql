create table if not exists public.coin_wallets (
  user_id text primary key,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
alter table public.coin_wallets enable row level security;

create or replace function public._coin_wallet_authorized(p_user_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.role() = 'service_role', false)
      or coalesce(auth.uid()::text = p_user_id, false)
      or exists (select 1 from public.user_profiles where id::text = p_user_id and platform = 'TOSS');
$$;

create or replace function public.sync_coin_wallet(p_user_id text, p_local_balance integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v_balance integer;
begin
  if not public._coin_wallet_authorized(p_user_id) then raise exception 'unauthorized'; end if;
  insert into public.coin_wallets (user_id, balance)
  values (p_user_id, greatest(coalesce(p_local_balance, 0), 0))
  on conflict (user_id) do nothing;
  select balance into v_balance from public.coin_wallets where user_id = p_user_id;
  return v_balance;
end $$;

create or replace function public.apply_coin_delta(p_user_id text, p_delta integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v_balance integer;
begin
  if not public._coin_wallet_authorized(p_user_id) then raise exception 'unauthorized'; end if;
  insert into public.coin_wallets (user_id, balance)
  values (p_user_id, greatest(coalesce(p_delta, 0), 0))
  on conflict (user_id) do update
    set balance = greatest(public.coin_wallets.balance + coalesce(p_delta, 0), 0),
        updated_at = now()
  returning balance into v_balance;
  return v_balance;
end $$;

grant execute on function public.sync_coin_wallet(text, integer) to anon, authenticated;
grant execute on function public.apply_coin_delta(text, integer) to anon, authenticated;
