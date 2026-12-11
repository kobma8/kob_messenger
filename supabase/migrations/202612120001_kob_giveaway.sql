-- KOB Premium giveaway codes.
-- Public browser access is intentionally disabled. Edge Functions call these
-- SQL functions with the Supabase server-side secret key.

create table if not exists public.kob_accounts (
  account_id text primary key,
  claim_key_hash text not null,
  username text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint kob_accounts_account_id_format check (account_id ~ '^acc_[A-Za-z0-9_-]{8,100}$'),
  constraint kob_accounts_claim_hash_format check (claim_key_hash ~ '^[a-f0-9]{64}$'),
  constraint kob_accounts_username_format check (username ~ '^@[a-z0-9_]{3,20}$')
);

create unique index if not exists kob_accounts_username_unique
  on public.kob_accounts (lower(username));

create table if not exists public.kob_giveaway_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  code_hint text not null,
  created_at timestamptz not null default now(),
  created_by text not null default '@kobma8',
  redeemed_by_account_id text references public.kob_accounts(account_id),
  redeemed_at timestamptz,
  constraint kob_giveaway_code_hash_format check (code_hash ~ '^[a-f0-9]{64}$')
);

create table if not exists public.kob_premium_grants (
  account_id text primary key references public.kob_accounts(account_id),
  source text not null default 'telegram_giveaway',
  granted_at timestamptz not null default now()
);

alter table public.kob_accounts enable row level security;
alter table public.kob_giveaway_codes enable row level security;
alter table public.kob_premium_grants enable row level security;

revoke all on public.kob_accounts from anon, authenticated;
revoke all on public.kob_giveaway_codes from anon, authenticated;
revoke all on public.kob_premium_grants from anon, authenticated;

grant all on public.kob_accounts to service_role;
grant all on public.kob_giveaway_codes to service_role;
grant all on public.kob_premium_grants to service_role;

create or replace function public.register_kob_giveaway_account(
  p_account_id text,
  p_username text,
  p_claim_key_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_saved_hash text;
  v_premium boolean;
begin
  if p_account_id is null or p_account_id !~ '^acc_[A-Za-z0-9_-]{8,100}$'
     or p_username is null or p_username !~ '^@[a-z0-9_]{3,20}$'
     or p_claim_key_hash is null or p_claim_key_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_account_data');
  end if;

  begin
    insert into public.kob_accounts(account_id, claim_key_hash, username)
    values (p_account_id, p_claim_key_hash, p_username)
    on conflict (account_id) do nothing;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'username_already_registered');
  end;

  select claim_key_hash into v_saved_hash
    from public.kob_accounts
   where account_id = p_account_id
   for update;

  if v_saved_hash is distinct from p_claim_key_hash then
    return jsonb_build_object('ok', false, 'error', 'account_key_mismatch');
  end if;

  begin
    update public.kob_accounts
       set username = p_username, updated_at = now()
     where account_id = p_account_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'username_already_registered');
  end;

  select exists(
    select 1 from public.kob_premium_grants where account_id = p_account_id
  ) into v_premium;

  return jsonb_build_object('ok', true, 'premium', v_premium);
end;
$$;

create or replace function public.redeem_kob_giveaway_code(
  p_code_hash text,
  p_account_id text,
  p_username text,
  p_claim_key_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code_id uuid;
  v_saved_hash text;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$'
     or p_account_id is null or p_account_id !~ '^acc_[A-Za-z0-9_-]{8,100}$'
     or p_username is null or p_username !~ '^@[a-z0-9_]{3,20}$'
     or p_claim_key_hash is null or p_claim_key_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_request');
  end if;

  -- Lock a free code row. Concurrent claims serialize here: only one wins.
  select id into v_code_id
    from public.kob_giveaway_codes
   where code_hash = p_code_hash and redeemed_at is null
   for update;

  if v_code_id is null then
    return jsonb_build_object('ok', false, 'error', 'code_invalid_or_used');
  end if;

  begin
    insert into public.kob_accounts(account_id, claim_key_hash, username)
    values (p_account_id, p_claim_key_hash, p_username)
    on conflict (account_id) do nothing;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'username_already_registered');
  end;

  select claim_key_hash into v_saved_hash
    from public.kob_accounts
   where account_id = p_account_id
   for update;

  if v_saved_hash is distinct from p_claim_key_hash then
    return jsonb_build_object('ok', false, 'error', 'account_key_mismatch');
  end if;

  begin
    update public.kob_accounts
       set username = p_username, updated_at = now()
     where account_id = p_account_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'username_already_registered');
  end;

  if exists(select 1 from public.kob_premium_grants where account_id = p_account_id) then
    return jsonb_build_object('ok', false, 'error', 'account_already_premium');
  end if;

  update public.kob_giveaway_codes
     set redeemed_by_account_id = p_account_id, redeemed_at = now()
   where id = v_code_id and redeemed_at is null;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'code_invalid_or_used');
  end if;

  insert into public.kob_premium_grants(account_id, source)
  values (p_account_id, 'telegram_giveaway')
  on conflict (account_id) do nothing;

  return jsonb_build_object('ok', true, 'status', 'redeemed', 'premium', true);
end;
$$;

create or replace function public.get_kob_premium_usernames(p_usernames text[])
returns table(username text)
language sql
security definer
set search_path = public
as $$
  select lower(a.username)
    from public.kob_accounts a
    join public.kob_premium_grants g on g.account_id = a.account_id
   where lower(a.username) = any(coalesce(p_usernames, array[]::text[]));
$$;

revoke all on function public.register_kob_giveaway_account(text, text, text) from public, anon, authenticated;
revoke all on function public.redeem_kob_giveaway_code(text, text, text, text) from public, anon, authenticated;
revoke all on function public.get_kob_premium_usernames(text[]) from public, anon, authenticated;

grant execute on function public.register_kob_giveaway_account(text, text, text) to service_role;
grant execute on function public.redeem_kob_giveaway_code(text, text, text, text) to service_role;
grant execute on function public.get_kob_premium_usernames(text[]) to service_role;
