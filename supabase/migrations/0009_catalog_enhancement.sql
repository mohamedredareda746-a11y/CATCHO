-- 0009: Catalogue enhancement — structured categories/subcategories, product
-- SEO + attributes, structured variant axes (size/color/image/cost), gallery
-- metadata, review v2 (moderation, verified purchase, merchant responses,
-- photo reviews), report-review target, and the admin-managed legal pages
-- table (trust center). Mirrors the JSON-adapter model (src/lib/types.ts):
-- category parent depth <= 1, slug unique per product, one review per
-- (order, product), validation notes NEVER exposed to anon/authenticated.
-- All additive (safe on existing data); no column is renamed or dropped
-- except the reviews order_id single-column unique, replaced by the
-- (order_id, product_id) pair the API enforces.

-- ============ 1. Categories: parent, image, descriptions, SEO, active ======
alter table public.categories
  add column if not exists parent_id uuid references public.categories(id) on delete restrict,
  add column if not exists image text,
  add column if not exists description_fr text,
  add column if not exists description_en text,
  add column if not exists description_ar text,
  add column if not exists seo_title_fr text,
  add column if not exists seo_title_en text,
  add column if not exists seo_title_ar text,
  add column if not exists seo_description_fr text,
  add column if not exists seo_description_en text,
  add column if not exists seo_description_ar text,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'categories_not_self_parent') then
    alter table public.categories add constraint categories_not_self_parent
      check (parent_id is null or parent_id <> id);
  end if;
end $$;

create index if not exists categories_parent_idx on public.categories(parent_id);
create index if not exists categories_active_idx on public.categories(active) where active;

-- Inactive categories are admin-only (public read previously used(true)).
drop policy if exists "categories public read" on public.categories;
create policy "categories public read" on public.categories for select
  using (active or public.auth_is_admin());

-- ============ 2. Products: slug, short desc, SEO, cost, attributes =========
alter table public.products
  add column if not exists slug text,
  add column if not exists short_description text,
  add column if not exists keywords text[] not null default '{}',
  add column if not exists tags text[] not null default '{}',
  add column if not exists seo_title text,
  add column if not exists meta_description text,
  add column if not exists cost_cents int check (cost_cents is null or cost_cents >= 0),
  add column if not exists low_stock_threshold int not null default 5 check (low_stock_threshold >= 0),
  add column if not exists attributes jsonb not null default '{}'::jsonb;

create unique index if not exists products_slug_unique_idx
  on public.products(slug) where slug is not null;
create index if not exists products_keywords_gin on public.products using gin (keywords);
create index if not exists products_tags_gin on public.products using gin (tags);
create index if not exists products_attributes_gin on public.products using gin (attributes);

-- Merchant-managed statuses join the moderation lifecycle states. The
-- existing public-read policy (status = 'active' ...) already hides
-- draft/inactive from anon.
alter table public.products drop constraint if exists products_status_check;
alter table public.products add constraint products_status_check
  check (status in ('active','draft','inactive','archived','pending','rejected'));

-- ============ 3. Variants: size / color / image / cost axes =================
alter table public.product_variants
  add column if not exists size text,
  add column if not exists color_name text,
  add column if not exists color_hex text
    check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists image text,
  add column if not exists active boolean not null default true,
  add column if not exists cost_cents int check (cost_cents is null or cost_cents >= 0);

-- ============ 4. Images: alt text + color association ======================
alter table public.product_images
  add column if not exists alt_text text,
  add column if not exists color_name text;

-- ============ 5. Reviews v2: moderation, verified, responses, photos =======
alter table public.reviews
  add column if not exists status text not null default 'visible'
    check (status in ('visible','hidden','removed')),
  add column if not exists verified_purchase boolean not null default false,
  add column if not exists variant_name text,
  add column if not exists images text[] not null default '{}',
  add column if not exists merchant_response_body text,
  add column if not exists merchant_response_at timestamptz,
  add column if not exists merchant_response_by text,
  add column if not exists moderated_by uuid references public.profiles(id) on delete set null,
  add column if not exists moderated_at timestamptz,
  add column if not exists moderation_note text,
  add column if not exists updated_at timestamptz not null default now();

-- One review per (order, product) — the API rule. The 0001 single-column
-- unique(order_id) wrongly blocked reviewing a second article of the order.
alter table public.reviews drop constraint if exists reviews_order_id_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'reviews_order_product_unique') then
    alter table public.reviews add constraint reviews_order_product_unique
      unique (order_id, product_id);
  end if;
end $$;

create index if not exists reviews_product_idx on public.reviews(product_id);
create index if not exists reviews_status_idx on public.reviews(status);

-- Public reads only visible reviews; authors/moderators keep their view.
drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews for select
  using (status = 'visible'
         or user_id = auth.uid()
         or public.auth_has_permission('products.moderate')
         or exists (select 1 from public.products p
                    where p.id = reviews.product_id
                      and public.auth_is_merchant_member(p.merchant_id)));

-- Moderators moderate; merchants may ONLY touch their response columns.
drop policy if exists "reviews moderator update" on public.reviews;
create policy "reviews moderator update" on public.reviews for update
  using (public.auth_has_permission('products.moderate'))
  with check (public.auth_has_permission('products.moderate'));
drop policy if exists "reviews merchant respond update" on public.reviews;
create policy "reviews merchant respond update" on public.reviews for update
  using (exists (select 1 from public.products p
                 where p.id = reviews.product_id
                   and public.auth_is_merchant_member(p.merchant_id)))
  with check (exists (select 1 from public.products p
                      where p.id = reviews.product_id
                        and public.auth_is_merchant_member(p.merchant_id)));

create or replace function public.guard_review_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_merchant_id uuid;
begin
  if auth.role() <> 'authenticated' then
    return new; -- service_role / owner: trusted server path
  end if;
  if public.auth_has_permission('products.moderate') then
    return new;
  end if;
  -- Non-moderators: only the product's merchant member, and only the
  -- merchant_response_* columns may change. Review body, rating, photos,
  -- status and moderation audit fields are immutable here — a merchant can
  -- never secretly edit, hide or re-verify a review via direct table writes.
  select p.merchant_id into v_merchant_id from public.products p where p.id = old.product_id;
  if v_merchant_id is null or not public.auth_is_merchant_member(v_merchant_id) then
    raise exception 'only moderators may moderate reviews';
  end if;
  if new.status is distinct from old.status
     or new.verified_purchase is distinct from old.verified_purchase
     or new.rating is distinct from old.rating
     or new.comment is distinct from old.comment
     or new.images is distinct from old.images
     or new.variant_name is distinct from old.variant_name
     or new.moderated_by is distinct from old.moderated_by
     or new.moderated_at is distinct from old.moderated_at
     or new.moderation_note is distinct from old.moderation_note
     or new.product_id is distinct from old.product_id
     or new.order_id is distinct from old.order_id
     or new.user_id is distinct from old.user_id then
    raise exception 'merchants may only set their public response on a review';
  end if;
  return new;
end;
$$;

drop trigger if exists reviews_guard_fields on public.reviews;
create trigger reviews_guard_fields
  before update on public.reviews
  for each row execute function public.guard_review_fields();

comment on function public.guard_review_fields() is
  'Merchants can only write merchant_response_* on reviews of their products; status/verified/moderation fields are moderator-only (products.moderate). Mirrors the API rule (merchant:reviewRespond) for direct PostgREST writes.';

-- ============ 6. Reports: review target =====================================
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('product','merchant','review'));

-- ============ 7. Legal pages (trust center), admin-managed ==================
create table if not exists public.legal_pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_fr text not null, title_en text, title_ar text,
  body_fr text not null, body_en text, body_ar text,
  summary_fr text, summary_en text, summary_ar text,
  status text not null default 'published' check (status in ('published','draft')),
  review_status text not null default 'pending' check (review_status in ('pending','validated')),
  -- Admin-only: provisions awaiting Moroccan legal validation. NEVER granted
  -- to anon/authenticated (column-level grants below); the app API serves it
  -- only after a settings.edit permission check via service_role.
  validation_notes text,
  revisions jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.legal_pages enable row level security;

grant select (id, slug, title_fr, title_en, title_ar, body_fr, body_en, body_ar,
              summary_fr, summary_en, summary_ar, status, review_status,
              revisions, updated_by, created_at, updated_at)
  on public.legal_pages to anon, authenticated;
grant insert, update, delete on public.legal_pages to authenticated;

drop policy if exists "legal pages public read" on public.legal_pages;
create policy "legal pages public read" on public.legal_pages for select
  using (status = 'published' or public.auth_has_permission('settings.edit'));
drop policy if exists "legal pages admin write" on public.legal_pages;
create policy "legal pages admin write" on public.legal_pages for all
  using (public.auth_has_permission('settings.edit'))
  with check (public.auth_has_permission('settings.edit'));

comment on table public.legal_pages is
  'Trust-center legal pages managed in Admin > Catalogue & légal (admin:legalSave, settings.edit). review_status=pending means Moroccan counsel has NOT validated the text yet — do not claim compliance. validation_notes is admin-only and excluded from anon/authenticated column grants.';
