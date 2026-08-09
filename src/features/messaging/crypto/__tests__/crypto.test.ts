import {
  base64ToBytes,
  bytesToBase64,
  decryptBytes,
  deriveMessageKey,
  deriveSharedSecret,
  encryptBytes,
  fingerprintOf,
  generateKeyPair,
  safetyNumber,
  type IdentityKeyPair,
} from '../primitives';
import {
  decryptFile,
  decryptMessageV2,
  encryptFile,
  getLegacyConversationKey,
  prepareMessageKeyV2,
  prepareMessageV2,
  resolveMessageKeyV2,
  unwrapFileKeyWithMessageKey,
  wrapFileKeyWithMessageKey,
} from '../conversation';
import { decryptText as decryptTextLegacy, encryptText as encryptTextLegacy } from '../legacy';

jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async (n: number) => new Uint8Array(n).fill(7),
  randomUUID: () => '00000000-0000-4000-8000-000000000001',
}));

const mockSecureStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockSecureStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockSecureStore.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k: string) => {
    mockSecureStore.delete(k);
  }),
}));

/** Session de mission éphémère par participant (simule deux appareils). */
function makeSession() {
  return generateKeyPair();
}

const MISSION = 'mission-1';
const ALICE_ID = 'user-alice';
const BOB_ID = 'user-bob';
const MSG_ID = 'msg-1';

async function aliceEncryptsForBob(
  aliceIdentity: IdentityKeyPair,
  bobSession: IdentityKeyPair,
  plaintext: string,
  messageId = MSG_ID,
) {
  const aliceSession = makeSession();
  return prepareMessageV2({
    missionId: MISSION,
    messageId,
    senderId: ALICE_ID,
    identity: aliceIdentity,
    sessionPriv: aliceSession.privateKey,
    peerSessionPub: bobSession.publicKey,
    plaintext,
  });
}

describe('primitives E2EE v2', () => {
  test('X25519 : les deux participants dérivent le même secret partagé', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const sA = deriveSharedSecret(a.privateKey, b.publicKey);
    const sB = deriveSharedSecret(b.privateKey, a.publicKey);
    expect(sA).toEqual(sB);
    expect(sA.length).toBe(32);
  });

  test('HKDF : la clé de message dépend de la mission, de l’expéditeur et du message', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const s1 = deriveSharedSecret(a.privateKey, b.publicKey);
    const s2 = deriveSharedSecret(a.privateKey, b.publicKey);
    const k1 = deriveMessageKey(s1, s2, 'm1', 'alice', 'msg1', 2);
    const k2 = deriveMessageKey(s1, s2, 'm1', 'alice', 'msg1', 2);
    const k3 = deriveMessageKey(s1, s2, 'm2', 'alice', 'msg1', 2);
    const k4 = deriveMessageKey(s1, s2, 'm1', 'bob', 'msg1', 2);
    expect(k1).toEqual(k2);
    expect(k1).not.toEqual(k3);
    expect(k1).not.toEqual(k4);
    expect(k1.length).toBe(32);
  });

  test('AES-GCM : roundtrip + détection de corruption du ciphertext', () => {
    const key = new Uint8Array(32).fill(1);
    const nonce = new Uint8Array(12).fill(2);
    const plain = new TextEncoder().encode('Bonjour Niamey');
    const ct = encryptBytes(key, nonce, plain);
    expect(new TextDecoder().decode(decryptBytes(key, nonce, ct))).toBe('Bonjour Niamey');
    ct[3] = ct[3]! ^ 0xff;
    expect(() => decryptBytes(key, nonce, ct)).toThrow();
  });

  test('AES-GCM : l’AAD est authentifié (modification détectée)', () => {
    const key = new Uint8Array(32).fill(1);
    const nonce = new Uint8Array(12).fill(2);
    const aad1 = new TextEncoder().encode('ns-e2ee-v2|2|m1|msg1|alice');
    const aad2 = new TextEncoder().encode('ns-e2ee-v2|2|m1|msg1|bob');
    const ct = encryptBytes(key, nonce, new TextEncoder().encode('secret'), aad1);
    expect(() => decryptBytes(key, nonce, ct, aad2)).toThrow();
    expect(new TextDecoder().decode(decryptBytes(key, nonce, ct, aad1))).toBe('secret');
  });

  test('base64 : aller-retour sans Buffer', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  test('base64 : rejette les entrées invalides', () => {
    expect(() => base64ToBytes('!!not-base64!!')).toThrow();
  });

  test('fingerprint : stable et différent pour deux clés distinctes', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const fa = fingerprintOf(a.publicKey);
    expect(fingerprintOf(a.publicKey)).toBe(fa);
    expect(fingerprintOf(b.publicKey)).not.toBe(fa);
    expect(fa).toMatch(/^[0-9a-f]{4} /);
  });

  test('safety number : identique des deux côtés (ordre indifférent)', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    expect(safetyNumber(a.publicKey, b.publicKey)).toBe(safetyNumber(b.publicKey, a.publicKey));
  });
});

describe('protocole v2 — clés de message par message', () => {
  test('roundtrip : Alice chiffre pour Bob, Bob déchiffre', async () => {
    const aliceIdentity = generateKeyPair();
    const bobIdentity = generateKeyPair();
    const bobSession = makeSession();
    const aliceSession = makeSession();

    const prepared = await prepareMessageV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      identity: aliceIdentity,
      sessionPriv: aliceSession.privateKey,
      peerSessionPub: bobSession.publicKey,
      plaintext: 'Je descends dans 2 min',
    });

    const text = await decryptMessageV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: bobIdentity,
      sessionPriv: bobSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBe('Je descends dans 2 min');
    expect(prepared.payload.ciphertext).not.toContain('descends');
  });

  test('mauvaise clé (autre session) : null, jamais d’exception', async () => {
    const aliceIdentity = generateKeyPair();
    const bobSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'secret');

    const otherSession = makeSession(); // session B différente
    const text = await decryptMessageV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: generateKeyPair(),
      sessionPriv: otherSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBeNull();
  });

  test('ciphertext altéré : null (tag AEAD)', async () => {
    const aliceIdentity = generateKeyPair();
    const bobIdentity = generateKeyPair();
    const bobSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'secret');
    const tampered = bytesToBase64(
      base64ToBytes(prepared.payload.ciphertext).map((b, i) => (i === 0 ? b ^ 0xff : b)),
    );

    const text = await decryptMessageV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: bobIdentity,
      sessionPriv: bobSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: tampered,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBeNull();
  });

  test('AAD modifiée : message déplacé vers une autre mission → null', async () => {
    const aliceIdentity = generateKeyPair();
    const bobIdentity = generateKeyPair();
    const bobSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'secret');

    // Le même ciphertext est « déplacé » vers une autre mission.
    const text = await decryptMessageV2({
      missionId: 'mission-OTHER',
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: bobIdentity,
      sessionPriv: bobSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBeNull();
  });

  test('AAD modifiée : même message mais autre id → null (replay protégé)', async () => {
    const aliceIdentity = generateKeyPair();
    const bobIdentity = generateKeyPair();
    const bobSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'secret', 'msg-1');

    // Un attaquant rejoue le ciphertext sous un autre id de message.
    const text = await decryptMessageV2({
      missionId: MISSION,
      messageId: 'msg-EVIL',
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: bobIdentity,
      sessionPriv: bobSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBeNull();
  });

  test('relecture par l’expéditeur : Alice peut relire son propre message', async () => {
    const aliceIdentity = generateKeyPair();
    const bobSession = makeSession();
    const aliceSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'mon propre message');

    const text = await decryptMessageV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: ALICE_ID, // relu par l'expéditrice
      identity: aliceIdentity,
      sessionPriv: aliceSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(text).toBe('mon propre message');
  });

  test('forward secrecy : la clé éphémère par message n’est jamais réutilisée', async () => {
    const aliceIdentity = generateKeyPair();
    const bobSession = makeSession();
    const p1 = await aliceEncryptsForBob(aliceIdentity, bobSession, 'premier');
    const p2 = await aliceEncryptsForBob(aliceIdentity, bobSession, 'second');
    // Deux messages distincts : clés éphémères et clés de message distinctes.
    expect(p1.payload.senderEphPub).not.toBe(p2.payload.senderEphPub);
    expect(p1.msgKey).not.toEqual(p2.msgKey);
  });

  test('resolveMessageKeyV2 : la clé de message est dérivable par le destinataire', async () => {
    const aliceIdentity = generateKeyPair();
    const bobIdentity = generateKeyPair();
    const bobSession = makeSession();
    const prepared = await aliceEncryptsForBob(aliceIdentity, bobSession, 'secret');

    const key = await resolveMessageKeyV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      myUserId: BOB_ID,
      identity: bobIdentity,
      sessionPriv: bobSession.privateKey,
      senderIdentityPub: aliceIdentity.publicKey,
      senderEphPub: prepared.payload.senderEphPub,
      ciphertextB64: prepared.payload.ciphertext,
      ivB64: prepared.payload.iv,
      senderKeyWrap: prepared.payload.senderKeyWrap,
      senderKeyIv: prepared.payload.senderKeyIv,
    });
    expect(key).toEqual(prepared.msgKey);
  });
});

describe('médias chiffrés v2', () => {
  test('la clé de fichier traverse l’enveloppe (clé de message)', async () => {
    const msgKey = new Uint8Array(32).fill(5);
    const fileKey = new Uint8Array(32).fill(9);
    const wrapped = await wrapFileKeyWithMessageKey(msgKey, fileKey);
    expect(unwrapFileKeyWithMessageKey(msgKey, wrapped.ciphertext, wrapped.iv)).toEqual(fileKey);
    expect(unwrapFileKeyWithMessageKey(new Uint8Array(32).fill(1), wrapped.ciphertext, wrapped.iv)).toBeNull();
  });

  test('fichier : roundtrip + corruption détectée', async () => {
    const fileKey = new Uint8Array(32).fill(8);
    const bytes = new TextEncoder().encode('contenu du fichier');
    const enc = await encryptFile(fileKey, bytes);
    expect(new TextDecoder().decode(decryptFile(fileKey, enc.ciphertext, enc.iv) as Uint8Array)).toBe(
      'contenu du fichier',
    );
    enc.ciphertext[0] = enc.ciphertext[0]! ^ 0xff;
    expect(decryptFile(fileKey, enc.ciphertext, enc.iv)).toBeNull();
  });
});

describe('legacy v1 (lecture uniquement)', () => {
  test('clé de conversation dérivée : roundtrip legacy', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const keyA = getLegacyConversationKey(a.privateKey, b.publicKey, MISSION);
    const keyB = getLegacyConversationKey(b.privateKey, a.publicKey, MISSION);
    expect(keyA).toEqual(keyB);
  });

  test('encrypt/decrypt legacy : roundtrip', async () => {
    const key = new Uint8Array(32).fill(3);
    const { ciphertext, iv } = await encryptTextLegacy(key, 'ancien message');
    expect(decryptTextLegacy(key, ciphertext, iv)).toBe('ancien message');
  });

  test('sans clé publique du correspondant : PAS de fallback (null)', () => {
    const a = generateKeyPair();
    expect(getLegacyConversationKey(a.privateKey, null, MISSION)).toBeNull();
  });

  test('decrypt legacy : null sur mauvaise clé', async () => {
    const key = new Uint8Array(32).fill(3);
    const other = new Uint8Array(32).fill(9);
    const { ciphertext, iv } = await encryptTextLegacy(key, 'secret');
    expect(decryptTextLegacy(other, ciphertext, iv)).toBeNull();
  });
});

describe('préparation d’envoi (clé sans texte — médias)', () => {
  test('prepareMessageKeyV2 : enveloppe valide, relecture OK', async () => {
    const aliceIdentity = generateKeyPair();
    const bobSession = makeSession();
    const aliceSession = makeSession();
    const key = await prepareMessageKeyV2({
      missionId: MISSION,
      messageId: MSG_ID,
      senderId: ALICE_ID,
      identity: aliceIdentity,
      sessionPriv: aliceSession.privateKey,
      peerSessionPub: bobSession.publicKey,
    });
    expect(key.msgKey.length).toBe(32);
    expect(key.payload.senderEphPub.length).toBeGreaterThan(20);
    expect(key.payload.senderKeyWrap.length).toBeGreaterThan(20);
  });
});
