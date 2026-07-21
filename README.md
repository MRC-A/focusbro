# FocusBro

PWA minimaliste de suivi sportif quotidien — saisie du jour + dashboard (jour / semaine / mois), installable sur iPhone.

**Démo : [focusbro.vercel.app](https://focusbro.vercel.app)**

## Aperçu

<!--
Captures d'écran à ajouter dans docs/screenshots/ puis référencer ici, ex :
![Saisie du jour](docs/screenshots/saisie.png)
![Dashboard](docs/screenshots/dashboard.png)
-->

| Saisie du jour | Dashboard |
| --- | --- |
| _capture à ajouter_ | _capture à ajouter_ |

## Fonctionnalités

- **Saisie du jour** : sélection du sport (Padel, Musculation, Futsal), formulaire dynamique par sport, ressenti optionnel, plusieurs séances par jour
- **Dashboard** : statistiques jour / semaine (7j) / mois (30j), calculées entièrement côté client
- **Export / Import JSON** : filet de sécurité pour les données, fusion par id
- **PWA** : installable sur l'écran d'accueil iOS, fonctionne hors-ligne (les données sont stockées localement)

## Stack

- [Next.js](https://nextjs.org/) 14 (App Router) + TypeScript
- Tailwind CSS
- [Dexie.js](https://dexie.org/) — stockage 100% côté client via IndexedDB, aucun backend serveur
- [Vercel](https://vercel.com/) — déploiement automatique à chaque push, preview de déploiement à chaque pull request

## Modèle de données

Chaque séance (`entries` dans Dexie) contient : sport, date, ressenti optionnel, et des métriques propres au sport (durée pour padel/futsal, liste d'exercices séries/répétitions/poids pour la musculation).

Les données ne quittent jamais l'appareil : pas de compte, pas de synchronisation cloud. L'export/import JSON permet de sauvegarder et transférer ses données manuellement.

## Développement local

```bash
npm install
npm run dev
```

```bash
npm run build   # build de production
npm run lint     # lint
```
