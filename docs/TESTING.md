# Catch — Parcours critiques & recette

## Démarrage
`npm run build && npm start` puis ouvrir l'app. Comptes démo : mot de passe `catch1234`
(client@catch-demo.ma, owner0@catch-demo.ma, admin@catch.ma).

## 1. Découverte client
- Accueil : catégories, tendances (vues/ventes réelles), boutiques vérifiées, nouveautés, recommandations classées, section boutiques locales tenant compte de la ville enregistrée (cookie `catch_city`, défaut Tanger).
- `/shop` : requêtes serveur réelles (`src/lib/catalogQuery.ts`) — recherche sur nom/marque/description/boutique/noms de catégorie (FR/EN/AR), filtres catégorie, marque, boutique, type de vendeur, ville, quartier, prix min/max, disponibilité ; tris pertinence (score + proximité), prix, nouveautés, notes ; **pagination serveur** (12/page, liens préservant les filtres). Seuls les marchands actifs+vérifiés apparaissent.
- Fiche produit : vendeur identifié + badge de vérification, variantes/SKU/stock, livraison/retours, questions, signalement, avis vérifiés uniquement, produits similaires (même catégorie → même boutique/marque → en stock), JSON-LD Product.
- Images optimisées via `next/image` (srcSet responsive) pour les hôtes CDN connus ; SEO : métadonnées par page, canoniques, sitemap/robots générés depuis la base, `<html lang/dir>` rendu serveur (RTL arabe dès le premier octet).
- Tests auto : `npm test` (pipeline de filtres + pagination dans `catalogQuery.test.ts`).

## 2. Panier, checkout & commandes
- Panier persistant côté serveur (par utilisateur ou cookie invité) : ajout protégé par le stock, quantités 1..stock (0 = retrait), fusion du panier invité dans le compte à la connexion, groupes par marchand avec sous-totaux recalculés serveur.
- Checkout transactionnel : validated en entier avant toute écriture (adresse marocaine : nom, téléphone 06/07, ville, quartier, adresse ; prix/totaux **jamais** pris du navigateur). Une commande peut contenir plusieurs marchands → **1 commande parent** cliente + **1 commande fille par marchand** (snapshots prix/SKU figés à l'achat).
- Idempotence : clé par tentative (conservée entre réessais) — un double envoi ou une rejoue réseau renvoie la commande existante sans double réservation de stock.
- Confirmation/annulation : annulation par boutique ou de toute la commande parent (restock journalisé), statuts dérivés côté parent.
- Retours : demande client sur commande livrée (quantités plafonnées au livré moins déjà retourné) → approbation marchand → réception/contrôle (restock au journal) → remboursement (frais de livraison remboursés uniquement si toute la commande boutique est retournée ; clawback settlement proportionnel) ; refus motivé ; annulation client tant que « demandée ».
- Tests : `npm test` (`orderingEngine.test.ts`) + suite live 43 vérifications (multi-marchands, rejeu idempotent, rollback stock insuffisant, course simultanée sur la dernière unité, cycle retour complet). Détails : `docs/ordering.md`.

## 3. Cycle marchand
- Candidature `/sell` → vérification admin → boutique active (badge vérifié attribué par l'admin uniquement).
- Espace marchand `/merchant/*` (pages serveur) : tableau de bord (revenu livré 30 j, commandes en cours, alertes stock, graphique 14 j, questions en attente), produits (création/édition : variantes, SKU unique par boutique, prix MAD, images par URL ou téléversement), inventaire (ajustements +/− ou valeur absolue avec **motif obligatoire**, journal complet acteur/date/quantité), commandes (workflow complet, OTP livraison, assignation livreur, fil de messages client), analytique (revenu/panier moyen/annulations/vues/scans QR/settlements COD à partir des vraies données), profil boutique, équipe (rôles owner/manager/staff + 7 permissions), QR boutique téléchargeable/régénérable.
- Permissions d'équipe appliquées **côté serveur** : sans `inventory.manage` un ajustement de stock est refusé (403) même en API directe ; l'accès à la boutique d'autrui renvoie 404 ; retirer un membre révoque immédiatement son accès.
- Stock : toute variation passe par `applyStockDelta` (journal obligatoire, refus si le stock deviendrait négatif, alerte au seuil `lowStockThreshold`) ; achats concurrents du dernier article → une seule commande réussie.
- Tests : `npm test` (`merchantInventory.test.ts`) + suite live de 46 vérifications (création/édition journalisées, SKU en double refusé, refus stock négatif, course à l'achat, téléversement, QR, isolation inter-marchands). Détails : `docs/merchant.md`.

## 4. Livraison, retrait & COD
- Quatre modes par boutique au checkout : retrait boutique (code à 6 chiffres confirmé par le marchand), livraison boutique (`merchant_fleet`), livreur indépendant (`courier`), société tierce (`third_party`). Une demande de livraison est créée au checkout pour tout mode non-retrait.
- Assignation manuelle d'un livreur (admin ou marchand avec permission) ; un profil livreur peut être lié à un compte `courier` (app dédiée `/courier`, notifications).
- OTP livraison visible uniquement côté client (`/orders`) ; transitions de livraison validées serveur (`canDeliveryTransition`) : enlèvement → transit → livrée (OTP), échec motivé → nouvelle tentative, retour boutique (restock). Le client voit la timeline de suivi.
- COD : encaissement enregistré avec l'acteur (marchand/livreur) ; remises partielles/totales enregistrées par la Finance (`cod.remit`, jamais en trop) ; rapport de réconciliation admin (montants séparés : marchandises / livraison / commission / frais livreur / payout), soldes par collecteur.
- Reversements marchands : créés à la livraison, réglés avec référence bancaire (double règlement rejeté) ; modèle COD A/B configurable (B par défaut ; A requiert revue légale).
- Paiement en ligne : **non activé** — checkout refusé proprement, aucun montant simulé. Voir `docs/fulfilment-payments.md`.

## 5. Administration, RBAC & gouvernance
- 8 rôles officiels (Boss, Super, Operations, Finance, Merchant Verification, Support, Product Moderator, Analyst), permissions granulaires appliquées **côté serveur** sur chaque action + miroir SQL (`auth_has_permission`). Permissions personnalisées = remplacement des défauts du rôle (jamais d'union silencieuse).
- Gouvernance : hiérarchie Boss(100) > Super(90) > spécialistes(50) ; aucun auto-service (pas d'auto-modification/suspension/suppression) ; rôles Boss/Super attribués uniquement par un Boss ; aucune permission accordée au-delà de celles détenues ; dernier Boss actif protégé (anti-verrouillage) ; suspension = sessions tuées immédiatement.
- Invitations admin : token hashé (SHA-256), 7 jours, usage unique, révocable ; acceptation refusée si token bidon/révoqué/réutilisé ; aucun compte admin via inscription publique.
- Supervision : marchands (approbation/vérification/labels/suspension avec permissions distinctes), modération produits (statuts en liste blanche), plaintes clients (Support/Modérateur), commandes, livraisons (statuts, échecs), finance & COD (réconciliation, reversements avec référence), paramètres financiers.
- Scoping serveur de `admin:overview` : l'Analyst ne reçoit ni audit, ni roster, ni paiements ; Support ne reçoit pas les paiements ; journal d'audit réservé à `audit.read`.
- Audit append-only : chaque action privilégiée journalisée (acteur, cible, avant→après) ; en base, triggers anti-UPDATE/DELETE + révocation des droits.
- Voir `docs/admin.md` (matrice des rôles, comptes démo, preuves : 21 tests unitaires gouvernance, 15 assertions SQL PGlite, suite live 106 contrôles).

## Sécurité vérifiée
- Marchand ne peut toucher que ses produits/commandes ; client que ses commandes ; admin filtré par permission.
- Mots de passe scrypt, sessions httpOnly, rate-limit login/register.
- Prix et stock jamais crus depuis le client au checkout.


## 6. Phase 8 — growth engine (live, 71/71)

Suite: `p8test.py` (phases run around server restarts to reset the login
limiter; state in `.p8state.json`). Phase 1 (38 checks): campaign creation
(accent-stripped unique codes, `-2` suffix), campaign QR scan (302, both
cookies, `qr_scan` with `campaignId`), `growth:visit` link attribution,
auto 10 % promotion at checkout (discount on child/parent/payment,
`usageCount` in-transaction, `promotionId`, campaign attribution), pickup
delivery, prorated refund of the paid 90 %, Starter caps (2nd active promo
403, stock panel locked), cross-merchant promo isolation, real product views
feeding `productsPerf` (net units/revenue after refund). Phase 2 (33 checks):
Catch Max comped assignment (entitlements, stock unlocked, unlimited promos),
fixed promo + **8 % commission override on discounted goods** with exact
payout, oversized fixed promo clamping at subtotal, sponsored save
(eligible ok / ineligible merchant rejected), "Sponsorisé" label on the
homepage, `admin:planSave` forcing `billingEnabled: false` + entitlement
filtering + override clip, `rankW_*` settings (0 accepted, negative 400),
audit entries (`merchant.plan`, `plan.create`, `sponsored.update`).
Unit: `growthEngine.test.ts` (11). Migration 0007 PGlite-validated (8
constraint checks over 0001–0007). Note: `productsPerf` was fixed during this
phase to net out refunded returns and prorate promotions (was gross).


## 7. Phase 9 — pilot-readiness security review (live, 77/77 + RLS 28/28)

Suite: `p9test.py` phases A–C (restart server between phases for the in-memory
login limiter). Phase A (20): auth — generic 401s/no enumeration, cookie flags
(HttpOnly/SameSite/Secure), forged/tampered token rejection, logout revocation,
8+ password policy, role self-assignment blocked, suspend→login denied→
reinstate, login rate-limit 429. Phase B (38): authorization probes,
GET-mutation 405s, malformed/oversized/type-confused bodies (413/400, no 500
stacks), security headers, online-payment rejection, COD math in DB, upload
sniffing/413/traversal/nosniff, OTP lockout (5 fails → 429 + audit).
Phase C (19): 8-buyer concurrency on stock=3 (exactly 3 win, stock 0),
idempotency replay, robots/sitemap/meta/canonical, scripted a11y probes
(img alts, input labels, icon-button aria-labels), perf smoke.
Also verified outside the suite: production-seed guard (ephemeral APP_ENV=
production instance — demo logins fail, bootstrap Boss works), staging
separation (own data/uploads/`catchstg_` cookies/staging password), backup
round-trip + checksum tamper rejection (`scripts/backup.mjs`/`restore.mjs`),
`scripts/check-env.mjs` gate. RLS harness extended to migrations 0001–0008
(28 checks, incl. new subscription-guard trigger from 0008). Report:
`docs/launch-readiness.md`; runbook: `docs/runbook.md`.


## 8. Design, UX & Marketplace Enhancement (2026-12-26)

Vitest 102/102, typecheck/lint clean, production build OK. RLS harness
extended to migration `0009_catalog_enhancement.sql` → **45/45** (17 new
checks: anon sees only active categories / published legal pages,
`validation_notes` column denied to anon, customer cannot write legal
pages, admin can, product slug uniqueness, draft status, variant
`color_hex` format check, structured variant insert, customer review on
delivered order, merchant respond-only (comment/status/verified edits all
rejected by trigger), moderator hide + anon invisibility, report
`target_type=review`). Note: the report check inserts without RETURNING —
reports SELECT is moderator-only, so RETURNING fails RLS visibility.

Live smoke (30/30, ephemeral script, Secure-cookie manual capture):
homepage legal footer links; `/legal` index + FR pages render with the
counsel-pending note; product by slug; keyword search; admin overview
exposes `legalPages`; category create → subcategory → depth-2 rejected →
delete-with-child blocked → cleanup; full review lifecycle (cart → COD
checkout → courier fulfilment → OTP delivery → review → duplicate blocked
→ verified badge + merchant response on product page → admin hide
(disappears) → restore). Cart drawer APIs (`cart:get/setQty/remove`)
verified; parent-category filter includes subcategory products; AR
renders `<html lang="ar" dir="rtl">` with Arabic content; staging serves
legal pages. Dev/staging reseeded to the enriched demo catalog (backups
in `backups/pre-enhancement-restart/`).

Motion layer addendum (same day): SSR smoke 16/16 — `animate-page-in`
wrapper present on all routes (template), hero `fade-up` stagger delays,
`parallax-inner`, `marquee-track` + "Vitrine"/"الواجهة" showcase with real
product links, `data-variant` reveals, `.nav-link`, scroll-progress bar,
`.card-shine`; staging identical. Pointer-driven FX (CursorFX/Magnetic/
Tilt) are client-only and gate on `(pointer: fine)` + no reduced-motion;
verified by code inspection + CSS kill-switch audit.
