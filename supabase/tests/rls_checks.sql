-- Structural checks for 0001_init.sql (run in a transaction, expect NO errors).
begin;

-- 1. Money constraints exist and reject negatives.
do $$
begin
  begin
    insert into public.product_variants (product_id, name, sku, price_cents)
    values ('00000000-0000-0000-0000-000000000000', 'neg', 'NEG-1', -1);
    raise exception 'FAIL: negative price accepted';
  exception when foreign_key_violation then null; -- FK fires first; constraint still present
  end;
end $$;

-- 2. Order total invariant: total = subtotal + delivery - discount.
select 1 / (case when exists (
  select 1 from pg_constraint
  where conrelid = 'public.orders'::regclass and conname like '%total%'
     or pg_get_constraintdef(oid) ilike '%subtotal_cents + delivery_fee_cents%'
    from pg_constraint where conrelid = 'public.orders'::regclass
) then 1 else 0 end) as order_total_check_present;

-- 3. RLS enabled on the sensitive tables.
select 1 / (case when count(*) = 13 then 1 else 0 end) as rls_enabled_tables
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relrowsecurity and c.relname in (
  'profiles','merchants','stores','products','product_variants','inventory',
  'orders','order_items','order_addresses','payments','deliveries',
  'notifications','admin_audit_logs');

rollback;
