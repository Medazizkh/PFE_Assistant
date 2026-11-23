# PFE Assistant — documentation du projet et explication du code

État documenté : 18 novembre 2026.

Ce document décrit le code actuellement présent dans le projet : frontend React, backend NestJS, authentification par session, stockage SQLite et chat connecté à llama.cpp. Les fonctionnalités encore absentes sont précisées à la fin.

## Sommaire

1. [Vue d’ensemble](#1-vue-densemble)
2. [Installation et démarrage](#2-installation-et-démarrage)
3. [Organisation des fichiers](#3-organisation-des-fichiers)
4. [Frontend : démarrage, routes et styles](#4-frontend--démarrage-routes-et-styles)
5. [Frontend : dossier API et Axios](#5-frontend--dossier-api-et-axios)
6. [Frontend : authentification](#6-frontend--authentification)
7. [Frontend : page de chat](#7-frontend--page-de-chat)
8. [Backend : fonctionnement de NestJS](#8-backend--fonctionnement-de-nestjs)
9. [Base de données et utilisateurs](#9-base-de-données-et-utilisateurs)
10. [Backend : authentification et sessions](#10-backend--authentification-et-sessions)
11. [Backend : chat et llama.cpp](#11-backend--chat-et-llamacpp)
12. [Référence des endpoints](#12-référence-des-endpoints)
13. [Tests et vérifications](#13-tests-et-vérifications)
14. [Dépannage](#14-dépannage)
15. [Limites actuelles et évolutions](#15-limites-actuelles-et-évolutions)

## 1. Vue d’ensemble

PFE Assistant permet à un utilisateur de créer un compte, de se connecter et d’utiliser une interface de conversation avec un modèle local llama.cpp.

| Partie | Technologies | Rôle |
| --- | --- | --- |
| Interface | React 19, React Router | Pages, formulaires, navigation et état de l’interface |
| Développement frontend | Vite 8 | Serveur local et compilation |
| Styles | Tailwind CSS 4 | Couleurs, espacements et disposition via des classes CSS |
| Appels HTTP frontend | Axios | Communication avec les endpoints `/api` |
| Backend | NestJS 12, TypeScript, adaptateur Express | Routes HTTP, validation, authentification et logique métier |
| Données | SQLite intégré à Node.js | Conservation des utilisateurs, sessions, conversations et messages |
| Mots de passe | Argon2id | Hachage et vérification |
| Génération IA | API HTTP llama.cpp | Génération des réponses du chat |

Le backend actuel est **NestJS**, et non Next.js. Les anciens fichiers `backend/app/.../route.js` ne définissent plus l’API.

```mermaid
flowchart LR
    Browser["Navigateur : React"] --> Axios["Axios : /api"]
    Axios --> Vite["Proxy Vite : port 5173"]
    Vite --> Nest["NestJS : port 3000"]
    Nest --> SQLite["SQLite : utilisateurs et sessions"]
    Nest --> llama.cpp["llama.cpp : port 8080"]
```

Le navigateur utilise une session dans un cookie HttpOnly. Il ne stocke pas de JWT dans `localStorage`.

## 2. Installation et démarrage

### 2.1 Prérequis

- Node.js 22.13 ou plus récent ; Node.js 24 convient à l’environnement actuel.
- npm, installé avec Node.js.
- llama.cpp et un modèle installé pour obtenir de vraies réponses IA.

Selon la version de Node.js, l’utilisation de `node:sqlite` affiche un avertissement expérimental. Cet avertissement ne signifie pas que la base a échoué.

### 2.2 Installer les dépendances

Depuis la racine du projet, dans PowerShell :

```powershell
cd backend
npm ci
cd ../Frontend
npm ci
```

`npm ci` installe les versions du fichier `package-lock.json`. Utiliser `npm install nom-du-package` lorsqu’on ajoute volontairement une dépendance.

### 2.3 Configurer le backend

Dans `backend`, si `.env.local` n’existe pas encore :

```powershell
Copy-Item .env.example .env.local
```

Ne pas écraser un `.env.local` déjà configuré. Les variables disponibles sont :

```dotenv
PORT=3000
DATABASE_PATH=./data/pfe.sqlite
FRONTEND_ORIGIN=http://localhost:5173
LLM_BASE_URL=http://127.0.0.1:8080
LLM_MODEL=..\models\qwen\qwen2.5-3b-instruct-q4_k_m.gguf
```

| Variable | Explication |
| --- | --- |
| `PORT` | Port HTTP du backend ; 3000 par défaut |
| `DATABASE_PATH` | Chemin du fichier SQLite ; relatif au dossier de lancement du backend |
| `FRONTEND_ORIGIN` | Origine exacte autorisée pour les requêtes de modification |
| `LLM_BASE_URL` | Adresse du serveur llama.cpp, accessible depuis le backend |
| `LLM_MODEL` | Nom exact du modèle déjà installé dans llama.cpp |
| `NODE_ENV` | Si égal à `production`, active notamment le cookie Secure |

`ConfigModule` lit `.env.local`, puis `.env`. Les valeurs de l’environnement du processus restent prioritaires.

### 2.4 Lancer les deux applications

Premier terminal, depuis la racine :

```powershell
cd backend
npm run start:dev
```

Deuxième terminal, depuis la racine :

```powershell
cd Frontend
npm run dev
```

| URL | Utilisation |
| --- | --- |
| `http://localhost:5173/register` | Créer un compte |
| `http://localhost:5173/login` | Se connecter |
| `http://localhost:5173/chat` | Utiliser le chat après connexion |
| `http://localhost:5173/dashboard` | Tableau de bord après connexion |
| `http://localhost:3000/api/health` | Vérifier que NestJS fonctionne |

### 2.5 Activer llama.cpp

Démarrer llama.cpp depuis le dossier contenant `llama-server.exe`, puis afficher le modèle disponible :

```powershell
.\llama-server.exe --model ..\models\qwen\qwen2.5-3b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080 --ctx-size 4096
```

Dans un autre terminal :

```powershell
Invoke-RestMethod http://127.0.0.1:8080/v1/models
```

Reporter un identifiant `data[].id` de cette réponse dans `LLM_MODEL`, puis redémarrer le backend. Si llama.cpp n’est pas démarré ou si aucun modèle n’est configuré, l’inscription et la connexion restent utilisables ; seule la génération IA échoue avec un message explicite.

### 2.6 Compte de test local

Un compte a été créé dans la base locale de développement :

| Champ | Valeur |
| --- | --- |
| Nom | Compte Test |
| Nom d’utilisateur | `test` |
| Mot de passe | `PFE-Test-2026!` |

Ce compte existe dans la base locale utilisée lors de sa création. Il n’est pas créé automatiquement au démarrage et n’apparaîtra pas dans une nouvelle base vide. Ces identifiants sont destinés au développement local.

## 3. Organisation des fichiers

```text
PFE_Assistant/
├── DOCUMENTATION_PROJET.md
├── Frontend/
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css
│       ├── api/
│       │   ├── client.js
│       │   ├── auth.api.js
│       │   ├── chat.api.js
│       │   └── conversations.api.js
│       ├── auth/
│       │   ├── auth-context.js
│       │   ├── AuthProvider.jsx
│       │   ├── useAuth.js
│       │   ├── ProtectedRoute.jsx
│       │   └── LogoutButton.jsx
│       ├── routes/AppRoutes.jsx
│       └── pages/
│           ├── login.jsx
│           ├── Register.jsx
│           ├── Chat.jsx
│           ├── Dashboard.jsx
│           └── NotFound.jsx
└── backend/
    ├── package.json
    ├── nest-cli.json
    ├── tsconfig.json
    ├── .env.example
    ├── .env.local                 # Local, exclu de Git
    ├── data/pfe.sqlite            # Créé à l’exécution, exclu de Git
    ├── src/
    │   ├── main.ts
    │   ├── app.ts
    │   ├── app.module.ts
    │   ├── common/api-exception.filter.ts
    │   ├── database/
    │   │   ├── database.module.ts
    │   │   └── database.service.ts
    │   ├── users/
    │   │   ├── users.module.ts
    │   │   ├── users.controller.ts
    │   │   └── users.service.ts
    │   ├── auth/
    │   │   ├── auth.module.ts
    │   │   ├── auth.controller.ts
    │   │   ├── auth.service.ts
    │   │   ├── auth-validation.pipe.ts
    │   │   ├── session.guard.ts
    │   │   └── origin.guard.ts
    │   ├── conversations/
    │   │   ├── conversations.module.ts
    │   │   ├── conversations.controller.ts
    │   │   └── conversations.service.ts
    │   └── chat/
    │       ├── chat.module.ts
    │       ├── chat.controller.ts
    │       ├── chat.service.ts
    │       ├── chat-validation.pipe.ts
    │       └── dto/chat-message.dto.ts
    └── tests/
        ├── auth.test.cjs
        └── chat.test.cjs
```

Les dossiers `node_modules` et `dist` contiennent respectivement les dépendances et les fichiers compilés. On modifie les sources dans `src`, pas les fichiers générés dans `dist`.

## 4. Frontend : démarrage, routes et styles

### 4.1 `main.jsx`

Ce fichier est le point d’entrée React. Il importe `index.css`, crée la racine React dans l’élément HTML `root` et affiche `App` dans `StrictMode`.

`StrictMode` aide à détecter des problèmes en développement. Certains effets peuvent être exécutés une seconde fois en développement ; cela explique par exemple plusieurs requêtes de vérification de session.

### 4.2 `App.jsx`

```jsx
<BrowserRouter>
  <AuthProvider>
    <AppRoutes />
  </AuthProvider>
</BrowserRouter>
```

`BrowserRouter` gère la navigation. `AuthProvider` partage l’utilisateur connecté. `AppRoutes` choisit la page à afficher selon l’URL.

### 4.3 `routes/AppRoutes.jsx`

| Route | Page | Accès |
| --- | --- | --- |
| `/` et `/login` | `login.jsx` | Public ; un utilisateur déjà connecté est redirigé vers le chat |
| `/register` | `Register.jsx` | Public ; même redirection si déjà connecté |
| `/chat` | `Chat.jsx` | Sous `ProtectedRoute` |
| `/dashboard` | `Dashboard.jsx` | Sous `ProtectedRoute` |
| Autres URL | `NotFound.jsx` | Page introuvable |

L’import de `login.jsx` respecte la casse du nom de fichier, ce qui évite un problème sur les systèmes sensibles aux majuscules.

### 4.4 `index.css` et Tailwind

```css
@import "tailwindcss";
@source "./";
```

Le premier import charge Tailwind. `@source "./"` déclare explicitement le dossier `src` comme source à examiner pour trouver les classes présentes dans les composants.

Par exemple, `className="bg-blue-600 p-3 rounded-xl"` applique un fond bleu, un espacement intérieur et des coins arrondis. Les styles globaux fixent aussi la police, la marge du document et la hauteur minimale de la racine.

`App.css` et les images du modèle Vite existent encore, mais `App.jsx` ne les importe plus. Le fichier `browser-served.css` à la racine est une copie de diagnostic ; l’application ne l’importe pas. Les captures et profils de navigateur créés pour le diagnostic ne constituent pas le code de l’application.

### 4.5 `vite.config.js`

Les plugins React et Tailwind sont activés. Le serveur utilise le port 5173 avec `strictPort: true` : si ce port est occupé, Vite signale le problème au lieu de changer silencieusement de port.

```js
proxy: {
  '/api': 'http://localhost:3000',
}
```

Ainsi, une requête Axios vers `/api/auth/login` part sur l’origine du frontend et est transmise au backend. Le navigateur peut envoyer ses cookies de même origine sans configuration Axios `withCredentials` supplémentaire dans cette architecture locale.

Le proxy est une configuration de développement. En production, il faut aussi acheminer `/api` vers NestJS.

## 5. Frontend : dossier API et Axios

### 5.1 `api/client.js`

```js
const client = axios.create({
  baseURL: '/api',
  timeout: 130000,
});
```

Cette instance centralise le préfixe de l’API et le délai maximal de 130 secondes. Les appels utilisent donc `/chat` ou `/auth/login`, sans répéter `/api` partout.

Le client a volontairement été simplifié : il n’a pas d’intercepteur de réponse. Les pages traitent les erreurs Axios en lisant notamment `error.response?.data?.error`.

### 5.2 `api/auth.api.js`

Ce fichier contient les fonctions `register`, `login`, `getCurrentUser` et `logout`.

```js
const { data } = await client.post('/auth/login', credentials);
return data.user;
```

Axios renvoie un objet de réponse ; `data` contient le JSON fourni par NestJS. La fonction retourne directement l’utilisateur utile au reste de l’interface.

### 5.3 `api/chat.api.js`

```js
const { data } = await client.post('/chat', { conversationId, requestId, message }, { signal });
```

Le nouveau message, l’identifiant de conversation et un identifiant unique de requête sont envoyés en JSON. `signal` permet d’annuler la requête. La fonction vérifie que `data.reply` est une chaîne avant de transmettre le résultat à la page. `api/conversations.api.js` gère séparément la liste, la création, le chargement et la suppression des conversations.

## 6. Frontend : authentification

### 6.1 `auth-context.js` et `useAuth.js`

Le contexte fournit une valeur partagée aux composants descendants. Le hook `useAuth()` permet de lire cette valeur simplement :

```js
const { user, login, logout } = useAuth();
```

Il ne s’agit pas du stockage de la session : la preuve de connexion reste le cookie géré par le navigateur et validé par le backend.

### 6.2 `AuthProvider.jsx`

| Valeur | Utilisation |
| --- | --- |
| `user` | Utilisateur courant ou `null` |
| `loading` | Vérification initiale de la session en cours |
| `error` | Erreur de vérification distincte d’un simple refus 401 |
| `login()` | Appelle l’API puis met à jour l’utilisateur |
| `register()` | Crée le compte et met à jour l’utilisateur |
| `logout()` | Invalide la session via l’API puis efface l’utilisateur en mémoire |

Au chargement de l’application, un effet appelle `/auth/me`. Une réponse 401 signifie qu’aucune session valide n’est disponible. Une erreur réseau déclenche un message spécifique, plutôt qu’une fausse conclusion sur l’état de connexion.

La variable locale `active` empêche une requête ancienne de modifier l’état d’un provider démonté.

### 6.3 `ProtectedRoute.jsx`

Ce composant attend la vérification initiale. Il affiche un message si le backend est inaccessible, redirige vers `/login` si l’utilisateur est absent et rend `<Outlet />` si l’utilisateur est connecté.

`Outlet` correspond à la route enfant, par exemple la page de chat. Cette protection améliore la navigation ; le backend vérifie aussi la session pour empêcher un accès direct à l’API.

### 6.4 `pages/login.jsx`

Le composant conserve le nom d’utilisateur, le mot de passe, la visibilité du mot de passe, l’option « Se souvenir de moi » et l’état d’envoi.

`handleSubmit` empêche le rechargement HTML, appelle `login({ username, password, remember })`, efface le mot de passe en mémoire après succès et navigue vers `/chat`. Une erreur du backend est affichée dans le formulaire.

Les champs possèdent des labels associés et des attributs `autoComplete`. Le bouton de visibilité du mot de passe est de type `button` pour ne pas soumettre le formulaire.

### 6.5 `pages/Register.jsx`

Le formulaire demande le nom d’affichage, le nom d’utilisateur, un mot de passe et sa confirmation. Il vérifie que les deux mots de passe correspondent avant d’envoyer les données.

Le minimum de 12 caractères est également contrôlé par le backend. L’inscription réussie ouvre directement une session et redirige vers le chat.

### 6.6 `LogoutButton.jsx` et `Dashboard.jsx`

`LogoutButton` appelle l’API de déconnexion, met à jour le contexte et redirige vers `/login`. Si l’appel échoue, le composant affiche une erreur et permet de réessayer.

`Dashboard` affiche le nom de l’utilisateur, un lien vers le chat et le bouton de déconnexion. Il ne contient pas encore de statistiques métier.

## 7. Frontend : page de chat

### 7.1 États et références

| Variable | Rôle |
| --- | --- |
| `message` | Brouillon dans la zone de saisie |
| `messages` | Messages actuellement affichés |
| `sidebarOpen` | Visibilité de la barre latérale |
| `isSending` | Réponse en cours de génération |
| `error` | Message d’erreur affiché dans le chat |
| `pendingRequest` | Référence vers l’`AbortController` actif |
| `messagesEnd` | Élément utilisé pour faire défiler la conversation vers le bas |

`useState` gère les données qui modifient l’affichage. `useRef` conserve une référence entre les rendus sans provoquer un nouveau rendu à chaque modification.

### 7.2 `sendMessage()`

La fonction suit ces étapes :

1. Ignore un texte vide ou une seconde soumission pendant un envoi.
2. Conserve les messages précédents pour pouvoir revenir en arrière après un échec.
3. Ajoute immédiatement le message utilisateur dans l’interface.
4. Crée un `AbortController` et vide le brouillon.
5. Crée une conversation si nécessaire et appelle `sendChatMessage({ conversationId, requestId, message }, { signal })`.
6. Recharge les messages sauvegardés après succès et place la conversation en tête de liste.
7. En cas d’échec, restaure l’historique précédent et remet le texte dans le brouillon s’il n’a pas été remplacé.
8. Libère la référence de requête et réactive l’envoi dans `finally`.

Le message de bienvenue reste local. Le frontend n’envoie plus les anciens messages : le backend les charge depuis SQLite. Une référence conserve le même `requestId` lors d’un nouvel essai du même texte dans la même conversation, afin d’éviter les doublons après une réponse perdue.

Une réponse 401 entraîne un rechargement vers `/login`, afin de revérifier la session. Les erreurs de délai Axios et l’annulation ont des messages distincts.

### 7.3 Annulation, défilement et nouvelle conversation

Le bouton « Annuler » appelle `pendingRequest.current?.abort()`. Le démontage du composant annule aussi la requête active. Un autre effet fait défiler la conversation lorsque les messages ou l’état d’envoi changent.

`newChat()` crée une conversation vide dans SQLite, la sélectionne et réinitialise le brouillon. `openConversation()` charge un historique existant. `removeConversation()` demande confirmation puis supprime une conversation et ses messages. Ces actions sont bloquées pendant une génération ou un chargement d’historique.

Entrée envoie le message ; Maj + Entrée permet une nouvelle ligne. Le contrôle `isComposing` évite un envoi pendant une saisie utilisant un éditeur de composition.

La barre latérale affiche le compte, la déconnexion et les conversations réelles. La sélection est retenue par utilisateur dans `sessionStorage` ; les messages sont conservés côté serveur. Au chargement, la page restaure cette sélection ou ouvre la conversation la plus récente. Le bouton de pièce jointe reste non fonctionnel.

## 8. Backend : fonctionnement de NestJS

### 8.1 Notions utilisées

| Notion | Explication dans le projet |
| --- | --- |
| Module | Assemble les controllers, services et imports d’une fonctionnalité |
| Controller | Déclare les endpoints et transforme les appels HTTP en appels métier |
| Service | Contient la logique et les accès aux autres composants |
| Pipe | Valide et transforme les entrées avant l’exécution du controller |
| Guard | Autorise ou refuse une requête avant le traitement du controller |
| Filter | Transforme les exceptions en réponses HTTP cohérentes |
| Injection de dépendances | Nest construit les services et les fournit aux classes qui en ont besoin |

### 8.2 `main.ts`

`bootstrap()` crée l’application, lit `PORT`, vérifie qu’il s’agit d’un entier de 1 à 65535 et démarre l’écoute HTTP. Si le démarrage échoue, une erreur est affichée et le processus reçoit un code d’échec.

### 8.3 `app.ts`

`createApp()` est séparée du démarrage pour être réutilisable par les tests.

```ts
app.useBodyParser('json', { limit: '1mb' });
app.setGlobalPrefix('api');
app.useGlobalFilters(new ApiExceptionFilter());
```

Le parseur accepte un corps JSON de 1 Mo au maximum. Le préfixe transforme `@Controller('auth')` en `/api/auth`. Le filtre global uniformise les erreurs. Les hooks d’arrêt permettent notamment de fermer la connexion SQLite.

### 8.4 `app.module.ts`

Le module principal importe la configuration, la base de données, l’authentification, les utilisateurs et le chat. Il contient aussi un petit controller exposant `GET /api/health`.

Cet endpoint vérifie le fonctionnement HTTP de NestJS ; il ne garantit pas qu’llama.cpp est disponible.

### 8.5 `ApiExceptionFilter`

Le filtre produit des erreurs de la forme :

```json
{ "error": "Veuillez vous connecter." }
```

Il conserve le statut des exceptions NestJS, reconnaît les erreurs du parseur JSON et retourne un message générique pour les erreurs internes. Les détails d’une erreur 500 sont journalisés côté serveur.

### 8.6 Configuration TypeScript et CLI

`tsconfig.json` active le mode strict, les décorateurs et les métadonnées nécessaires à l’injection. Le code de `src` est compilé vers `dist`.

`nest-cli.json` indique le dossier source et active le nettoyage du dossier de sortie lors d’une compilation.

## 9. Base de données et utilisateurs

### 9.1 `DatabaseModule` et `DatabaseService`

Le module est global : les services peuvent injecter `DatabaseService` sans importer le module dans chaque fonctionnalité.

Le constructeur crée le dossier de données si nécessaire, ouvre SQLite et initialise les tables avec `CREATE TABLE IF NOT EXISTS`. Les clés étrangères sont activées. Le mode WAL et un délai d’attente de 5 secondes améliorent la gestion des accès concurrents.

`onModuleDestroy()` ferme la connexion lorsque NestJS s’arrête proprement.

### 9.2 Table `users`

| Colonne | Contenu |
| --- | --- |
| `id` | Identifiant UUID, clé primaire |
| `name` | Nom affiché |
| `username` | Nom d’utilisateur normalisé et unique |
| `password_hash` | Empreinte Argon2id du mot de passe |
| `created_at` | Date de création au format ISO |

### 9.3 Table `sessions`

| Colonne | Contenu |
| --- | --- |
| `token_hash` | Empreinte SHA-256 du jeton, clé primaire |
| `user_id` | Référence vers `users.id` |
| `expires_at` | Date d’expiration en millisecondes depuis l’époque Unix |

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : possede
    USERS {
        string id PK
        string name
        string username UK
        string password_hash
        string created_at
    }
    SESSIONS {
        string token_hash PK
        string user_id FK
        integer expires_at
    }
```

Deux tables supplémentaires conservent l’historique :

| Table | Colonnes principales |
| --- | --- |
| `conversations` | `id`, `user_id`, `title`, `created_at`, `updated_at`, `generation_id`, `generation_expires_at` |
| `messages` | `sequence`, `id`, `conversation_id`, `request_id`, `role`, `content`, `model`, `created_at` |

Un utilisateur possède plusieurs conversations. Une conversation possède plusieurs messages, ordonnés par `sequence`. La suppression d’une conversation supprime ses messages par clé étrangère. Le couple conversation/requête/rôle est unique pour empêcher les doublons. Les nouvelles tables sont ajoutées au démarrage sans effacer les utilisateurs existants.

Les fichiers SQLite et les éventuels fichiers WAL associés restent locaux et sont exclus de Git par `data/`.

### 9.4 `UsersService`

`findByUsername()` recherche l’utilisateur nécessaire à la connexion. Cette méthode retourne un enregistrement interne contenant le hash, qui ne doit pas être exposé au navigateur.

`create()` génère un UUID et insère un utilisateur avec une requête préparée. Une contrainte d’unicité protège le nom d’utilisateur, même en cas de créations concurrentes. Un nom déjà utilisé produit une erreur 409.

Lors du premier démarrage sur une ancienne base, `DatabaseService.migrateEmailAccounts()` renomme `email` en `username` dans une transaction. Chaque ancien compte reçoit un nom construit depuis la partie avant `@`, normalisée en minuscules. Les caractères non autorisés sont retirés, les noms courts sont complétés par `x` et les doublons reçoivent un suffixe numérique. Les clés utilisateurs restent identiques : mots de passe, sessions et conversations sont préservés. La migration n’est exécutée qu’une fois, quand l’ancienne colonne existe encore.

Les paramètres sont fournis séparément au SQL, par exemple `WHERE username = ?`, au lieu de concaténer les saisies dans la requête.

`PublicUser` limite la représentation publique à `id`, `name` et `username`. `UsersModule` exporte le service pour permettre son utilisation par `AuthModule`.

`UsersController` est actuellement vide : il ne fournit pas de liste publique des utilisateurs et ne définit pas encore de CRUD de profils.

## 10. Backend : authentification et sessions

### 10.1 `AuthModule`

Le module importe les utilisateurs et le limiteur de tentatives. Il fournit `AuthService` et `SessionGuard` et enregistre `OriginGuard` comme guard global avec `APP_GUARD`.

### 10.2 `AuthValidationPipe`

Ce pipe reçoit une valeur `unknown`, vérifie sa structure puis construit l’objet `Credentials`.

| Donnée | Traitement |
| --- | --- |
| Nom d’utilisateur (`username`) | 3 à 32 caractères ASCII : lettres, chiffres, points, tirets ou underscores ; espaces extérieurs supprimés et conversion en minuscules |
| Mot de passe | Chaîne de 1 à 128 caractères ; conservée sans suppression d’espaces |
| Nom | Chaîne nettoyée si fournie ; validation métier supplémentaire à l’inscription |
| `remember` | Booléen facultatif ; `false` par défaut |

La longueur minimale de 12 caractères est vérifiée par `AuthService.register()`. Le minimum de 1 dans le pipe commun permet de distinguer validation de forme et règles d’inscription.

### 10.3 `AuthController`

Exemple simplifié de déclaration :

```ts
@Post('login')
@HttpCode(200)
async login(@Body(AuthValidationPipe) input: Credentials) {
  // Vérification des identifiants puis ouverture de session.
}
```

`@Body(Pipe)` déclenche la validation. `@Req()` fournit la requête. `@Res({ passthrough: true })` permet d’écrire le cookie tout en laissant NestJS sérialiser l’objet retourné.

Les endpoints d’authentification déclarent `Cache-Control: no-store` sur leurs réponses traitées normalement. L’inscription retourne 201 ; la connexion et la déconnexion retournent 200.

L’inscription et la connexion sont chacune limitées à 10 requêtes par minute et par IP avec `ThrottlerGuard`. Le compteur actuel est en mémoire dans chaque processus.

### 10.4 `AuthService.register()` et `login()`

À l’inscription, le service valide le nom, vérifie la longueur du mot de passe, calcule un hash Argon2id puis appelle `UsersService.create()`.

À la connexion, il recherche le nom d’utilisateur et appelle `argon2.verify()`. Si le compte n’existe pas, une vérification sur un hash factice est quand même effectuée pour éviter un chemin immédiatement plus rapide. Les identifiants incorrects produisent le même message, que le compte existe ou non.

La réponse publique ne contient jamais `password_hash`.

### 10.5 `startSession()`

1. Révoque la session déjà présentée par ce navigateur, s’il y en a une.
2. Génère 32 octets aléatoires et les représente sous forme de 64 caractères hexadécimaux.
3. Calcule l’expiration et nettoie les sessions expirées.
4. Enregistre le hash SHA-256 du jeton et l’identifiant utilisateur.
5. Envoie le jeton original dans le cookie.

| Option | Cookie navigateur | Expiration côté serveur |
| --- | --- | --- |
| Sans « Se souvenir de moi » | Cookie de session, sans `Max-Age` | 8 heures maximum |
| Avec « Se souvenir de moi » | Cookie persistant avec `Max-Age` | 30 jours maximum |

Les navigateurs peuvent restaurer des cookies de session lors d’une restauration de session ; la limite côté serveur reste appliquée indépendamment.

Le cookie est HttpOnly et SameSite=Lax, avec `Path=/`. En production, il est aussi Secure et s’appelle `__Host-pfe_session`. En développement, il s’appelle `pfe_session`.

### 10.6 `currentUser()`, `readToken()` et `logout()`

`readToken()` extrait le cookie attendu et vérifie le format hexadécimal. `currentUser()` calcule son hash, cherche une session non expirée et retourne l’utilisateur associé.

`logout()` supprime la session en base puis demande au navigateur d’effacer le cookie. Supprimer uniquement le cookie côté navigateur ne remplacerait pas cette révocation côté serveur.

### 10.7 `SessionGuard`

Le guard appelle `currentUser()`. En l’absence de session valide, il lève une erreur 401. Sinon, il ajoute `user` à la requête.

Il protège `/api/auth/me` et le controller de chat. La protection du frontend ne remplace donc pas celle du backend.

### 10.8 `OriginGuard`

Pour une méthode autre que GET, HEAD ou OPTIONS, le guard exige un en-tête `Origin` égal à `FRONTEND_ORIGIN`. Une valeur différente ou absente produit 403.

Cette vérification vise notamment les requêtes de modification envoyées depuis un autre site avec des cookies de session. Elle s’applique aussi aux endpoints de connexion et de déconnexion. Un client manuel comme PowerShell doit fournir explicitement cet en-tête.

### 10.9 Parcours complet

```mermaid
sequenceDiagram
    participant R as React
    participant A as NestJS Auth
    participant D as SQLite
    R->>A: POST /api/auth/login (username, password)
    A->>D: Rechercher utilisateur
    A->>A: Vérifier Argon2id
    A->>D: Enregistrer hash du jeton de session
    A-->>R: user + Set-Cookie HttpOnly
    R->>A: GET /api/auth/me + cookie
    A->>D: Vérifier hash et expiration
    A-->>R: Utilisateur public
    R->>A: POST /api/auth/logout + cookie
    A->>D: Supprimer session
    A-->>R: Effacer cookie
```

## 11. Backend : chat et llama.cpp

### 11.1 `ChatModule` et `ChatController`

Le module importe l’authentification, déclare le controller et fournit le service. Le controller est protégé par `SessionGuard`.

`POST /api/chat` passe par la validation du corps, puis appelle `ChatService.sendMessage()` avec l’identifiant utilisateur. Ce service vérifie le propriétaire, prend un verrou temporaire, reconstruit le contexte, appelle `generateReply()` et sauvegarde le tour. Il retourne 200 avec un JSON de réponse.

Le controller crée un `AbortController` côté serveur. Si le client se déconnecte avant la fin, il annule l’appel vers llama.cpp. Les écouteurs ajoutés à la requête et à la réponse sont retirés dans `finally`.

### 11.2 `dto/chat-message.dto.ts`

```ts
export interface ChatMessageDto {
  role: 'user' | 'assistant';
  content: string;
}
```

Cette interface décrit le type des messages pour TypeScript. Une interface n’exécute pas de validation à l’exécution ; c’est `ChatValidationPipe` qui vérifie réellement le JSON reçu.

### 11.3 `ChatValidationPipe`

Le pipe exige `{ conversationId, requestId, message }`. Les deux identifiants doivent être des UUID, et le texte doit contenir entre 1 et 10 000 caractères avant la limite supplémentaire du contexte modèle. Les espaces extérieurs sont supprimés. Le champ `messages` est refusé : le client ne peut pas remplacer l’historique sauvegardé ou injecter un rôle système dans cet historique.

### 11.4 Persistance : `ConversationsService`

`list`, `get`, `messages`, `create` et `delete` gèrent les conversations de l’utilisateur connecté. Toute recherche par identifiant vérifie aussi `user_id` et retourne 404 si le propriétaire ne correspond pas.

`acquire()` réserve la conversation pour une seule génération à la fois, avec un bail SQLite de 150 secondes ; `release()` le libère après succès ou erreur. Une suppression ou une autre génération pendant ce bail renvoie 409. Le bail expire si le serveur s’interrompt.

`completedTurn()` retrouve un tour déjà enregistré avec le même `requestId`. Une nouvelle tentative du même texte retrouve la réponse sans dupliquer les messages ni relancer le modèle. Réutiliser cet identifiant avec un autre texte est refusé.

`saveTurn()` utilise `BEGIN IMMEDIATE`, insère les deux messages puis met à jour le titre et la date dans une transaction. Une erreur déclenche `ROLLBACK`. Un échec du modèle ou une annulation détectée avant la transaction ne laisse pas de message partiel en base. Si une annulation arrive après une sauvegarde réussie, les messages restent enregistrés et peuvent être rechargés.

`context()` conserve les paires récentes utilisateur/assistant, jusqu’à 12 anciens messages et 2800 octets UTF-8 de texte au total avec le nouveau message. Le nouveau message est limité à 2600 octets UTF-8. Cette estimation conservatrice protège le contexte Qwen actuel sans compter exactement les tokens. Les anciens messages restent dans la base même s’ils sont exclus du contexte envoyé au modèle.

### 11.5 `ChatService.generateReply()`

Le service lit le modèle et l’adresse llama.cpp depuis la configuration. Il refuse une génération si aucun modèle n’est configuré.

Il appelle l’endpoint llama.cpp `/v1/chat/completions` avec :

```json
{
  "model": "nom-du-modele-configure",
  "stream": false,
  "max_tokens": 512,
  "messages": [
    { "role": "system", "content": "Instructions du serveur" },
    { "role": "user", "content": "Bonjour" }
  ]
}
```

Le message système réel demande une réponse claire en français et interdit de prétendre avoir lu des documents non fournis. `stream: false` signifie que l’API attend la réponse complète.

Le délai côté serveur est de 120 secondes, légèrement inférieur au délai Axios de 130 secondes. `AbortSignal.any()` combine l’annulation du client et l’expiration du délai.

Le service extrait `choices[0].message.content`, vérifie le texte puis retourne `{ reply, model }`. Une réponse vide, un JSON invalide, un modèle absent et une connexion impossible sont distingués par leurs messages et statuts.

La génération est limitée à 512 tokens par réponse. Le serveur Qwen lancé ici dispose d’un contexte de 4096 tokens ; `ConversationsService.context()` limite le texte transmis tout en gardant l’historique complet en base.

## 12. Référence des endpoints

### 12.1 Liste

| Méthode | Endpoint | Session requise | Succès |
| --- | --- | --- | --- |
| GET | `/api/health` | Non | 200, état de l’application |
| POST | `/api/auth/register` | Non | 201, utilisateur et cookie |
| POST | `/api/auth/login` | Non | 200, utilisateur et cookie |
| GET | `/api/auth/me` | Oui | 200, utilisateur |
| POST | `/api/auth/logout` | Non ; révoque le cookie présenté | 200, confirmation |
| POST | `/api/chat` | Oui | 200, réponse et modèle |
| POST | `/api/conversations` | Oui | 201, conversation vide |
| GET | `/api/conversations` | Oui | 200, conversations de l’utilisateur |
| GET | `/api/conversations/:id/messages` | Oui | 200, conversation et messages |
| DELETE | `/api/conversations/:id` | Oui | 204, conversation supprimée |

Tous les POST et DELETE exigent aussi l’origine configurée, même lorsque la session n’est pas nécessaire.

### 12.2 Exemples de corps JSON

Inscription :

```json
{
  "name": "Ali",
  "username": "ali_test",
  "password": "UnMotDePasseLong123!"
}
```

Connexion :

```json
{
  "username": "test",
  "password": "PFE-Test-2026!",
  "remember": true
}
```

Réponse utilisateur :

```json
{
  "user": {
    "id": "identifiant-uuid",
    "name": "Compte Test",
    "username": "test"
  }
}
```

Conversation :

```json
{
  "conversationId": "UUID de conversation",
  "requestId": "UUID unique pour ce message",
  "message": "Quel est mon prénom ?"
}
```

### 12.3 Essai manuel dans PowerShell

Le backend doit fonctionner. Les commandes suivantes conservent le cookie reçu lors de la connexion :

```powershell
$headers = @{ Origin = 'http://localhost:5173' }
$credentials = @{
  username = 'test'
  password = 'PFE-Test-2026!'
  remember = $false
} | ConvertTo-Json

Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/login' -Method Post -ContentType 'application/json' -Headers $headers -Body $credentials -SessionVariable authSession

Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/me' -WebSession $authSession

$created = Invoke-RestMethod -Uri 'http://localhost:3000/api/conversations' -Method Post -Headers $headers -WebSession $authSession
$chatBody = @{ conversationId = $created.conversation.id; requestId = [guid]::NewGuid().ToString(); message = 'Bonjour !' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:3000/api/chat' -Method Post -ContentType 'application/json; charset=utf-8' -Headers $headers -Body $chatBody -WebSession $authSession

Invoke-RestMethod -Uri 'http://localhost:3000/api/auth/logout' -Method Post -Headers $headers -WebSession $authSession
```

### 12.4 Statuts d’erreur

| Statut | Cas principal |
| --- | --- |
| 400 | JSON ou données invalides |
| 401 | Identifiants incorrects ou session absente, invalide ou expirée |
| 403 | Origine absente ou non autorisée |
| 404 | Route inconnue |
| 409 | Nom d’utilisateur déjà utilisé, génération en cours ou identifiant de requête réutilisé avec un autre texte |
| 413 | Corps HTTP trop volumineux |
| 429 | Trop de tentatives de connexion ou d’inscription |
| 499 | Annulation détectée côté serveur ; un client déconnecté ne reçoit généralement plus cette réponse |
| 500 | Erreur interne inattendue |
| 502 | Réponse llama.cpp invalide ou erreur renvoyée par llama.cpp |
| 503 | Modèle non configuré ou serveur llama.cpp inaccessible |
| 504 | Délai llama.cpp dépassé |

## 13. Tests et vérifications

### 13.1 Backend

Depuis `backend` :

```powershell
npm test
```

La commande compile le backend puis lance les fichiers `tests/*.test.cjs` avec le test runner de Node.js. La suite comporte **21 tests**, dont des vérifications de persistance et d’isolation des conversations. `username-migration.test.cjs` vérifie aussi la conversion des anciens emails, les collisions de noms et la conservation des mots de passe, sessions et messages.

`auth.test.cjs` démarre une véritable application NestJS et une base SQLite temporaire. Il vérifie notamment : accès anonyme refusé, contrôle de l’origine, validation, inscription, hachage du mot de passe, contenu du cookie, doublons, mauvais identifiants, persistance après redémarrage, rotation des sessions, expiration, déconnexion, limite de tentatives et cookie de production.

`chat.test.cjs` ouvre des sessions de test et utilise un serveur llama.cpp simulé. Il vérifie la sauvegarde, la reconstruction du contexte, l’isolation entre utilisateurs, l’absence de doublons, les générations concurrentes, les annulations, les erreurs du modèle, le budget de contexte et la suppression en cascade. Le test de redémarrage dans `auth.test.cjs` vérifie aussi la conservation des conversations et messages sur disque.

Les fichiers `src/users/*.spec.ts` proviennent de la génération initiale NestJS. Ils utilisent Jest et `@nestjs/testing`, mais ces outils ne sont pas configurés ici. Ils sont exclus de la compilation et ne sont pas exécutés par `npm test`. La suite active se trouve dans `backend/tests`.

### 13.2 Frontend

Depuis `Frontend` :

```powershell
npm run build
npm run lint
```

La compilation Vite et ESLint ont réussi au dernier contrôle. La compilation produit `Frontend/dist`. Il n’existe pas actuellement de suite automatisée de tests du navigateur.

### 13.3 Compilation et lancement du backend compilé

```powershell
cd backend
npm run build
npm start
```

`npm start` exécute `dist/main.js`. Recompiler après modification des sources lorsqu’on utilise ce mode ; `start:dev` surveille les changements pendant le développement.

## 14. Dépannage

| Symptôme | Vérification et action |
| --- | --- |
| Frontend inaccessible | Lancer Vite dans `Frontend` ; vérifier que le port 5173 est disponible |
| « Impossible de joindre le backend » | Vérifier `http://localhost:3000/api/health` et le terminal NestJS |
| Erreur 403 après soumission | Vérifier que l’URL du navigateur correspond exactement à `FRONTEND_ORIGIN` ; `localhost` et `127.0.0.1` sont des origines différentes |
| Erreur 401 sur le chat | Revenir sur `/login` et ouvrir une nouvelle session |
| Erreur 409 à l’inscription | Utiliser une autre adresse ou se connecter au compte existant |
| Erreur 429 | Attendre la fin de la fenêtre de limitation des tentatives |
| Modèle non configuré | Renseigner `LLM_MODEL` puis redémarrer le backend |
| llama.cpp inaccessible | Démarrer llama.cpp ; vérifier `LLM_BASE_URL` et le port 8080 |
| Modèle introuvable | Comparer `LLM_MODEL` à la sortie de `Invoke-RestMethod http://127.0.0.1:8080/v1/models` |
| Compte de test introuvable | Vérifier le fichier désigné par `DATABASE_PATH` et le dossier de lancement ; le compte n’est pas préchargé dans une nouvelle base |
| Avertissement SQLite expérimental | Vérifier la version Node.js ; distinguer cet avertissement d’une véritable exception |
| Styles absents | Vérifier l’import de `index.css`, les directives Tailwind et le plugin Vite, puis recharger la page |

Les changements de configuration du serveur ou des fichiers d’environnement nécessitent généralement un redémarrage. Pour changer le port du frontend, adapter aussi `FRONTEND_ORIGIN` ; pour changer celui du backend, adapter le proxy Vite.

## 15. Limites actuelles et évolutions

### Fonctionnalités présentes

- Inscription et connexion par nom d’utilisateur et mot de passe.
- Session avec cookie HttpOnly, déconnexion et expiration.
- Conservation des comptes, sessions, conversations et messages dans SQLite.
- Validation du backend et protection du chat.
- Formulaires React, dossier API Axios et routes protégées.
- Conversation texte avec historique reconstruit côté serveur et contexte récent envoyé à llama.cpp.
- Liste, création, relecture et suppression des conversations dans la barre latérale.
- Annulation d’une génération et restitution du brouillon après un échec.

### Fonctionnalités encore absentes

- Réinitialisation de mot de passe.
- Gestion des rôles et administration des utilisateurs.
- Modification et suppression du profil via une API dédiée.
- Import, analyse et recherche dans des PDF ; le texte d’accueil ne signifie pas que cette fonction existe déjà.
- Pièces jointes fonctionnelles et réponse IA en streaming.
- Tests automatisés complets du navigateur.

Le chat propose désormais une barre latérale fixe sur ordinateur et un panneau superposé sur mobile, fermé au démarrage. Le menu mobile se ferme par clic à l’extérieur, avec Échap ou après sélection d’une conversation. Le clavier est limité au panneau pendant son ouverture et le contenu principal devient inactif.

La barre latérale filtre les conversations par titre et affiche leur date. Un écran d’accueil propose des questions qui remplissent le brouillon sans envoyer automatiquement de message. La saisie grandit jusqu’à une hauteur de 176 px et prévient avant l’envoi si le texte dépasse le budget UTF-8 du modèle. Le bouton de pièce jointe non fonctionnel a été retiré du chat.

Chaque réponse peut être copiée. Les messages identifient leur auteur. Un bouton permet de revenir aux derniers messages, et le défilement automatique respecte la lecture d’anciens messages. La suppression passe par une fenêtre de confirmation accessible. Les erreurs peuvent être fermées et le bouton d’envoi est remplacé par « Arrêter » pendant une génération.

Pour un déploiement, prévoir le routage React pour les URL profondes, l’acheminement `/api` vers NestJS, HTTPS, l’origine exacte de production et un volume persistant pour SQLite. Avec plusieurs processus backend, le compteur de tentatives actuellement en mémoire doit être remplacé par un stockage partagé. Les sauvegardes doivent prendre en compte les données SQLite.

Le dernier audit npm du backend signalait trois vulnérabilités modérées dans les dépendances de développement de la CLI NestJS. Ce constat ne remplace pas un nouvel audit avant un déploiement.

### Où ajouter du code ensuite ?

| Besoin | Emplacement principal |
| --- | --- |
| Nouvel appel HTTP du frontend | `Frontend/src/api/` |
| Nouvel écran | `Frontend/src/pages/` puis `routes/AppRoutes.jsx` |
| Modifier l’état partagé de connexion | `Frontend/src/auth/AuthProvider.jsx` |
| Modifier le parcours du chat | `Frontend/src/pages/Chat.jsx` |
| Ajouter une route backend | Controller du module concerné |
| Ajouter une règle métier | Service du module concerné |
| Valider une nouvelle entrée | Pipe et types associés |
| Modifier le schéma SQLite | `backend/src/database/database.service.ts`, avec une stratégie de migration pour les bases déjà créées |
| Modifier les instructions ou l’appel IA | `backend/src/chat/chat.service.ts` |

Une modification de schéma ne se résume pas toujours à modifier `CREATE TABLE IF NOT EXISTS` : une table déjà existante conserve sa structure. Il faudra introduire des migrations lorsque le schéma évoluera.

## Administration des utilisateurs

Le tableau de bord est accessible à l’adresse http://localhost:5173/dashboard. Un administrateur est redirigé vers cette page après la connexion ; un lien « Administration des comptes » apparaît aussi dans le chat.

### Comptes et autorisations

- Chaque utilisateur possède un rôle `user` (lecteur) ou `admin` (administrateur) et un état `is_active`.
- Les comptes déjà présents restent lecteurs et activés lors de la migration SQLite.
- L’inscription publique crée toujours un lecteur, même si une requête essaie de fournir le rôle administrateur.
- `SessionGuard` vérifie la session, puis `AdminGuard` vérifie le rôle en base de données pour chaque route de gestion.
- Désactiver un compte supprime ses sessions et empêche sa connexion. Réactiver le compte lui permet de se reconnecter.
- Un administrateur ne peut pas supprimer ou désactiver son propre compte. Cela conserve au moins l’administrateur connecté.
- Supprimer un compte supprime également ses sessions, conversations et messages grâce aux clés étrangères SQLite.
- « Sessions ouvertes » signifie qu’une session non expirée existe ; ce compteur n’indique pas une présence en temps réel. Le bouton Actualiser met les données à jour.

### Organisation du code

`backend/src/users/users.service.ts` conserve la création et la recherche des utilisateurs utilisées par l’authentification. `users-admin.service.ts` gère les opérations administratives et l’import. `users.controller.ts` expose les routes protégées. `UsersAdminModule` importe `AuthModule` et `UsersModule`, ce qui évite une dépendance circulaire entre les utilisateurs et l’authentification.

`Frontend/src/api/users.api.js` centralise les appels Axios. `Frontend/src/pages/Dashboard.jsx` affiche les compteurs, la recherche, les comptes et les fenêtres de création/suppression. Les mots de passe ne sont jamais affichés dans la liste des comptes.

| Méthode | Route sous /api | Fonction |
| --- | --- | --- |
| GET | /users | Liste des comptes, rôles, états et sessions |
| POST | /users | Création d’un compte lecteur ou administrateur |
| PATCH | /users/:id/status | Activation/désactivation avec { isActive: boolean } |
| DELETE | /users/:id | Suppression définitive |
| GET | /users/import/template | Téléchargement du modèle Excel |
| POST | /users/import/preview | Vérification du fichier multipart dans le champ file |
| POST | /users/import | Création des lignes validées avec { rows: [...] } |

Toutes ces routes sont réservées aux administrateurs. Les mutations exigent aussi l’origine frontend autorisée.

### Import Excel

1. Télécharger « Modèle Excel » depuis le tableau de bord.
2. Compléter la première feuille, sans changer les en-têtes : `nom`, `nom_utilisateur`, `mot_de_passe`. Saisir des cellules texte ; les formules ne sont pas acceptées.
3. Choisir le fichier .xlsx (2 Mo et 100 comptes maximum).
4. Consulter l’aperçu et corriger toutes les erreurs éventuelles.
5. Confirmer la création. Aucun compte n’est créé pendant l’aperçu.

Les noms d’utilisateur contiennent 3 à 32 lettres, chiffres, points, tirets ou underscores. Ils sont normalisés en minuscules. Les mots de passe contiennent 12 à 128 caractères. Les doublons sont vérifiés dans le fichier et dans la base. Tous les comptes importés ont le rôle lecteur. Le serveur revalide les lignes à la confirmation et réalise les insertions dans une transaction : une erreur annule tout le lot. Les mots de passe sont hachés avec Argon2id avant insertion.

Le fichier contient les mots de passe initiaux en clair : le protéger et communiquer les accès individuellement. Aucun fichier importé n’est enregistré sur disque par l’application.

### Création initiale de l’administrateur

Un compte `admin` distinct a été créé dans la base locale. Son mot de passe aléatoire a été communiqué séparément et n’est pas enregistré dans ce guide.

Pour initialiser une nouvelle base, depuis le dossier backend :

```powershell
npm run build
node scripts/create-admin.cjs
```

Le script affiche un mot de passe aléatoire une seule fois à sa création. Il refuse d’écraser un compte `admin` existant et n’est jamais exécuté automatiquement au démarrage.

### Vérification

`npm test` dans backend vérifie notamment le refus d’accès aux lecteurs, les rôles, la désactivation des sessions, les protections du compte connecté et l’import Excel. Dans Frontend, `npm run lint` et `npm run build` vérifient le code et la compilation. La dépendance UUID d’ExcelJS est remplacée par une version corrigée compatible avec son utilisation de UUID v4.

## Mise à jour : comptes créés uniquement par un administrateur

L’inscription publique a été supprimée : POST /api/auth/register n’existe plus et la page /register redirige vers /login. La page de connexion demande de contacter l’administrateur. La création reste disponible dans le tableau de bord administrateur, individuellement ou par Excel.

Chaque nouveau compte possède must_change_password = 1, y compris après un import Excel. Le mot de passe fourni par l’administrateur est un mot de passe initial. Lors de la première connexion, le frontend impose /change-password. SessionGuard bloque aussi les API métier tant que le changement n’est pas fait : une simple manipulation du navigateur ne suffit pas à contourner cette étape.

POST /api/auth/password exige une session valide, l’origine autorisée, le mot de passe actuel et un nouveau mot de passe de 12 à 128 caractères différent du précédent. Après validation et hachage Argon2id, le serveur enregistre le nouveau mot de passe, retire l’obligation de changement et révoque toutes les sessions du compte dans une transaction. L’utilisateur doit ensuite se reconnecter. Le nombre de tentatives est limité.

Les comptes qui existaient avant cette mise à jour conservent leur accès ; l’obligation concerne les nouveaux comptes. Le tableau de bord indique les comptes dont le mot de passe initial reste à changer. Cette section remplace les passages précédents décrivant une inscription publique.

## Gestion des PDF par catégories

Dans le tableau de bord, choisir « Documents PDF » dans le menu d’administration.

1. Cliquer sur « Nouvelle catégorie » et saisir un nom (par exemple Histoire militaire).
2. Ouvrir le dossier créé.
3. Sélectionner les PDF puis cliquer sur « Importer ». Une sélection contient au maximum 20 fichiers, de 20 Mo maximum chacun.
4. Les documents apparaissent dans le dossier, avec leur nom, leur taille et leur date. La recherche filtre le dossier ouvert.
5. Télécharger un document ou demander sa suppression avec confirmation. Une catégorie peut être renommée ; elle doit être vide pour pouvoir être supprimée.

Les importations multiples se font fichier par fichier. Les réussites sont conservées ; les échecs sont indiqués et restent disponibles pour une nouvelle tentative.

### Organisation et stockage

- Frontend/src/components/DocumentsPanel.jsx : interface des dossiers, documents et formulaires.
- Frontend/src/api/documents.api.js : appels Axios et téléchargements.
- backend/src/documents/documents.controller.ts : routes privées, SessionGuard puis AdminGuard.
- backend/src/documents/documents.service.ts : catégories, fichiers et stockage.
- backend/src/documents/documents.module.ts : module NestJS importé par AppModule.
- SQLite : document_categories et documents conservent les noms, identifiants, catégories, tailles et dates.
- Sur disque : DOCUMENTS_PATH/<identifiant-catégorie>/<identifiant-document>.pdf. Sans configuration, le dossier documents est créé à côté de la base SQLite. La configuration d’exemple utilise backend/data/documents.

Les identifiants générés par le serveur servent de noms de dossiers et de fichiers : un nom fourni par l’utilisateur n’est jamais utilisé comme chemin disque. Renommer une catégorie change son libellé sans déplacer ni perdre ses PDF. Les fichiers restent privés, ne sont pas servis comme ressources publiques, et leur téléchargement exige un administrateur connecté. Sauvegarder ensemble la base SQLite et le dossier DOCUMENTS_PATH.

### API (préfixe /api/documents)

| Méthode | Route | Fonction |
| --- | --- | --- |
| GET | /categories | Liste des catégories, nombre de PDF et volume |
| POST | /categories | Créer une catégorie avec { name } |
| PATCH | /categories/:id | Renommer avec { name } |
| DELETE | /categories/:id | Supprimer une catégorie vide |
| GET | /categories/:id/files | Liste des PDF du dossier |
| POST | /categories/:id/files | Import multipart, champ file |
| GET | /:id/download | Télécharger un PDF |
| DELETE | /:id | Supprimer un PDF |

Le backend contrôle l’extension PDF, l’en-tête du fichier, son marqueur de fin et la limite de 20 Mo. Ces contrôles vérifient le format apparent ; ils ne constituent pas une analyse antivirus. Le téléchargement utilise une pièce jointe et l’en-tête nosniff.

Cette partie organise et conserve les documents. L’extraction du texte, l’indexation et la recherche des passages pour les réponses du chatbot ne font pas partie de ce module.

### Vérifications

Le test backend/tests/documents.test.cjs vérifie les droits administrateur, le contrôle de l’origine, les fichiers refusés, la limite de taille, la création et le renommage des catégories, le refus de suppression des catégories non vides, les téléchargements et la persistance après redémarrage. La suite backend comporte désormais 23 tests.

## Sous-dossiers des documents

Pour créer un sous-dossier : ouvrir Dashboard > Documents PDF, entrer dans une catégorie, puis cliquer sur « Nouveau sous-dossier ». Saisir le nom et enregistrer. Un sous-dossier peut à son tour contenir des PDF et d’autres sous-dossiers.

Le fil d’Ariane permet de cliquer sur un dossier ancêtre. « Dossier parent » remonte d’un niveau. Le champ de recherche filtre les PDF et les sous-dossiers du niveau courant. Les compteurs de documents et de taille d’un dossier concernent ses PDF directs ; les statistiques générales additionnent tous les dossiers.

Le champ parent_id, ajouté sans déplacer les documents existants, relie les dossiers dans SQLite. POST /api/documents/categories accepte maintenant { name, parentId } ; parentId est nul ou absent pour une catégorie racine. Les noms des dossiers restent uniques dans toute la bibliothèque.

Les fichiers sont physiquement enregistrés dans DOCUMENTS_PATH/<catégorie>/<sous-dossier>/<document>.pdf, avec les identifiants générés par le serveur. Renommer un dossier modifie uniquement son libellé. Un dossier contenant des PDF ou des sous-dossiers ne peut pas être supprimé.

Les tests vérifient plusieurs niveaux de dossiers, les chemins sur disque, les téléchargements après redémarrage et la protection des dossiers non vides.

## Consultation des documents par les utilisateurs

La page /documents est accessible aux utilisateurs connectés depuis « Consulter les documents » dans le chat. Elle propose la navigation dans les catégories et sous-dossiers, la recherche par nom au niveau courant, la lecture des PDF dans une fenêtre et leur téléchargement. Si le navigateur ne propose pas de lecteur PDF intégré, des liens permettent d’ouvrir le fichier dans un autre onglet ou de le télécharger.

Les routes GET /api/documents/categories, GET /categories/:id/files, GET /:id/view et GET /:id/download exigent une session valide. Les nouveaux comptes doivent avoir terminé leur changement obligatoire de mot de passe. GET /:id/view sert le contenu PDF sans pièce jointe, avec cache désactivé, nosniff et intégration autorisée uniquement sur la même origine.

Les créations, imports, renommages et suppressions exigent toujours AdminGuard côté backend. La page lecteur utilise DocumentsPanel en lecture seule et ne présente pas ces actions. La gestion complète reste dans le dashboard administrateur. Cette section remplace les indications précédentes limitant les téléchargements aux administrateurs.

Les tests couvrent la lecture et le téléchargement par un lecteur, le refus d’accès anonyme, le refus des mutations par un lecteur et la consultation des PDF dans les sous-dossiers après redémarrage.

## Modification volontaire du mot de passe

Le lien « Modifier mon mot de passe » est accessible depuis le chat, l’espace Documents et le dashboard. La page /change-password sert au changement obligatoire à la première connexion comme au changement volontaire ultérieur. L’utilisateur saisit son mot de passe actuel, le nouveau (12 à 128 caractères, différent de l’actuel) et sa confirmation.

La même API protégée POST /api/auth/password vérifie le mot de passe actuel et utilise exclusivement l’identité de la session, jamais un identifiant de compte envoyé dans le formulaire. Toutes les sessions sont révoquées après la modification. La page de connexion affiche une confirmation et demande le nouveau mot de passe. L’utilisateur peut annuler une modification volontaire ; le changement initial obligatoire reste imposé.

## Mot de passe initial choisi par l’administrateur

Le minimum de 12 caractères est supprimé lors de la création administrative, pour les comptes individuels comme pour l’import Excel. Le mot de passe initial reste obligatoire et limité à 128 caractères. Le changement à la première connexion reste obligatoire ; le nouveau mot de passe personnel conserve la règle de 12 à 128 caractères. Cette règle remplace les anciennes indications concernant la longueur du mot de passe initial.
