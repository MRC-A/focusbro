# FocusBro

Web app de suivi sportif à partager entre amis : **Muscu** (exercices, séries, charges) et **Cardio** (course, padel, foot, vélo…).
Les séances arrivent soit par saisie dans l'app, soit envoyées par Claude via un serveur MCP (y compris les sorties Strava que Claude lit avec son propre connecteur).

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4
- Supabase : Postgres, comptes (code ou lien par email), règles d'accès par utilisateur (RLS)
- Vercel pour l'hébergement
- Vitest + PGlite pour tester le schéma SQL sans Supabase

## Feuille de route

1. **Fondations** : comptes, schéma Muscu / Cardio, accueil et profil
2. **Saisie, historique et progrès**
3. **Serveur MCP pour Claude** (enregistrer, lire l'historique, importer des sorties Strava)
4. **Amis et partage** : lien d'invitation ou pseudo, classement de régularité, mur d'activité (`/classement/mur`) avec les bravos ← *ici*

### Amis et confidentialité

- Tes séances sont visibles par tous les inscrits, sauf tes notes et ta fréquence cardiaque, que toi seul peux lire.
- Les autres voient ton prénom et ton pseudo, jamais ta taille, ton poids, ton matériel, ton email ni tes séances prévues.
- Côté base, une colonne ajoutée à `workouts` ou `workout_exercises` reste illisible tant qu'une migration n'en donne pas le droit de lecture (voir `20261229010000_vie_privee.sql`).

## Principes de l'app

FocusBro répond à trois moments, et chaque écran n'en sert qu'un :

- **Avant** (`Aujourd'hui`) : quoi faire maintenant. La séance prévue, sinon une suggestion expliquée (`src/lib/workouts/suggest.ts`). La semaine est une barre qu'on charge, un disque par séance.
- **Pendant** (`/seance/nouvelle/muscu`) : un exercice et une série à la fois, le repos juste au-dessus, les disques à monter dessinés. La séance vit sur l'appareil (`src/lib/draft-store.ts`) jusqu'à l'enregistrement.
- **Après** (bilan, `Journal`, `Progrès`) : est-ce que ça paie. Les verdicts comparent le niveau, pas la quantité : une série de moins n'est pas un recul (`src/lib/workouts/compare.ts`).

Direction artistique : « fonte », définie dans `src/app/globals.css`. Rouge = muscu et action, bleu = cardio, vert = progrès, violet = bravos. Une seule police, Archivo. Un seul bouton rouge par écran.

## Mise en route

### 1. Supabase

1. Crée un projet sur [supabase.com](https://supabase.com) (offre gratuite).
2. **SQL Editor** : exécute, dans l'ordre, chaque fichier de `supabase/migrations/`.
   (Ou, avec la CLI : `supabase link` puis `supabase db push`.)
3. **Authentication > URL Configuration** :
   - *Site URL* : l'URL de production Vercel (ex. `https://focusbro-app.vercel.app`)
   - *Redirect URLs* : `http://localhost:3000/auth/callback` et `https://<ton-domaine>/auth/callback`
4. **Authentication > Emails > Magic Link** : ajoute le code dans le modèle d'email pour pouvoir se connecter depuis un autre appareil, par exemple :
   ```html
   <h2>Ton code FocusBro</h2>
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

### 4. Tests

Les tests n'utilisent jamais la vraie base : Postgres tourne en mémoire (PGlite), Supabase est simulé et le réseau est coupé (`tests/setup.ts`).

- `tests/*.test.ts` : calculs, textes, formulaires, lecture des données, outils du connecteur Claude.
- `tests/security/` : règles d'accès table par table, connexion, jetons du connecteur, clés oubliées dans le code. Une nouvelle table doit être ajoutée à `OWNER` dans `access.test.ts`, sinon les tests échouent.
- Sur GitHub, tout est relancé à chaque pull request ; les failles connues des dépendances sont aussi vérifiées chaque lundi (`npm audit`).

## Modèle de données

| Table | Contenu |
| --- | --- |
| `profiles` | prénom, pseudo, taille, poids, objectif de séances par semaine |
| `workouts` | une séance : catégorie `muscu` ou `cardio`, type de cardio, date, durée, distance, FC moyenne, RPE, notes, source (`manuel`, `claude`, `strava`) |
| `workout_exercises` | exercices d'une séance muscu, dans l'ordre |
| `exercise_sets` | séries : répétitions, charge, RPE |

`save_workout(payload jsonb)` enregistre une séance complète en une transaction. Une séance avec le même couple `source` + `external_id` (ex. un ID d'activité Strava) est mise à jour au lieu d'être dupliquée.

Les jours de repos ne sont jamais enregistrés : un jour sans séance est un jour de repos.

## Connecter Claude (serveur MCP)

L'app expose un serveur MCP sur `/api/mcp`. Claude s'y connecte avec le compte de chaque utilisateur, via le serveur OAuth 2.1 de Supabase : chacun n'accède qu'à ses propres séances (et, sans les notes ni la fréquence cardiaque, à celles des autres inscrits).

| Outil | Rôle |
| --- | --- |
| `profil_et_semaine` | profil, séances de la semaine, série de semaines à l'objectif |
| `lister_seances` | séances des N derniers jours |
| `bilan_seance` | détail d'une séance + comparaison avec la dernière fois |
| `historique_exercice` | dernières perfs d'un exercice, 1RM estimé |
| `enregistrer_seance` | enregistre une séance muscu ou cardio, renvoie le bilan |
| `importer_sorties_strava` | ajoute des sorties lues avec le connecteur Strava de Claude, sans doublon (date, sport, durée, distance, dénivelé uniquement) |
| `amis_et_classement` | classement de la semaine, demandes d'amis, séances partagées par les amis |
| `supprimer_seance` | supprime une séance |

### Configuration Supabase (une fois)

1. **Authentication > OAuth Server** : active le serveur OAuth, active **Dynamic client registration**, et mets **Authorization path** à `/oauth/consent`.
2. **Authentication > URL Configuration** : la *Site URL* doit être l'URL de production (l'écran d'autorisation s'ouvre sur `Site URL + /oauth/consent`).

### Dans Claude

**Paramètres > Connecteurs > Ajouter un connecteur personnalisé**, nom `FocusBro`, URL `https://<ton-domaine>/api/mcp`. Claude ouvre l'écran d'autorisation de l'app : connecte-toi et clique **Autoriser**.
