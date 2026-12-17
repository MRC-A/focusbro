# Discipline

Web app de suivi sportif à partager entre amis : **Muscu** (exercices, séries, charges) et **Cardio** (course, padel, foot, vélo…).
Les séances arrivent soit par saisie dans l'app, soit envoyées par Claude via un serveur MCP (y compris les sorties Strava que Claude lit avec son propre connecteur).

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- Supabase : Postgres, comptes (code ou lien par email), règles d'accès par utilisateur (RLS)
- Vercel pour l'hébergement
- Vitest + PGlite pour tester le schéma SQL sans Supabase

## Feuille de route

1. **Fondations** : comptes, schéma Muscu / Cardio, accueil et profil ← *ici*
2. Saisie, historique et tableau de bord
3. Serveur MCP pour Claude (enregistrer, lire l'historique, importer des sorties Strava)
4. Amis et partage

## Mise en route

### 1. Supabase

1. Crée un projet sur [supabase.com](https://supabase.com) (offre gratuite).
2. **SQL Editor** : colle et exécute le contenu de `supabase/migrations/20261217000000_init.sql`.
   (Ou, avec la CLI : `supabase link` puis `supabase db push`.)
3. **Authentication > URL Configuration** :
   - *Site URL* : l'URL de production Vercel (ex. `https://discipline.vercel.app`)
   - *Redirect URLs* : `http://localhost:3000/auth/callback` et `https://<ton-domaine>/auth/callback`
4. **Authentication > Emails > Magic Link** : ajoute le code dans le modèle d'email pour pouvoir se connecter depuis un autre appareil, par exemple :
   ```html
   <h2>Ton code Discipline</h2>
   <p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
   <p>Ou <a href="{{ .ConfirmationURL }}">connecte-toi directement</a> sur cet appareil.</p>
   ```
5. **Project Settings > API** : récupère l'URL du projet et la clé *publishable*.

### 2. Variables d'environnement

Copie `.env.example` en `.env.local` et remplis les deux valeurs. Sur Vercel, ajoute les mêmes dans *Settings > Environment Variables*.

### 3. Lancer

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # tests (schéma SQL + logique)
npm run lint
npm run typecheck
```

## Modèle de données

| Table | Contenu |
| --- | --- |
| `profiles` | prénom, pseudo, taille, poids, objectif de séances par semaine |
| `workouts` | une séance : catégorie `muscu` ou `cardio`, type de cardio, date, durée, distance, FC moyenne, RPE, notes, source (`manuel`, `claude`, `strava`) |
| `workout_exercises` | exercices d'une séance muscu, dans l'ordre |
| `exercise_sets` | séries : répétitions, charge, RPE |

`save_workout(payload jsonb)` enregistre une séance complète en une transaction. Une séance avec le même couple `source` + `external_id` (ex. un ID d'activité Strava) est mise à jour au lieu d'être dupliquée.

Les jours de repos ne sont jamais enregistrés : un jour sans séance est un jour de repos.
