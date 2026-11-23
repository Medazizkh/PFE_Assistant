# Backend PFE Assistant — NestJS

Backend TypeScript avec modules, controllers, services, injection de dépendances et validation des requêtes.

## Démarrage

### Serveur du modèle Qwen

Depuis le dossier contenant `llama-server.exe` :

```powershell
.\llama-server.exe --model ..\models\qwen\qwen2.5-3b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080 --ctx-size 4096
```

Laisser ce terminal ouvert. Le backend appelle `POST http://127.0.0.1:8080/v1/chat/completions` et extrait `choices[0].message.content`. Le frontend conserve le même endpoint NestJS `/api/chat`.

`LLM_BASE_URL` ne doit pas contenir `/v1` : le service ajoute le chemin complet. `LLM_MODEL` contient l’identifiant du modèle, pas son URL. Le fichier `.env.example` fournit la configuration du modèle GGUF local actuel. Modifier `.env.local`, puis redémarrer NestJS pour appliquer une nouvelle configuration.

Le contexte du modèle lancé ici est de 4096 tokens. Le backend limite le contexte récent à 2800 octets UTF-8, en gardant des paires utilisateur/assistant complètes (12 anciens messages au maximum). Le message courant ne peut pas dépasser 2600 octets UTF-8. Ce budget conservateur ne constitue pas une mesure exacte de tokens. Chaque réponse est limitée à 512 tokens. L’historique complet reste sauvegardé, même si seule une partie est envoyée au modèle.

Node.js 22.13 ou plus récent (Node.js 24 conseillé). Le module SQLite intégré peut afficher un avertissement expérimental selon la version de Node.

```powershell
cd backend
npm install
Copy-Item .env.example .env.local
npm run start:dev
```

API : `http://localhost:3000/api`. État du serveur : `GET /api/health`.

Pour la génération de réponses, démarrer llama.cpp et renseigner `LLM_MODEL` dans `.env.local` avec un nom affiché par `Invoke-RestMethod http://127.0.0.1:8080/v1/models`. Le serveur démarre sans modèle configuré, mais le chat renvoie alors une erreur 503 explicite.

Lancer le frontend dans un autre terminal avec `cd Frontend` puis `npm run dev`. Son proxy transmet `/api` au backend sur le port 3000. Le proxy Vite est destiné au développement ; prévoir le routage équivalent en production.

## Organisation

```text
src/
  main.ts                         démarrage et port
  app.ts                          configuration HTTP
  app.module.ts                   module principal et health
  common/api-exception.filter.ts  format JSON des erreurs
  chat/
    chat.module.ts                assemblage du chat
    chat.controller.ts            POST /api/chat et annulation
    chat.service.ts               génération llama.cpp
    chat-validation.pipe.ts       validation et normalisation
    dto/chat-message.dto.ts       contrat des messages
```

## API chat

`POST /api/chat` nécessite une session utilisateur valide.

```json
{"conversationId":"UUID de conversation","requestId":"UUID unique de requête","message":"Bonjour"}
```

Réponse : `{ "reply": "Bonjour !", "model": "nom-du-modele", "conversation": { ... }, "messages": [ ... ] }`. Les deux messages du tour sont retournés.

Créer d’abord une conversation avec `POST /api/conversations`. Le frontend envoie uniquement son identifiant, le nouveau texte et un `requestId` généré avec `crypto.randomUUID()`. L’ancien format `{ messages: [...] }` est refusé : l’historique est reconstruit depuis SQLite et appartient à l’utilisateur authentifié.

Limites : contrôle de forme à 10 000 caractères puis limite modèle à 2600 octets UTF-8 par nouveau message ; corps JSON de 1 Mo. Délai llama.cpp : 120 secondes. Les erreurs renvoient `{"error":"..."}` : 400 pour une entrée invalide, 404 pour une conversation absente ou appartenant à un autre utilisateur, 409 pour une génération déjà en cours, 413 pour un corps trop volumineux, 502 pour une réponse llama.cpp invalide, 503 pour un service indisponible ou une configuration manquante, 504 pour un délai dépassé.

## Historique des conversations

Les nouvelles tables `conversations` et `messages` sont créées automatiquement dans la base existante, sans effacer les comptes.

| Endpoint | Fonction |
| --- | --- |
| `POST /api/conversations` | Créer une conversation vide |
| `GET /api/conversations` | Lister les conversations de l’utilisateur, les plus récentes d’abord |
| `GET /api/conversations/:id/messages` | Charger la conversation et ses messages ordonnés |
| `DELETE /api/conversations/:id` | Supprimer la conversation et ses messages (204) |

Chaque route vérifie la session et le propriétaire. Le titre est créé depuis les 80 premiers caractères du premier message réussi. Un tour utilisateur/assistant est sauvegardé dans une seule transaction après génération réussie. En cas d’échec ou d’annulation avant cette sauvegarde, aucun message partiel n’est conservé. Un verrou SQLite temporaire empêche les générations et suppressions concurrentes sur une conversation ; il expire après 150 secondes si le processus s’interrompt.

Réutiliser le même `requestId` pour réessayer le même message évite une nouvelle génération et des doublons si la réponse précédente avait déjà été sauvegardée. Si le texte change, générer un nouvel identifiant.

Dans React, la barre latérale permet de créer, ouvrir et supprimer une conversation. L’identifiant de la conversation sélectionnée est retenu dans `sessionStorage`, par utilisateur. Les messages restent dans SQLite et sont rechargés au retour sur la page ; en l’absence de sélection valide, la conversation la plus récente est ouverte. Les échanges antérieurs à l’ajout de cette fonctionnalité, uniquement en mémoire, ne sont pas récupérables.

La lecture de PDF et le streaming ne sont pas implémentés.

## Authentification

Les utilisateurs et sessions sont sauvegardés dans SQLite (`data/pfe.sqlite`, exclu de Git). `DATABASE_PATH` permet de changer le chemin. Le dossier et les tables sont créés au démarrage. Les mots de passe sont hachés avec Argon2id ; seules les empreintes SHA-256 des jetons de session sont stockées.

| Endpoint | Corps / résultat |
| --- | --- |
| `POST /api/auth/register` | `{ "name": "Ali", "username": "ali_test", "password": "au moins 12 caractères" }` → `{ "user": { "id", "name", "username" } }` et session ouverte |
| `POST /api/auth/login` | `{ "username", "password", "remember": false }` → utilisateur et nouvelle session |
| `GET /api/auth/me` | Utilisateur connecté, ou 401 |
| `POST /api/auth/logout` | Révocation de la session et suppression du cookie |

La session est transmise dans un cookie HttpOnly, SameSite=Lax, valable au maximum 8 heures. « Se souvenir de moi » crée une session et un cookie persistants pendant 30 jours. Une nouvelle connexion révoque la session précédente du même navigateur. Les réponses ne contiennent jamais le mot de passe ni son empreinte.

Les requêtes de modification doivent porter l’en-tête `Origin` égal à `FRONTEND_ORIGIN` (par défaut `http://localhost:5173`). Cette vérification protège aussi la connexion et la déconnexion contre les requêtes provenant d’un autre site. Pour les tests manuels avec un client HTTP, ajouter cet en-tête et conserver le cookie reçu.

Le frontend expose `/register` et `/login`, puis protège `/chat` et `/dashboard`. Le chat est également protégé côté backend. Les tentatives d’inscription et de connexion sont limitées à 10 par minute et par IP, avec un compteur en mémoire par processus.

L’inscription et la connexion utilisent `username` : 3 à 32 caractères parmi les lettres ASCII, chiffres, `.`, `_` et `-`. Les espaces extérieurs sont retirés et le nom est converti en minuscules. Le nom d’affichage `name` reste un champ distinct.

Les bases existantes sont migrées automatiquement au démarrage : la colonne `email` est renommée en `username`, puis les anciens emails sont convertis à partir de la partie située avant `@`. Un suffixe `-2`, `-3`, etc. évite les collisions, et un nom trop court est complété par `x`. Les identifiants utilisateurs, mots de passe, sessions et conversations sont conservés. Par exemple, `test@pfe.local` devient `test` (sauf collision avec un compte plus ancien). Le mot de passe du compte de test reste `PFE-Test-2026!`.

En production, définir `NODE_ENV=production`, `FRONTEND_ORIGIN` avec l’origine HTTPS exacte, conserver `/api` sous la même origine que le frontend et stocker le fichier SQLite sur un volume persistant. Le cookie devient Secure et porte le préfixe `__Host-`. La réinitialisation du mot de passe n’est pas encore implémentée.

## Vérifications et production

```powershell
npm test
npm run build
npm start
```

Les tests lancent une véritable application NestJS et un serveur llama.cpp simulé sur des ports temporaires.
