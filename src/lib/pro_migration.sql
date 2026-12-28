  -- ═══════════════════════════════════════════════════════════════════
  -- LNbook Pro: who has paid, and until when
  -- Run this once in: Supabase Dashboard → SQL Editor → New Query
  --
  -- After this, nothing changes for anyone: everything stays free until you
  -- start selling. Commands for later (run them one at a time):
  --
  --   Try it yourself first, with Razorpay's test keys. Only this account
  --   sees the locks and can pay:
  --     update public.pro_switch set tester_email = 'you@example.com';
  --
  --   Start selling to everyone. ONLY with Razorpay's live keys in Vercel, or
  --   people can "pay" with a test card. Accounts made before this moment keep
  --   everything for free, as the website promises:
  --     update public.pro_switch set on_sale_since = now(), tester_email = null;
  --
  --   Give someone Pro without paying (or change the date):
  --     insert into public.pro_access (user_id, pro_until)
  --     select id, now() + interval '1 year' from auth.users where email = 'friend@example.com'
  --     on conflict (user_id) do update set pro_until = excluded.pro_until;
  -- ═══════════════════════════════════════════════════════════════════
  
  create table if not exists public.pro_switch (
    only_row      boolean     primary key default true check (only_row),
    on_sale_since timestamptz,
    tester_email  text
  );
  insert into public.pro_switch default values on conflict do nothing;
  
  create table if not exists public.pro_access (
    user_id   uuid        primary key references auth.users on delete cascade,
    pro_until timestamptz not null
  );
  
  -- One row for each time someone pressed "Pay". Stays when the account is
  -- deleted, without saying whose it was: you need it for your accounts.
  create table if not exists public.pro_payments (
    order_id   text        primary key,
    user_id    uuid        references auth.users on delete set null,
    plan       text        not null check (plan in ('month', 'year')),
    amount     integer     not null, -- in paise
    payment_id text        unique,
    paid_at    timestamptz,
    created_at timestamptz not null default now()
  );
  create index if not exists pro_payments_user on public.pro_payments (user_id);
  
  alter table public.pro_switch   enable row level security;
  alter table public.pro_access   enable row level security;
  alter table public.pro_payments enable row level security;
  
  -- People can see their own payments and change nothing. The rest is only for the server.
  revoke all on public.pro_switch, public.pro_access, public.pro_payments from anon, authenticated;
  grant select on public.pro_payments to authenticated;
  grant select, insert on public.pro_payments to service_role;
  drop policy if exists "pro_payments: select own" on public.pro_payments;
  create policy "pro_payments: select own" on public.pro_payments
    for select to authenticated using (auth.uid() = user_id);
  
  -- What the app asks: is Pro being sold to me, was I here before that, and what have I paid for?
  create or replace function public.my_pro()
  returns json
  language sql
  stable
  security definer
  set search_path = ''
  as $$
    select json_build_object(
      'on_sale', coalesce(s.on_sale_since <= now(), false) or t.is_tester,
      'early',   coalesce(u.created_at < s.on_sale_since, false) and not t.is_tester,
      'until',   (select a.pro_until from public.pro_access a where a.user_id = u.id)
    )
    from auth.users u
    cross join public.pro_switch s
    cross join lateral (select coalesce(lower(u.email) = lower(s.tester_email), false) as is_tester) t
    where u.id = auth.uid();
  $$;
  revoke all on function public.my_pro() from public, anon;
  grant execute on function public.my_pro() to authenticated;
  
  -- Called by the server once Razorpay says the money has come. The page and
  -- Razorpay's own message both lead here, so a second call changes nothing.
  create or replace function public.confirm_pro_payment(p_order text, p_payment text, p_amount integer)
  returns timestamptz
  language plpgsql
  security definer
  set search_path = ''
  as $$
  declare
    pay      public.pro_payments;
    extra    interval;
    finishes timestamptz;
  begin
    select * into pay from public.pro_payments where order_id = p_order for update;
    if not found then raise exception 'Unknown order'; end if;
    if pay.amount <> p_amount then raise exception 'Wrong amount'; end if;
  
    if pay.paid_at is null then
      update public.pro_payments set payment_id = p_payment, paid_at = now() where order_id = p_order;
      if pay.user_id is not null then
        extra := case pay.plan when 'year' then interval '1 year' else interval '1 month' end;
        -- Paying early adds to the time that is left
        insert into public.pro_access as a (user_id, pro_until) values (pay.user_id, now() + extra)
        on conflict (user_id) do update set pro_until = greatest(a.pro_until, now()) + extra;
      end if;
    end if;
  
    select pro_until into finishes from public.pro_access where user_id = pay.user_id;
    return finishes;
  end;
  $$;
  revoke all on function public.confirm_pro_payment(text, text, integer) from public, anon, authenticated;
  grant execute on function public.confirm_pro_payment(text, text, integer) to service_role;
