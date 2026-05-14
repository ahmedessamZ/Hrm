import { randomBytes } from 'node:crypto';
import {
  encrypt,
  decrypt,
  loadEncryptionKey,
  __resetEncryptionKeyForTests,
  __setEncryptionKeyForTests,
} from './encryption.util';

const makeKey = () => randomBytes(32);

describe('EncryptionUtil', () => {
  beforeEach(() => {
    __resetEncryptionKeyForTests();
    __setEncryptionKeyForTests(makeKey());
  });

  afterAll(() => {
    __resetEncryptionKeyForTests();
  });

  describe('round-trip', () => {
    it('encrypts and decrypts ASCII plaintext', () => {
      const plaintext = 'jira-api-token-1234567890';
      const ciphertext = encrypt(plaintext);
      expect(ciphertext).not.toBe(plaintext);
      expect(decrypt(ciphertext)).toBe(plaintext);
    });

    it('encrypts and decrypts UTF-8 plaintext', () => {
      const plaintext = 'مرحبا بالعالم 🌍';
      const ciphertext = encrypt(plaintext);
      expect(decrypt(ciphertext)).toBe(plaintext);
    });

    it('produces a different ciphertext each call (IV uniqueness)', () => {
      const plaintext = 'static-input';
      const a = encrypt(plaintext);
      const b = encrypt(plaintext);
      expect(a).not.toBe(b);
    });

    it('emits a 3-segment dot-separated payload', () => {
      const ct = encrypt('value');
      expect(ct.split('.').length).toBe(3);
    });
  });

  describe('tamper detection', () => {
    it('throws when ciphertext is corrupted', () => {
      const plaintext = 'sensitive';
      const ct = encrypt(plaintext);
      const [iv, tag, body] = ct.split('.');
      const tampered = [iv, tag, body.replace(/.$/, body.endsWith('A') ? 'B' : 'A')].join('.');
      expect(() => decrypt(tampered)).toThrow();
    });

    it('throws when authTag is corrupted', () => {
      const ct = encrypt('payload');
      const [iv, tag, body] = ct.split('.');
      // Flip the first char (guaranteed non-padding); flipping a trailing '='
      // is a no-op because base64 decoders ignore chars after padding.
      const flipped = [iv, tag.replace(/^./, tag.startsWith('A') ? 'B' : 'A'), body].join('.');
      expect(() => decrypt(flipped)).toThrow();
    });

    it('throws on a malformed payload (not 3 segments)', () => {
      expect(() => decrypt('only.two')).toThrow(/malformed/);
      expect(() => decrypt('a.b.c.d')).toThrow(/malformed/);
    });
  });

  describe('loadEncryptionKey', () => {
    it('throws when ENCRYPTION_KEY is missing', () => {
      const cfg = { get: jest.fn().mockReturnValue(undefined) };
      __resetEncryptionKeyForTests();
      expect(() => loadEncryptionKey(cfg as never)).toThrow(/not configured/);
    });

    it('throws when key is too short after decode', () => {
      const shortHex = 'abc';
      const cfg = { get: jest.fn().mockReturnValue(shortHex) };
      __resetEncryptionKeyForTests();
      expect(() => loadEncryptionKey(cfg as never)).toThrow(/32 bytes/);
    });

    it('accepts a 64-char hex key', () => {
      const hex = randomBytes(32).toString('hex');
      const cfg = { get: jest.fn().mockReturnValue(hex) };
      __resetEncryptionKeyForTests();
      const buf = loadEncryptionKey(cfg as never);
      expect(buf.length).toBe(32);
    });

    it('accepts a base64 key', () => {
      const b64 = randomBytes(32).toString('base64');
      const cfg = { get: jest.fn().mockReturnValue(b64) };
      __resetEncryptionKeyForTests();
      const buf = loadEncryptionKey(cfg as never);
      expect(buf.length).toBe(32);
    });
  });

  describe('use before init', () => {
    it('throws if encrypt() is called before loadEncryptionKey', () => {
      __resetEncryptionKeyForTests();
      expect(() => encrypt('x')).toThrow(/used before/);
    });

    it('throws if decrypt() is called before loadEncryptionKey', () => {
      __resetEncryptionKeyForTests();
      expect(() => decrypt('a.b.c')).toThrow(/used before/);
    });
  });
});
