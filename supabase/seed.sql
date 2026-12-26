-- Catch — demo seed for Supabase (clearly labelled; NOT real merchants/customers).
-- Apply AFTER 0001_init.sql:  psql "$DATABASE_URL" -f supabase/seed.sql
-- Local MVP equivalent: src/lib/db.ts auto-seeds data/db.json with the same spirit.

insert into public.platform_settings (key, value) values
  ('commissionPercent', '12'),
  ('codSettlementModel', 'B'),           -- B until legal review enables A
  ('deliveryFeeTangierCents', '2000'),
  ('deliveryFeeOtherCents', '3500'),
  ('freeDeliveryAboveCents', '50000'),
  ('lowStockThreshold', '5'),
  ('moderationEnabled', 'false'),
  ('currency', 'MAD'),
  ('timezone', 'Africa/Casablanca')
on conflict (key) do nothing;

insert into public.categories (id, slug, name_fr, name_en, name_ar, icon) values
  ('11111111-1111-1111-1111-111111111111', 'electronique', 'Électronique', 'Electronics', 'إلكترونيات', '📱'),
  ('22222222-2222-2222-2222-222222222222', 'mode',         'Mode',         'Fashion',     'أزياء',       '👗'),
  ('33333333-3333-3333-3333-333333333333', 'maison',       'Maison',       'Home',        'المنزل',      '🏠'),
  ('44444444-4444-4444-4444-444444444444', 'cosmetique',   'Cosmétique',   'Beauty',      'الجمال',      '✨'),
  ('55555555-5555-5555-5555-555555555555', 'terroir',      'Épicerie fine & terroir', 'Fine grocery & terroir', 'منتجات محلية', '🧺'),
  ('66666666-6666-6666-6666-666666666666', 'artisanat',    'Artisanat',    'Crafts',      'صناعة تقليدية', '🏺')
on conflict (id) do nothing;

insert into public.promotions (title, description, percent, active) values
  ('Lancement Catch à Tanger (démo)',
   'Paiement à la livraison disponible partout à Tanger. Données de démonstration — aucun vrai marchand.',
   0, true);

-- Demo merchants/products are created by the app seeder (src/lib/db.ts) for the
-- local MVP. When Supabase becomes primary, seed demo stores through the same
-- admin-verified path (verification_status='verified' + isDemo labelling),
-- never by inserting unlabelled fake businesses.
