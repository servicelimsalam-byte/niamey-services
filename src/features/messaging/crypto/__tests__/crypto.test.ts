import {
  base64ToBytes,
  bytesToBase64,
  decryptBytes,
  deriveConversationKey,
  deriveSharedSecret,
  encryptBytes,
  generateKeyPair,
} from '../primitives';
import {
  decryptFile,
  decryptText,
  encryptFile,
  encryptText,
  getOrCreateConversationKey,
  unwrapFileKey,
  wrapFileKey,
} from '../conversation';
import { getLocalConversationKey } from '../keychain';

jest.mock('expo-crypto', () => ({
  getRandomBytesAsync: async (n: number) => new Uint8Array(n).fill(7),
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

describe('primitives E2EE', () => {
  test('X25519 : les deux participants dérivent le même secret partagé', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const sA = deriveSharedSecret(a.privateKey, b.publicKey);
    const sB = deriveSharedSecret(b.privateKey, a.publicKey);
    expect(sA).toEqual(sB);
    expect(sA.length).toBe(32);
  });

  test('HKDF : la clé de conversation est déterministe et dépend de la mission', () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const shared = deriveSharedSecret(a.privateKey, b.publicKey);
    const k1 = deriveConversationKey(shared, 'mission-1');
    const k2 = deriveConversationKey(shared, 'mission-1');
    const k3 = deriveConversationKey(shared, 'mission-2');
    expect(k1).toEqual(k2);
    expect(k1).not.toEqual(k3);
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

  test('base64 : aller-retour sans Buffer', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  test('base64 : rejette les entrées invalides', () => {
    expect(() => base64ToBytes('!!not-base64!!')).toThrow();
  });
});

describe('chiffrement de conversation', () => {
  test('les deux participants obtiennent la même clé de conversation (dérivée)', async () => {
    const a = generateKeyPair();
    const b = generateKeyPair();
    const keyA = await getOrCreateConversationKey('mission-1', a.privateKey, b.publicKey);
    const keyB = await getOrCreateConversationKey('mission-1', b.privateKey, a.publicKey);
    expect(keyA).toEqual(keyB);
  });

  test('encryptText/decryptText : roundtrip', async () => {
    const key = new Uint8Array(32).fill(3);
    const { ciphertext, iv } = await encryptText(key, 'Je descends dans 2 min');
    expect(decryptText(key, ciphertext, iv)).toBe('Je descends dans 2 min');
    expect(ciphertext).not.toContain('Je descends');
  });

  test('decryptText : null sur mauvaise clé (jamais d’exception)', async () => {
    const key = new Uint8Array(32).fill(3);
    const other = new Uint8Array(32).fill(9);
    const { ciphertext, iv } = await encryptText(key, 'secret');
    expect(decryptText(other, ciphertext, iv)).toBeNull();
  });

  test('decryptText : null sur ciphertext corrompu', async () => {
    const key = new Uint8Array(32).fill(3);
    const { ciphertext, iv } = await encryptText(key, 'secret');
    const tampered = bytesToBase64(base64ToBytes(ciphertext).map((b, i) => (i === 0 ? b ^ 0xff : b)));
    expect(decryptText(key, tampered, iv)).toBeNull();
  });

  test('wrapFileKey/unwrapFileKey : la clé de fichier traverse l’enveloppe', async () => {
    const convKey = new Uint8Array(32).fill(5);
    const fileKey = new Uint8Array(32).fill(9);
    const wrapped = await wrapFileKey(convKey, fileKey);
    expect(unwrapFileKey(convKey, wrapped.ciphertext, wrapped.iv)).toEqual(fileKey);
    // Mauvaise clé de conversation → null
    expect(unwrapFileKey(new Uint8Array(32).fill(1), wrapped.ciphertext, wrapped.iv)).toBeNull();
  });

  test('encryptFile/decryptFile : roundtrip + corruption détectée', async () => {
    const fileKey = new Uint8Array(32).fill(8);
    const bytes = new TextEncoder().encode('contenu du fichier');
    const enc = await encryptFile(fileKey, bytes);
    expect(new TextDecoder().decode(decryptFile(fileKey, enc.ciphertext, enc.iv) as Uint8Array)).toBe(
      'contenu du fichier',
    );
    enc.ciphertext[0] = enc.ciphertext[0]! ^ 0xff;
    expect(decryptFile(fileKey, enc.ciphertext, enc.iv)).toBeNull();
  });

  test('sans clé publique de l’autre : clé aléatoire persistée localement', async () => {
    const a = generateKeyPair();
    const key = await getOrCreateConversationKey('mission-x', a.privateKey, null);
    const stored = await getLocalConversationKey('mission-x');
    expect(stored).toEqual(key);
    // Idempotence : même clé au second appel
    const key2 = await getOrCreateConversationKey('mission-x', a.privateKey, null);
    expect(key2).toEqual(key);
  });
});
