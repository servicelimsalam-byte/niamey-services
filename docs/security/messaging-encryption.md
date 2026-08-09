# Chiffrement de bout en bout de la messagerie — Niamey Services

> Version : 2.0 — Statut : implémenté (migrations `000008_messaging_e2ee.sql` +
> `000009_messaging_e2ee_v2.sql`, module `src/features/messaging/crypto/`)
> Date : 2026-08-09

Ce document décrit le modèle de menace, les primitives cryptographiques,
l'architecture de clés et **les garanties réellement obtenues** (et leurs
limites) du chiffrement de bout en bout de la messagerie (client ↔ prestataire,
par mission).

Ce protocole n'est **pas** une messagerie de type Signal (pas de Double Ratchet,
pas de X3DH complet avec prekeys signés, pas de key transparency). C'est un
protocole **X3DH-lite par message** construit sur des primitives auditées, qui
fournit des garanties réelles et documentées, listées section 3.

---

## 1. Objectif

Le contenu des conversations (texte, photos, documents, messages vocaux) ne doit
**jamais** être lisible par le serveur (Supabase/PostgreSQL), par un opérateur de
base de données, ni par un tiers ayant un accès lecture à la base ou au Storage.
Seuls les deux participants de la conversation peuvent déchiffrer les échanges.

Ni les clés privées d'identité, ni les clés de session éphémères, ni les clés de
message, ni les clés de fichiers ne sont stockées en clair dans Supabase.
Supabase ne stocke que des ciphertexts, des nonces, des enveloppes de clés
(clés chiffrées) et des clés publiques.

## 2. Threat model (modèle de menace)

### Acteurs considérés

| Acteur | Pouvoirs |
|---|---|
| Utilisateur A / B (participants) | Légitime : lit et envoie les messages de leur mission |
| Administrateur Niamey Services | Accès lecture/écriture aux tables via RLS admin, audit |
| Opérateur Supabase / attaquant avec dump SQL | Accès lecture complet à la base |
| Attaquant Storage | Accès au bucket `chat-media` |
| Attaquant réseau (realtime / API) | Interception des payloads transmis |
| Attaquant « clé d'identité volée » | Possède la clé privée d'identité X25519 d'un participant |
| Attaquant « appareil volé » | Possède l'appareil (et donc SecureStore) d'un participant |

### Menaces couvertes

| Menace | Contre-mesure | Garantie |
|---|---|---|
| Lecture de la base (dump SQL, opérateur) | Contenu chiffré AES-256-GCM ; clés privées jamais sur le serveur | **DB-confidentiality** : garantie |
| Accès Storage non autorisé | Bucket privé + policies RLS participation + URLs signées temporaires | **Storage-confidentiality** : garantie |
| Interception réseau / realtime | TLS ; payloads chiffrés avant envoi ; realtime ne transporte que ciphertext + métadonnées | **Transport/realtime** : garantie |
| Message altéré en transit / en base | AEAD AES-GCM (tag 128 bits) + AAD lié au contexte | **Intégrité** : garantie |
| Message déplacé vers une autre mission/conversation | AAD = (version, mission, message, expéditeur) — toute ré-affectation échoue | **Liaison au contexte** : garantie |
| Rejeu / duplication d'un message | Id de message généré par le client, entré dans l'AAD ; serveur idempotent (`ON CONFLICT`) | **Replay** : garantie |
| Forge de message au nom d'un participant | Dérivation de clé incluant la clé d'identité privée de l'expéditeur + `sender_id` imposé par RLS | **Authentification de l'expéditeur** : garantie |
| Changement silencieux de clé d'un correspondant | Fingerprint + « safety number » affichés ; tout changement exige confirmation explicite | **Authentification de clé** : partielle (TOFU — voir hors périmètre) |
| Compromission future des clés d'identité | Clés de session éphémères par mission + clé éphémère par message, supprimées après usage | **Forward secrecy** : partielle (voir 3.2) |
| Relecture de l'historique par l'expéditeur | Enveloppe de relecture chiffrée avec la clé de stockage locale | Limite documentée (3.3) |
| Vol de l'appareil | Clés privées dans `expo-secure-store` (Keychain/Keystore) | **At-rest** : garantie du SecureStore |

### Menaces hors périmètre

- Un participant peut copier/partager un message qu'il déchiffre légitimement.
- Un participant peut envoyer un message illisible (déni de lecture) — pas une fuite.
- Un attaquant ayant compromis **l'appareil** (accès SecureStore) obtient les clés
  privées : aucune solution logicielle ne protège contre un appareil compromis.
- Le trafic réseau avec un proxy TLS installé sur l'appareil peut être observé.
- L'administrateur ne peut **pas** lire le contenu chiffré : il n'existe aucune
  « clé admin » de déchiffrement (décision produit, section 10).
- **MITM serveur (substitution de clés)** : les clés de session et les clés
  d'identité sont publiées via des colonnes/RPC contrôlées par le serveur, sans
  signature ni key transparency. Un serveur (ou un attaquant avec écriture en
  base) peut substituer ces clés publiques et intercepter les messages en
  dérivation de son propre côté → MITM complet. Les fingerprints TOFU
  (`safetyNumber`, bannière de sécurité) permettent de **détecter** une clé
  substituée ou changée, pas de l'empêcher cryptographiquement. Ce compromis
  est identique à celui des messageries sans key transparency (TOFU pur).

## 3. Security guarantees (garanties réellement obtenues)

### 3.1 Garanties pleines

1. **DB-confidentiality** : un dump SQL ne révèle que des ciphertexts, des
   nonces, des clés publiques et des enveloppes. Aucune clé privée, aucune clé
   de message, aucune clé de session en clair.
2. **Storage-confidentiality** : le bucket est privé ; l'accès passe par des
   URLs signées (TTL 10 min) dont la génération est filtrée par RLS
   (participation à la mission). Les fichiers stockés sont des ciphertexts.
3. **Realtime ne transporte que du chiffré** : la publication realtime de la
   table `messages` n'expose que des colonnes ciphertext + métadonnées
   (les nouvelles lignes ont `body = NULL`). Aucun plaintext n'est publié.
4. **Intégrité authentifiée (AEAD)** : toute altération du ciphertext, de l'IV
   ou de l'AAD est détectée au déchiffrement.
5. **Liaison au contexte (AAD)** : `AAD = "ns-e2ee-v2|version|mission|message|expéditeur"`.
   Un ciphertext ne peut pas être déplacé vers une autre mission, un autre
   message, ou attribué à un autre expéditeur sans échec de déchiffrement.
6. **Replay / idempotence** : l'id du message est généré par le client avant le
   chiffrement et entre dans l'AAD ; le serveur insère avec cet id et ignore
   tout doublon (`ON CONFLICT (id) DO NOTHING`, retour de la ligne existante).
7. **Authentification de l'expéditeur** : la clé de message est dérivée de
   `X25519(eph_expéditeur, session_destinataire) ∥ X25519(identité_expéditeur,
   session_destinataire)`. Le second terme exige la clé privée d'identité de
   l'expéditeur — le serveur (ni personne sans cette clé) ne peut pas forger un
   message valide au nom d'un participant.
8. **Notifications in-app sans contenu** : `send_message` n'émet aucune
   notification contenant le corps du message (le flux push natif n'est pas
   câblé — configuration externe requise, voir section 12).

### 3.2 Forward secrecy — garantie PARTIELLE (documentée honnêtement)

La v1 utilisait une clé de conversation **statique** dérivée des clés
d'identité : compromettre les clés d'identité déchiffrait tout l'historique.
La v2 corrige ce point :

```
clé_de_message = HKDF-SHA256(
    ikm  = X25519(eph_expéditeur, session_destinataire)  // éphémère, jamais stocké
         ∥ X25519(identité_expéditeur, session_destinataire)
    salt = SHA256(mission_id)
    info = "niamey-services-e2ee-v2|<expéditeur>|<message>|<version>"
    len  = 32
)
```

- La **clé éphémère par message** est générée, utilisée, puis **détruite** :
  elle n'est jamais écrite sur disque. Un attaquant qui obtient ultérieurement
  les clés d'identité ne peut pas re-dériver les clés de message passées.
- La **clé de session de mission** est éphémère : une paire X25519 générée par
  appareil pour chaque mission, dont la clé privée vit dans SecureStore et est
  supprimée à la fin de la mission (fonction `deleteMissionSessionKey`).
- **Limite** : si l'appareil est compromis (SecureStore lu), les clés de
  session et d'identité sont volées → tout l'historique local devient lisible.
  La forward secrecy protège contre la compromission *ultérieure* des clés
  d'identité (vol de clé, dump serveur, extraction ciblée), pas contre la
  compromission de l'appareil lui-même. Pas de post-compromise security
  automatique : après une compromission, il faut **faire tourner** les clés
  (nouvelle identité / nouvelle session, voir section 6).

### 3.3 Relecture par l'expéditeur — limite documentée

Pour que l'expéditeur puisse relire ses propres messages, la clé de message est
**enveloppée** (`sender_key_wrap`) avec une clé de stockage locale aléatoire
(`expo-secure-store`), stockée dans la ligne du message. Le serveur possède
l'enveloppe mais pas la clé de stockage → il ne peut pas l'ouvrir.

**Limite** : la relecture n'est possible que sur l'appareil qui possède la clé
de stockage. Une compromission de la clé de stockage (appareil) expose les
messages **envoyés** par cet appareil — cohérent avec la menace « appareil
compromis » (section 2).

## 4. Primitives cryptographiques

Toutes les primitives proviennent de bibliothèques auditées, **pas de crypto
maison** :

| Usage | Primitive | Bibliothèque |
|---|---|---|
| Échange de clés | X25519 (ECDH) | `@noble/curves/ed25519` (export `x25519`) v1.x |
| Dérivation de clé | HKDF-SHA256 (RFC 5869) | `@noble/hashes/hkdf` + `sha256` v1.x |
| Chiffrement authentifié | AES-256-GCM (AEAD, AAD supporté) | `@noble/ciphers/aes` (export `gcm`) v1.x |
| Empreintes | SHA-256 | `@noble/hashes/sha256` |
| Aléa / UUID v4 | CSPRNG système + `randomUUID` | `expo-crypto` |
| Stockage des clés privées | SecureStore natif | `expo-secure-store` |

Les versions 1.x des paquets `@noble/*` sont dual (CJS + ESM), compatibles
Metro (Expo SDK 56) et Jest, sans dépendance native.

## 5. Protocol versioning (versionnage)

- Colonne `messages.crypto_version` : `1` = legacy v1 (clé de conversation
  statique, migrations ≤ 000008), `2` = v2 (X3DH-lite par message, ≥ 000009).
- L'**AAD** inclut la version : un ciphertext v2 ne peut pas être interprété
  comme v1 et inversement.
- Le client déchiffre selon la version de chaque ligne (lecture de l'historique
  legacy possible). Les **nouveaux envois sont toujours v2** : les RPC
  `send_message` / `edit_message` exigent `crypto_version = 2` et une clé
  éphémère (`sender_eph_pub`) ; le plaintext est rejeté.
- Toute évolution future (v3, etc.) ajoutera un numéro de version, sans casser
  la lecture des messages existants.

## 6. Key lifecycle (cycle de vie des clés)

### 6.1 Clé d'identité (X25519 statique, par compte et par appareil)

- Générée à la première utilisation (`ensureIdentityKeyPair(userId)`), clé
  SecureStore `niamey.e2ee.identity.<userId>` (base64 de la clé privée).
- La clé **publique** est publiée sur `profiles.public_key` via la RPC
  `set_public_key` (SECURITY DEFINER, auditée). `public_key_changed_at` est
  enregistré — détection de changement (multi-appareil).
- **Rotation** : manuelle et documentée. Après une compromission, générer une
  nouvelle identité (réinstallation / fonction de réinitialisation) et la
  publier. Les anciens messages restent illisibles avec la nouvelle clé
  (c'est le comportement voulu : forward secrecy). Côté destinataire, la
  rotation change aussi la dérivation des futurs déchiffrements des anciens
  messages de l'expéditeur (limite n°9, section 13).
- **Suppression** : `clearIdentityKey(userId)` à la déconnexion.

### 6.2 Clé de session éphémère de mission (X25519, par appareil et par mission)

- Générée paresseusement par mission (`ensureMissionSessionKey(userId,
  missionId)`), SecureStore `niamey.e2ee.session.<userId>.<missionId>`.
- Seule la **clé publique** est publiée (`missions.session_pub_client` /
  `session_pub_provider` via `set_mission_session_key`, audité).
- **Rotation** : à la fin de la mission (statut terminal), la clé privée est
  supprimée (`deleteMissionSessionKey`). Les nouvelles missions utilisent une
  session neuve — aucune réutilisation inter-missions.
- **Conséquence forward secrecy** : compromettre les clés d'identité
  n'expose pas les messages des missions terminées (la session privée a été
  détruite).

### 6.3 Clés de message (dérivées par message)

- Dérivées à l'envoi (X3DH-lite, section 3.2), **jamais stockées en clair** :
  seule l'enveloppe de relecture (`sender_key_wrap`) est persistée, chiffrée
  avec la clé de stockage locale.
- La clé éphémère par message est détruite après l'envoi.

### 6.4 Clés de fichier (médias)

- Chaque média : clé de fichier aléatoire 32 octets ; le fichier est chiffré
  avec cette clé ; la clé est enveloppée avec la **clé de message** du message
  (`media_key_enc` / `media_iv`). Le bucket ne contient que du ciphertext
  (`application/octet-stream`, nommé `<mission>/<uuid>.enc`).

### 6.5 Clé de stockage (relecture, par appareil)

- Aléatoire 32 octets, SecureStore `niamey.e2ee.storage`, jamais synchronisée.
- Chiffre les enveloppes de relecture (`sender_key_wrap`) et les clés de
  fichiers locales. Perte de l'appareil = perte de la relecture (cohérent avec
  la politique de perte d'appareil, section 8).

## 7. Device lifecycle (cycle de vie des appareils)

### 7.1 Premier appareil

1. `ensureIdentityKeyPair(userId)` crée l'identité → la clé publique est
   publiée (auto-réparation si absente).
2. La session de mission est créée et publiée.
3. Les fingerprints du correspondant sont mémorisés localement
   (`niamey.e2ee.fingerprint.<moi>.<lui>`).

### 7.2 Second appareil (même compte)

- Chaque appareil a sa **propre** clé d'identité et sa **propre** clé de
  session (rien n'est synchronisé).
- Quand le second appareil publie sa clé publique, le premier détecte une
  **clé serveur ≠ clé locale** (`my-key-changed`) : bannière « Nouvel appareil
  détecté », confirmation requise avant de republier. **Jamais d'écrasement
  silencieux.**
- Côté correspondant, la publication d'une nouvelle identité par l'utilisateur
  déclenche `peer-key-changed` : le fingerprint change → vérification explicite.
- **Limite** : une seule clé publique par compte (`profiles.public_key`) — les
  deux appareils ne peuvent pas déchiffrer l'historique chiffré pour l'autre.
  Le multi-appareil « en simultané » (fan-out vers N clés) n'est pas supporté ;
  c'est une limite assumée (section 13).

### 7.3 Révocation / perte d'appareil

- Perte de l'appareil = perte de la clé d'identité et de la clé de stockage :
  les conversations passées deviennent indéchiffrables sur un nouvel appareil
  (les métadonnées, statuts, montants restent visibles).
- Le support admin peut, sur demande vérifiée, révoquer une clé publique
  (`profiles.public_key = NULL`) ; l'utilisateur republie une clé neuve.
- **Pas d'export de clés privées** (ni code de récupération) : ce serait un
  vecteur de compromission. Décision assumée et documentée.

## 8. Perte d'appareil et récupération de compte

- La perte de l'appareil = perte de l'historique chiffré (politique
  documentée : « nouvel appareil → nouvelle identité → anciennes conversations
  indisponibles »).
- La récupération de compte (nouveau mot de passe / réinitialisation) ne
  régénère **pas** les clés de chiffrement ; celles-ci vivent sur l'appareil.
- Aucune clé privée n'est stockée en clair côté Supabase — aucune « porte de
  secours » serveur.

## 9. Recherche et aperçus avec E2EE

- **Recherche** : `search_conversation` (recherche SQL sur plaintext) a été
  **supprimée**. La recherche est **locale**, sur les messages déchiffrés déjà
  chargés dans le cache React Query. Aucun plaintext n'est envoyé au serveur.
- **Aperçu de conversation** : `conversations_list()` renvoie ciphertext + IV +
  clé éphémère + enveloppe du dernier message ; le client déchiffre
  localement. À défaut de clé : « Message chiffré ».
- **Logs / analytics / notifications** : aucun chemin ne transporte le contenu
  déchiffré (pas de console.log du corps, pas de payload push avec texte).

## 10. Administrateur et E2EE

- L'administrateur gère : utilisateurs, missions, litiges, modération
  (métadonnées), paiements, audit — mais **pas le contenu des conversations**.
- Il n'existe **aucune « clé admin »** permettant de déchiffrer les messages.
- Les fonctions admin n'ont pas d'accès aux clés de message ni aux clés de
  stockage (jamais sur le serveur).
- Si une future modération exigeait la lecture du contenu, elle imposerait de
  renoncer à l'E2EE (contrepartie explicitement documentée) — hors périmètre
  actuel.

## 11. Réponse à la question de certification

> « Quelles informations un attaquant X peut-il réellement récupérer ? »

| Attaquant | Récupère |
|---|---|
| Admin Niamey Services | Métadonnées (horodatages, statuts, montants, participants) — **pas le contenu** |
| Accès base Supabase (dump SQL) | Ciphertexts, nonces, enveloppes, clés publiques — **rien de déchiffrable** |
| Accès Storage | Ciphertexts de fichiers — **rien de déchiffrable** (clés jamais présentes) |
| Interception realtime/API | Payloads chiffrés + métadonnées — **aucun plaintext** |
| Clé d'identité volée (sans appareil) | Messages des missions **en cours** (session non terminée) ; **pas** les missions passées (session détruite) ni les messages reçus chiffrés vers d'autres clés — forward secrecy partielle (3.2) |
| Appareil volé / compromis | Tout ce que l'utilisateur peut lire (clés SecureStore) — hors périmètre logiciel |

## 12. Notifications push

- Le flux push natif **n'est pas câblé** (pas de token FCM/APNs, pas de
  `scheduleNotificationAsync` en production).
- En développement / Expo Go, aucun workflow push réel n'est déclenché
  (aucune erreur artificielle).
- **Quand le push sera activé** (build natif + credentials), le payload devra
  rester sans contenu : « Nouveau message » uniquement (principe posé ici,
  cf. `docs/ARCHITECTURE.md`). Statut : `EXTERNAL CONFIGURATION REQUIRED`.

## 13. Limites assumées (récapitulatif)

1. Pas de Double Ratchet / X3DH complet : la forward secrecy est « par mission »
   + « par message » (éphémères détruits), pas de post-compromise security
   automatique.
2. Multi-appareil simultané non supporté (une clé publique par compte) ;
   un second appareil invalide la lecture de l'historique du premier.
3. Perte d'appareil = perte de l'historique chiffré (aucune récupération
   serveur).
4. Un participant peut déchiffrer et partager volontairement le contenu.
5. Compromission de l'appareil = compromission de toutes les clés locales.
6. La relecture par l'expéditeur dépend de la clé de stockage locale.
7. Chiffrement de contenu uniquement (TLS standard pour le transport).
8. **MITM serveur possible par substitution de clés** (aucune key
transparency) : les fingerprints TOFU ne font que détecter (section 2).
9. **Rotation d'identité → historique côté destinataire** : la dérivation du
   destinataire utilise la clé publique d'identité de l'expéditeur lue au
   moment du déchiffrement (`profiles.public_key` courant). Après une rotation
   d'identité de l'expéditeur, ses anciens messages deviennent indéchiffrables
   par le destinataire (la clé utilisée à l'envoi n'est pas persistée par
   message). Amélioration possible (v3) : stocker `sender_identity_pub` (donnée
   publique) par message pour rendre l'historique indépendant des rotations.

## 14. Correspondance code

| Élément | Fichier |
|---|---|
| Primitives (noble + expo-crypto, AAD, fingerprints, uuid) | `src/features/messaging/crypto/primitives.ts` |
| Clés d'identité / stockage / sessions / fingerprints | `src/features/messaging/crypto/keychain.ts` |
| Protocole v2 (clés de message, AAD, relecture, legacy) | `src/features/messaging/crypto/conversation.ts` |
| Fonctions v1 (lecture legacy) | `src/features/messaging/crypto/legacy.ts` |
| RPC serveur v2 + scrub legacy | `supabase/migrations/000009_messaging_e2ee_v2.sql` |
| Service client (RPC, storage signé) | `src/features/messaging/messaging.service.ts` |
| Médias chiffrés (buffer, limites) | `src/features/messaging/lib/media.ts` |
| Tests (roundtrip, AAD, replay, FS, legacy) | `src/features/messaging/crypto/__tests__/crypto.test.ts` |
