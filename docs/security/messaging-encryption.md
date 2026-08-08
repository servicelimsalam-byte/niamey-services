# Chiffrement de bout en bout de la messagerie — Niamey Services

> Version : 1.0 — Statut : implémenté (migration `000008_messaging_e2ee.sql`, module
> `src/features/messaging/crypto/`)
> Date : 2026-08-08

Ce document décrit le modèle de menace, les primitives cryptographiques et
l'architecture de clés utilisés pour chiffrer les messages de la messagerie
(client ↔ prestataire, par mission). Il constitue la référence de conception du
module `src/features/messaging/crypto/` et des RPC associées.

---

## 1. Objectif

Le contenu des conversations (texte, photos, documents, messages vocaux) ne doit
**jamais** être lisible par le serveur (Supabase/PostgreSQL), par un opérateur
de base de données, ni par un tiers ayant un accès lecture à la base. Seuls les
deux participants de la conversation peuvent déchiffrer les échanges.

Ni la clé privée d'identité, ni les clés de conversation, ni les clés de
fichiers ne sont stockées dans Supabase. Supabase ne stocke que des
ciphertexts, des nonces et des enveloppes de clés (clés elles-mêmes chiffrées).

## 2. Modèle de menace

### Menaces prises en compte

| Menace | Contre-mesure |
|---|---|
| Lecture de la base (dump SQL, admin accidentel, breacher) | Le contenu est chiffré AES-256-GCM ; les clés privées ne sont jamais sur le serveur |
| RLS contournée / accès direct `storage.objects` | Le bucket `chat-media` est privé ; les clés de fichiers sont chiffrées avec la clé de conversation |
| Écoute du réseau | TLS (HTTPS) entre l'appareil et Supabase ; le contenu est déjà chiffré avant envoi |
| Vol du téléphone | Clés privées dans `expo-secure-store` (Secure Enclave / Keystore selon plateforme) |
| Usurpation d'identité | Authentification par téléphone (OTP ou mot de passe) + clé d'identité liée au compte |
| Message altéré en transit / en base | AEAD (AES-GCM) : toute altération du ciphertext fait échouer le déchiffrement (tag 128 bits) |
| Rejeu d'anciens messages | Nonce aléatoire de 96 bits par chiffrement ; les messages sont identifiés par `id` uuid |

### Menaces explicitement hors périmètre

- Un participant malveillant peut toujours copier un message qu'il déchiffre
  légitimement (partage d'écran, capture) — inhérent au chiffrement de bout en bout.
- Un participant peut envoyer un message illisible par l'autre (ciphertext
  invalide). C'est un déni de lecture, pas une fuite ; aucune correction n'est
  possible sans casser le modèle E2EE.
- Le trafic réseau local (proxy TLS transparent installé sur l'appareil) peut
  observer le trafic — TLS standard, pas de protection supplémentaire.

## 3. Primitives cryptographiques

Toutes les primitives proviennent de bibliothèques auditées, **pas de crypto
maison** :

| Usage | Primitive | Bibliothèque |
|---|---|---|
| Échange de clés (identité) | X25519 (ECDH) | `@noble/curves/ed25519` (export `x25519`) v1.x |
| Dérivation de clé | HKDF-SHA256 (RFC 5869) | `@noble/hashes/hkdf` + `@noble/hashes/sha256` v1.x |
| Chiffrement authentifié | AES-256-GCM (AEAD) | `@noble/ciphers/aes` (export `gcm`) v1.x |
| Aléa cryptographique | CSPRNG système | `expo-crypto` `getRandomBytesAsync` |
| Stockage des clés privées | SecureStore natif | `expo-secure-store` |

### Pourquoi ces versions

Les versions 1.x des paquets `@noble/*` sont des modules dual (CJS + ESM),
compatibles avec Metro (Expo SDK 56) **et** Jest sans transformation
supplémentaire. Elles sont largement auditées et à dépendance zéro.

## 4. Génération et stockage des clés

### 4.1 Clé d'identité (par utilisateur)

- Générée à la première utilisation (`ensureIdentityKey()`), paresseusement,
  au premier écran de messagerie.
- Paire X25519 : clé privée 32 octets + clé publique 32 octets.
- Stockage : `expo-secure-store`, clé `niamey.e2ee.identity.priv` (base64).
- La **clé publique** est publiée sur `profiles.public_key` via la RPC
  `set_public_key` (SECURITY DEFINER, auditée). Le serveur ne voit jamais la
  clé privée.
- La clé publique est ré-écrite si absente ou différente (auto-réparation).

### 4.2 Clé de conversation (par mission)

Dérivée **déterministiquement** et indépendamment par chaque participant :

```
shared_secret = X25519(clé_privée_de_moi, clé_publique_de_l'autre)
clé_conversation = HKDF-SHA256(
    ikm   = shared_secret,
    salt  = SHA256(mission_id)          // lien au contexte métier
    info  = "niamey-services-e2ee-v1",  // séparation de domaine
    dkLen = 32                          // AES-256
)
```

- Les deux participants obtiennent la **même** clé (propriété d'ECDH) sans
  jamais la transmettre.
- Aucune enveloppe de clé n'est stockée côté serveur dans ce mode.
- Si l'autre participant n'a pas encore publié de clé publique, la clé de
  conversation est une clé aléatoire persistée localement
  (`niamey.e2ee.conv.<missionId>`) : l'expéditeur peut relire ses messages,
  le destinataire ne pourra pas déchiffrer tant qu'il n'a pas publié sa clé —
  comportement documenté et affiché (« Message chiffré, clé absente »).
  Dès que la clé publique du destinataire apparaît, les nouveaux messages
  repassent en mode dérivé.

### 4.3 Clés de fichier (médias)

Chaque média (photo, document, vocal) est chiffré avec **sa propre clé** :

```
clé_fichier = 32 octets aléatoires
ciphertext_fichier = AES-GCM(clé_fichier, iv_fichier, octets)
// puis la clé du fichier est enveloppée avec la clé de conversation :
media_key_enc = AES-GCM(clé_conversation, iv_enveloppe, clé_fichier)
```

- `media_key_enc` + `media_iv` sont stockés dans `messages`.
- Le bucket ne contient que des ciphertexts (`application/octet-stream`),
  nommés `<missionId>/<uuid>.enc` — aucun chemin prédictible, aucun MIME
  révélateur, aucun accès public.

## 5. Format des messages

| Colonne | Contenu |
|---|---|
| `body` | NULL pour les messages chiffrés (conservé pour compatibilité legacy) |
| `body_ciphertext` | Base64(AES-GCM(clé_conv, iv, texte UTF-8)) |
| `body_iv` | Base64(nonce 12 octets) |
| `media_url` | Chemin objet Storage (pas d'URL publique) |
| `media_key_enc` | Base64(enveloppe AES-GCM de la clé fichier) |
| `media_iv` | Base64(nonce de l'enveloppe) |

Validation serveur : paire `body_ciphertext`/`body_iv` obligatoires ensemble ;
`media_url` chiffré exige `media_key_enc` + `media_iv` ; format base64 strict
vérifié (`^[A-Za-z0-9+/]+={0,2}$`) ; longueur minimale de l'IV (≥ 12 octets en
base64).

## 6. Distribution et auto-réparation

1. Au premier écran de messagerie, `ensureIdentityKey()` crée la paire locale
   et publie la clé publique.
2. L'écran de conversation charge les clés publiques des participants via la
   RPC `get_mission_pubkeys` (SECURITY DEFINER, réservée aux participants).
3. La clé de conversation est dérivée localement (section 4.2).
4. Les nouveaux messages sont chiffrés avec cette clé.
5. Les messages reçus sont déchiffrés localement ; tout échec de tag affiche
   « Contenu indisponible » — jamais une erreur serveur.

## 7. Rotation et révocation

- **Rotation d'identité** : non automatique. Si un utilisateur réinitialise son
  appareil, une nouvelle clé d'identité est générée et publiée ; les anciennes
  conversations ne sont plus déchiffrables (les messages antérieurs restent
  illisibles — comportement assumé, cf. « perte d'appareil »).
- **Révoquer une clé compromise** : le support admin peut, sur demande
  vérifiée, invalider `profiles.public_key` (NULL) ; l'utilisateur republie
  une clé neuve depuis l'appareil. Les messages anciens restent chiffrés avec
  l'ancienne clé.
- **Rotation des clés de conversation** : à chaque nouvelle mission (clé dérivée
  par mission), les clés ne sont jamais réutilisées entre missions.

## 8. Multi-appareils

- Chaque appareil d'un même compte possède sa **propre paire X25519** (aucune
  clé privée n'est synchronisée). Les messages sont chiffrés vers le destinataire
  via la clé publique de son compte ; un nouvel appareil qui publie sa propre
  clé publique reçoit les nouveaux messages chiffrés pour cette clé.
- Les messages antérieurs à l'ajout d'un appareil ne sont pas re-chiffrés pour
  ce nouvel appareil (limite documentée — pas de trousseau serveur).

## 9. Perte d'appareil et récupération de compte

- La perte de l'appareil = perte de la clé privée d'identité. Les conversations
  chiffrées avec cette identité deviennent indéchiffrables sur le nouvel
  appareil (les métadonnées, statuts et montants restent visibles).
- Un export de clé (code de récupération) n'est pas proposé par défaut :
  il constituerait un vecteur de compromission. Décision documentée.
- La récupération de compte (nouveau mot de passe / réinitialisation) ne régénère
  **pas** les clés de chiffrement ; celles-ci vivent uniquement sur l'appareil.

## 10. Suppression

- `delete_message(mode='all')` : soft-delete (`deleted_at`, `deleted_by`,
  `deleted_for_all=true`). Le ciphertext reste en base pour l'audit, mais le
  message est retiré de toutes les listes et interfaces.
- `delete_message(mode='me')` : inscription dans `deleted_messages` (par
  utilisateur) — le message reste visible pour l'autre participant.
- `delete_messages(ids, mode)` : suppression **batch** (une seule transaction,
  une seule requête) pour la sélection multiple.

## 11. Métadonnées visibles (assumées non confidentielles)

Sont volontairement en clair car nécessaires au fonctionnement et non
sensibles : horodatages, `media_type`, `media_name` (nom de fichier),
`media_size`, `voice_duration`, statuts, expéditeur, références mission.

## 12. Recherche et aperçus avec E2EE

- **Recherche** : `search_conversation` (recherche SQL sur `body`) a été
  **supprimée** (incompatible avec E2EE — le serveur ne peut pas chercher dans
  du ciphertext). La recherche s'effectue désormais **localement** sur les
  messages déchiffrés déjà chargés dans le cache React Query.
- **Aperçu de conversation** : `conversations_list()` renvoie
  `last_message_body_ciphertext` / `last_message_body_iv` ; le client les
  déchiffre avec la clé de conversation locale. À défaut de clé, l'aperçu
  affiche « Message chiffré » — le serveur ne connaît jamais le texte.

## 13. Limites assumées

1. Les messages envoyés avant la publication de la clé publique du
   destinataire ne sont pas déchiffrables par lui (mode clé locale).
2. Les appareils ajoutés après l'envoi d'un message ne peuvent pas déchiffrer
   l'historique.
3. Le serveur voit les métadonnées de la section 11.
4. Le chiffrement couvre le contenu, pas le trafic réseau (TLS standard).
5. Un participant peut déchiffrer et partager volontairement le contenu.

## 14. Correspondance code

| Élément | Fichier |
|---|---|
| Primitives (noble + expo-crypto) | `src/features/messaging/crypto/primitives.ts` |
| Clés d'identité + stockage | `src/features/messaging/crypto/keychain.ts` |
| Dérivation clé conversation + chiffrement texte/fichiers | `src/features/messaging/crypto/conversation.ts` |
| RPC serveur | `supabase/migrations/000008_messaging_e2ee.sql` |
| Service client | `src/features/messaging/messaging.service.ts` |
| Tests | `src/features/messaging/crypto/__tests__/` |
