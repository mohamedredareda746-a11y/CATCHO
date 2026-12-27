# Catch — Marketplace multi-vendeurs (Tanger, Maroc)

**One marketplace. Multiple seller types. One shopping experience.**
*Don't replace local commerce. Make local commerce work better.*

Catch est une vraie application (pas une maquette) : catalogue, panier multi-boutiques,
commandes fractionnées par marchand, paiement à la livraison (COD) de premier rang,
orchestration de livraison avec OTP, tableaux de bord marchand et admin avec RBAC,
QR « Catch QR / Store Connect », notifications in-app, audit log, et classement produit
configurable (les marchands ne peuvent pas acheter le classement organique).

## Stack

- **Next.js 14 (App Router) + TypeScript + Tailwind CSS** (composants accessibles maison, équivalent shadcn/ui)
- **Persistance MVP locale** (`data/db.json`, régénérée au premier lancement) derrière
  `src/lib/db.ts` — l'interface est identique à celle cible **Supabase PostgreSQL**
  (`supabase/migrations/0001_init.sql` : 33 tables, FK, index, contraintes, RLS, argent en centimes MAD).
  Produire = appliquer la migration Supabase puis brancher l'adaptateur dans `src/lib/db.ts`.
- **Auth** : sessions httpOnly, mots de passe scrypt, rate-limiting login, vérifications
  serveur systématiques (propriété marchand, permissions admin). RBAC à 8 rôles admin.
- **Trilingue FR / EN / AR avec RTL complet**, MAD, téléphones marocains, Africa/Casablanca.
- **PWA-ready** (responsive mobile-first, meta theme-color). Service worker à ajouter au déploiement.

## Comptes de démonstration (pré-lancement, clairement étiquetés « démo »)

Mot de passe : `catch1234`

| Rôle | E-mail |
|---|---|
| Client | `client@catch-demo.ma` |
| Marchand | `owner0@catch-demo.ma` … `owner3@catch-demo.ma` |
| Super Admin | `admin@catch.ma` |

Les boutiques/produits seed sont préfixés **« Demo — »** et badgés *Données de démonstration*.
Aucun faux avis, aucune fausse statistique : les notes ne viennent que d'commandes livrées,
les métriques admin sont calculées depuis la base.

## Fondation technique (Phase 1 — bootstrap)

- **Qualité** : TypeScript strict, ESLint (`next/core-web-vitals` + `@typescript-eslint`), Prettier, **Vitest + Testing Library** (`npm test` — argent (centimes MAD), RBAC, classement, schémas Zod, composants design-system).
- **Forms** : React Hook Form + Zod (authentification, validation partagée dans `src/lib/validation`).
- **Design system shadcn/ui** (`components.json`, `src/components/ui/` : Button, Input, Card, Badge, Table, Dialog, Toast, états loading/empty/error) sur tokens Catch (pine/sand/clay/gold), RTL arabe complet.
- **Architecture** : route groups `(storefront) (customer) (merchant) (admin) (auth)`, modules `src/features/*` (auth, catalogue, marchands, inventaire, panier, checkout, commandes, paiements, livraison, analytics, notifications) et couches `src/lib/{supabase,auth,permissions,validation,money,utils}`. Détails : `docs/architecture.md`, `database.md`, `security.md`, `deployment.md`, `implementation-log.md`.
- **Supabase** : clients browser/serveur scaffoldés (`src/lib/supabase/`, inactifs tant que les variables d'env. sont vides — aucun faux succès distant), migration + `seed.sql` + tests structurels RLS dans `supabase/`.

```bash
npm run typecheck && npm run lint && npm test && npm run build   # quality gates
```

## Lancer en local

```bash
npm install
npm run dev        # http://localhost:3000  (bind 0.0.0.0)
# ou production :
npm run build && npm start
npx tsc --noEmit   # typecheck
```

## Parcours testés (voir docs/TESTING.md)

Inscription → panier multi-boutiques → checkout COD → commande par boutique →
confirmation marchand → choix du mode de remise → création de livraison →
assignation manuelle d'un livreur → OTP → livraison → reversement COD →
avis vérifié. Admin : candidature → approbation + labels → modération →
commission/RBAC → règlement → audit log.

## Ce qui n'est volontairement PAS simulé

- **Paiement en ligne** : non configuré tant qu'aucun prestataire réel (CMI, Stripe…)
  n'est branché via `src/lib/payments.ts`. Le checkout le refuse explicitement.
- **Modèle COD A** (le livreur reverse à Catch) : désactivé par défaut (revue légale requise) ; modèle B par défaut.
- **Envoi livreur automatique** : assignation manuelle d'abord (aucun courier n'a nécessairement d'API).
- E-mail/SMS/WhatsApp : notifications in-app d'abord ; adaptateurs modulaires dans `src/lib/auth.ts`/`payments.ts` (à brancher avec des identifiants).

## Architecture

```
src/lib/db.ts        adaptateur persistance (JSON local ⇄ cible Supabase)
src/lib/actions.ts   logique métier (panier, checkout, stock, COD)
src/lib/handlers.ts  actions API + contrôles d'autorisation serveur + audit
src/lib/logic.ts     classement, RBAC, argent (centimes), téléphones MA
src/lib/i18n.ts      dictionnaires FR/EN/AR
src/app/api/route.ts dispatcher API (/api?action=...)
src/app/...          market (accueil, boutique, produit, boutique, panier, checkout, commandes)
src/app/merchant     dashboard marchand (7 modules)
src/app/admin        dashboard admin (7 modules)
src/app/s/[code]     redirection QR + tracking d'attribution
supabase/migrations  schéma PostgreSQL de production avec RLS
```

## Variables d'environnement

Voir `.env.example`. En production : `CATCH_SESSION_SECRET`, Supabase URL/keys,
et le prestataire de paiement quand il sera réel.
