-- Chandni Jewellers: production schema for Supabase PostgreSQL.
-- The journal is append-only and double-entry. Clients can read; every journal
-- write goes through post_transaction(), which runs in one database transaction.

create type app_role     as enum ('owner', 'brother');
create type entry_side   as enum ('debit', 'credit');
create type entry_unit   as enum ('INR', 'gold', 'silver', 'alloy', 'copper', 'other');

create table profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null, role app_role not null, enabled boolean not null default true,
  permissions text[] not null default '{}'
);
create unique index one_user_per_role on profiles (role); -- exactly two people can ever have access

create table parties (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('customer', 'karigar')),
  code text not null unique, name text not null, mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  address text not null default '', notes text not null default '', work_type text, rules jsonb,
  opened_on date not null default current_date, active boolean not null default true,
  created_at timestamptz not null default now(), unique (kind, mobile)
);
create table orders (
  id uuid primary key default gen_random_uuid(), number text not null unique, customer_id uuid not null references parties,
  order_date date not null, expected_delivery date not null check (expected_delivery >= order_date),
  status text not null default 'New' check (status in ('New','Gold Pending','In Production','Ready','Delivered','Cancelled')),
  notes text not null default '', created_by uuid not null references profiles, created_at timestamptz not null default now()
);
create table order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references orders, category text not null, name text not null, description text not null default '',
  gross numeric(12,3) not null check (gross > 0), purity numeric(6,3) not null check (purity > 0 and purity <= 100),
  fine numeric(12,3) not null generated always as (round(gross * purity / 100, 3)) stored,
  making numeric(14,2) not null default 0 check (making >= 0), rate numeric(14,2) not null check (rate >= 0)
);
create table transactions (
  id uuid primary key default gen_random_uuid(), seq bigint generated always as identity unique, number text not null unique,
  type text not null, txn_date date not null, description text not null,
  customer_id uuid references parties, karigar_id uuid references parties, order_id uuid references orders, order_item_id uuid references order_items,
  issue_id uuid references transactions, reverses_id uuid unique references transactions, -- unique: an entry can be reversed only once
  gross numeric(12,3), purity numeric(6,3), fine numeric(12,3), fine_exact numeric, meta jsonb not null default '{}',
  request_key uuid not null, created_by uuid not null references profiles, created_at timestamptz not null default now(),
  unique (request_key, type), -- replaying a submission cannot post twice
  check (gross is null or fine = round(gross * purity / 100, 3))
);
create table postings (
  id bigint generated always as identity primary key, transaction_id uuid not null references transactions,
  account text not null, party_id uuid references parties, unit entry_unit not null, side entry_side not null,
  amount numeric(16,3) not null check (amount >= 0), gross numeric(12,3), purity numeric(6,3), form text check (form in ('raw','finished')), memo text
);
create index on postings (account, party_id, unit);
create index on postings (transaction_id);
create index on transactions (txn_date, seq);

create table audit_log (id bigint generated always as identity primary key, at timestamptz not null default now(), user_id uuid, action text not null, detail jsonb not null default '{}');
create table statements (
  id uuid primary key default gen_random_uuid(), number text not null unique, party_id uuid not null references parties, date_from date not null, date_to date not null check (date_to >= date_from),
  as_of_seq bigint not null, r2_key text, created_by uuid not null references profiles, created_at timestamptz not null default now()
);
create table settings (id boolean primary key default true check (id), data jsonb not null);

-- Balanced or rejected: checked when the database transaction commits.
create function assert_balanced() returns trigger language plpgsql as $$
begin
  if exists (select 1 from postings where transaction_id = new.transaction_id group by unit
             having sum(case side when 'debit' then amount else -amount end) <> 0)
  then raise exception 'Entry % is out of balance', new.transaction_id; end if;
  return null;
end $$;
create constraint trigger postings_balanced after insert on postings deferrable initially deferred for each row execute function assert_balanced();

create function forbid_change() returns trigger language plpgsql as $$
begin raise exception '% is append-only; post a reversal instead', tg_table_name; end $$;
create trigger transactions_immutable before update or delete on transactions for each row execute function forbid_change();
create trigger postings_immutable     before update or delete on postings     for each row execute function forbid_change();
create trigger audit_immutable        before update or delete on audit_log    for each row execute function forbid_change();

create function is_member() returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and enabled) $$;
create function has_permission(p text) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = auth.uid() and enabled and (role = 'owner' or p = any (permissions))) $$;

create function permission_for(t text) returns text language sql immutable as $$
  select case
    when t in ('order_booking','order_cancel') then 'orders'
    when t in ('gold_deposit','gold_delivery','gold_settlement') then 'customer_gold'
    when t in ('gold_issue','gold_return') then 'karigar_gold'
    when t = 'reconciliation' then 'reconcile'
    when t in ('customer_cash','karigar_cash') then 'cash'
    when t in ('stock_movement','stock_reconciliation') then 'stock'
    when t = 'reversal' then 'reverse'
    when t = 'opening' then 'parties' end $$;

-- The only way to write to the journal.
create function post_transaction(header jsonb, lines jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid; need text := permission_for(header->>'type');
begin
  if need is null then raise exception 'Unknown transaction type'; end if;
  if not has_permission(need) then raise exception 'Permission denied: %', need using errcode = '42501'; end if;
  if (header->>'txn_date')::date > (now() at time zone 'Asia/Kolkata')::date then raise exception 'Date cannot be in the future'; end if;
  perform pg_advisory_xact_lock(hashtext('chandni-journal')); -- one writer at a time, so stock checks cannot race
  insert into transactions (number, type, txn_date, description, customer_id, karigar_id, order_id, order_item_id, issue_id, reverses_id, gross, purity, fine, fine_exact, meta, request_key, created_by)
  values (header->>'number', header->>'type', (header->>'txn_date')::date, header->>'description', (header->>'customer_id')::uuid, (header->>'karigar_id')::uuid, (header->>'order_id')::uuid,
          (header->>'order_item_id')::uuid, (header->>'issue_id')::uuid, (header->>'reverses_id')::uuid, (header->>'gross')::numeric, (header->>'purity')::numeric, (header->>'fine')::numeric,
          (header->>'fine_exact')::numeric, coalesce(header->'meta', '{}'), (header->>'request_key')::uuid, auth.uid())
  returning id into tid;
  insert into postings (transaction_id, account, party_id, unit, side, amount, gross, purity, form, memo)
  select tid, l.account, l.party_id, l.unit, l.side, l.amount, l.gross, l.purity, l.form, l.memo
  from jsonb_to_recordset(lines) as l(account text, party_id uuid, unit entry_unit, side entry_side, amount numeric, gross numeric, purity numeric, form text, memo text);
  if exists (select 1 from postings where account = 'shop_metal' group by unit, form, purity having sum(case side when 'debit' then gross else -gross end) < 0)
  then raise exception 'Not enough stock'; end if;
  insert into audit_log (user_id, action, detail) values (auth.uid(), 'posted', jsonb_build_object('transaction', tid, 'number', header->>'number'));
  return tid;
end $$;

create view party_balances with (security_invoker = true) as
  select party_id, account, unit, sum(case side when 'debit' then amount else -amount end) as balance from postings where party_id is not null group by 1, 2, 3;

-- Row level security: members read everything; writes need the matching permission; the journal has no direct write policy at all.
do $$ declare t text; begin
  foreach t in array array['profiles','parties','orders','order_items','transactions','postings','audit_log','statements','settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy member_read on %I for select to authenticated using (is_member())', t);
  end loop;
end $$;
create policy owner_updates_access on profiles for update to authenticated using (has_permission('__owner_only__')) with check (has_permission('__owner_only__'));
create policy add_party   on parties for insert to authenticated with check (has_permission('parties'));
create policy edit_party  on parties for update to authenticated using (has_permission('parties')) with check (has_permission('parties'));
create policy add_order   on orders for insert to authenticated with check (has_permission('orders') and created_by = auth.uid());
create policy edit_order  on orders for update to authenticated using (has_permission('orders')) with check (has_permission('orders'));
create policy add_item    on order_items for insert to authenticated with check (has_permission('orders'));
create policy add_stmt    on statements for insert to authenticated with check (is_member() and created_by = auth.uid());
create policy edit_config on settings for update to authenticated using (has_permission('settings')) with check (has_permission('settings'));
revoke execute on function post_transaction(jsonb, jsonb) from public, anon;
grant execute on function post_transaction(jsonb, jsonb) to authenticated;
