import { useCallback, useEffect, useRef, useState } from 'react';
import { base64ToBytes, bytesToBase64, fingerprintOf, safetyNumber, type IdentityKeyPair } from '../crypto/primitives';
import {
  ensureIdentityKeyPair,
  ensureMissionSessionKey,
  ensureStorageKey,
  getPeerFingerprint,
  setPeerFingerprint,
} from '../crypto/keychain';
import {
  getMissionPubkeys,
  getMissionSessionKeys,
  setMissionSessionKey,
  setPublicKey,
} from '../messaging.service';

export type CryptoStatus =
  | 'loading'
  | 'ready'
  | 'peer-key-missing'
  | 'peer-key-changed'
  | 'my-key-changed'
  | 'error';

export interface ConversationCryptoState {
  status: CryptoStatus;
  error: string | null;
  /** Prêt à chiffrer/déchiffrer (v2). */
  ready: boolean;
  /** Id d'utilisateur du déchiffreur (pour la relecture de ses propres messages). */
  myUserId: string | null;
  identity: IdentityKeyPair | null;
  storageKey: Uint8Array | null;
  /** Clé privée de session éphémère de la mission (appareil local). */
  sessionPriv: Uint8Array | null;
  /** Clé publique d'identité du correspondant. */
  peerIdentityPub: Uint8Array | null;
  /** Clé publique de session éphémère du correspondant (requise pour envoyer). */
  peerSessionPub: Uint8Array | null;
  /** Fingerprint local (identité) — à comparer hors-ligne. */
  myFingerprint: string | null;
  /** Fingerprint du correspondant (vérifié). */
  peerFingerprint: string | null;
  /** « Safety number » commun aux deux appareils. */
  safetyNumber: string | null;
  /** Confirme le nouveau fingerprint du correspondant (clé changée). */
  confirmPeerKey: () => void;
  /** Republie la clé d'identité locale (multi-appareil : clé serveur différente). */
  republishMyKey: () => void;
}

const POLL_INTERVAL_MS = 5000;

/**
 * Prépare la cryptographie v2 de la conversation :
 * 1. identité X25519 du compte + clé de stockage locale ;
 * 2. session éphémère de mission (générée + publiée) ;
 * 3. récupération des clés (identité + session) du correspondant ;
 * 4. vérification des fingerprints (changement de clé détecté, jamais silencieux) ;
 * 5. publication de la clé d'identité (auto-réparation, avec détection multi-appareil).
 *
 * Machine à états :
 *   loading → ready (tout est prêt)
 *           → peer-key-missing (clé de session du correspondant absente :
 *             UI « Sécurisation de la conversation… », polling actif)
 *           → peer-key-changed (fingerprint différent : confirmation requise)
 *           → my-key-changed (clé serveur ≠ clé locale : confirmation requise)
 *           → error (erreur non récupérable)
 */
export function useConversationCrypto(
  missionId: string | undefined,
  myId: string | null,
  otherUserId: string | null,
): ConversationCryptoState {
  const [state, setState] = useState<ConversationCryptoState>({
    status: 'loading',
    error: null,
    ready: false,
    myUserId: myId,
    identity: null,
    storageKey: null,
    sessionPriv: null,
    peerIdentityPub: null,
    peerSessionPub: null,
    myFingerprint: null,
    peerFingerprint: null,
    safetyNumber: null,
    confirmPeerKey: () => undefined,
    republishMyKey: () => undefined,
  });
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const apply = useCallback((patch: Partial<ConversationCryptoState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!missionId || !myId) return;
      const identity = await ensureIdentityKeyPair(myId);
      const storageKey = await ensureStorageKey();
      const session = await ensureMissionSessionKey(myId, missionId);

      // 1. Publication de la clé publique de session de mission (idempotente).
      await setMissionSessionKey(missionId, bytesToBase64(session.publicKey)).catch(() => undefined);

      // 2. Clés serveur : identité du compte + sessions de la mission.
      const [sessionKeys, pubkeys] = await Promise.all([
        getMissionSessionKeys(missionId).catch(() => []),
        getMissionPubkeys(missionId).catch(() => []),
      ]);
      if (cancelled) return;

      const myPubB64 = bytesToBase64(identity.publicKey);
      const mySessionB64 = bytesToBase64(session.publicKey);
      const myKeyOnServer = pubkeys.find((k) => k.user_id === myId)?.public_key ?? null;
      const mySessionOnServer = sessionKeys.find((k) => k.user_id === myId)?.session_key ?? null;

      // 3. Multi-appareil : une clé serveur différente de la clé locale est
      //    un autre appareil du compte. On ne l'écrase jamais silencieusement.
      if (myKeyOnServer && myKeyOnServer !== myPubB64) {
        apply({
          status: 'my-key-changed',
          error: null,
          ready: false,
          myUserId: myId,
          identity,
          storageKey,
          sessionPriv: session.privateKey,
          myFingerprint: fingerprintOf(identity.publicKey),
        });
        return;
      }
      // Auto-réparation : publication de la clé d'identité si absente.
      if (!myKeyOnServer) {
        await setPublicKey(myPubB64).catch(() => undefined);
      }
      // La session de mission doit être publiée (même valeur → idempotent).
      if (mySessionOnServer !== mySessionB64) {
        await setMissionSessionKey(missionId, mySessionB64).catch(() => undefined);
      }

      // 4. Clés du correspondant.
      const peer = otherUserId ? sessionKeys.find((k) => k.user_id === otherUserId) ?? null : null;
      const peerIdentityRaw = otherUserId ? pubkeys.find((k) => k.user_id === otherUserId)?.public_key ?? null : null;
      const peerSessionRaw = peer?.session_key ?? null;

      if (!peerSessionRaw || !peerIdentityRaw) {
        // La clé de session du correspondant n'existe pas encore : la
        // conversation n'est pas prête — jamais de chiffrement « à l'aveugle ».
        apply({
          status: 'peer-key-missing',
          error: null,
          ready: false,
          myUserId: myId,
          identity,
          storageKey,
          sessionPriv: session.privateKey,
          peerIdentityPub: null,
          peerSessionPub: null,
          myFingerprint: fingerprintOf(identity.publicKey),
          peerFingerprint: null,
          safetyNumber: null,
        });
        return;
      }

      let peerIdentityPub: Uint8Array | null = null;
      try {
        peerIdentityPub = base64ToBytes(peerIdentityRaw);
      } catch {
        peerIdentityPub = null;
      }
      let peerSessionPub: Uint8Array | null = null;
      try {
        peerSessionPub = base64ToBytes(peerSessionRaw);
      } catch {
        peerSessionPub = null;
      }
      if (!peerIdentityPub || !peerSessionPub) {
        apply({
          status: 'error',
          error: 'INVALID_PEER_KEY',
          ready: false,
          myUserId: myId,
          identity,
          storageKey,
          sessionPriv: session.privateKey,
        });
        return;
      }

      const fp = fingerprintOf(peerIdentityPub);
      const known = otherUserId ? await getPeerFingerprint(myId, otherUserId) : null;

      // 5. Vérification du fingerprint : un changement n'est JAMAIS silencieux.
      if (known && known !== fp) {
        apply({
          status: 'peer-key-changed',
          error: null,
          ready: false,
          myUserId: myId,
          identity,
          storageKey,
          sessionPriv: session.privateKey,
          peerIdentityPub,
          peerSessionPub,
          myFingerprint: fingerprintOf(identity.publicKey),
          peerFingerprint: fp,
          safetyNumber: safetyNumber(identity.publicKey, peerIdentityPub),
        });
        return;
      }
      if (!known && otherUserId) {
        await setPeerFingerprint(myId, otherUserId, fp).catch(() => undefined);
      }

      apply({
        status: 'ready',
        error: null,
        ready: true,
        myUserId: myId,
        identity,
        storageKey,
        sessionPriv: session.privateKey,
        peerIdentityPub,
        peerSessionPub,
        myFingerprint: fingerprintOf(identity.publicKey),
        peerFingerprint: fp,
        safetyNumber: safetyNumber(identity.publicKey, peerIdentityPub),
      });
    };

    load().catch((e) => {
      if (!cancelled)
        apply({ status: 'error', error: e instanceof Error ? e.message : 'CRYPTO_ERROR', ready: false, myUserId: myId });
    });

    return () => {
      cancelled = true;
    };
  }, [missionId, myId, otherUserId, apply]);

  // Polling tant que la clé de session du correspondant est absente.
  useEffect(() => {
    if (state.status !== 'peer-key-missing') {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }
    if (!missionId || !myId || !otherUserId) return;
    pollRef.current = setInterval(() => {
      getMissionSessionKeys(missionId as string)
        .then((keys) => {
          const peer = keys.find((k) => k.user_id === otherUserId) ?? null;
          if (peer?.session_key) {
            // La clé est apparue : re-exécuter la machine à états.
            setState((prev) => ({ ...prev, status: 'loading' as CryptoStatus }));
          }
        })
        .catch(() => undefined);
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [state.status, missionId, myId, otherUserId]);

  // Actions utilisateur.
  const confirmPeerKey = useCallback(() => {
    if (state.identity && state.peerIdentityPub && state.peerFingerprint && otherUserId && myId) {
      setPeerFingerprint(myId, otherUserId, state.peerFingerprint)
        .catch(() => undefined)
        .finally(() => apply({ status: 'ready', ready: true, error: null }));
    }
  }, [state.identity, state.peerIdentityPub, state.peerFingerprint, otherUserId, myId, apply]);

  const republishMyKey = useCallback(() => {
    if (state.identity) {
      setPublicKey(bytesToBase64(state.identity.publicKey))
        .catch(() => undefined)
        .then(() => apply({ status: 'loading' as CryptoStatus, ready: false }));
    }
  }, [state.identity, apply]);

  return { ...state, confirmPeerKey, republishMyKey };
}
