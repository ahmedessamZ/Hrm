import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const KEY_BYTES = 32;
const TAG_BYTES = 16;
const SEPARATOR = '.';

let cachedKey: Buffer | null = null;

const decodeKey = (raw: string): Buffer => {
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return Buffer.from(raw, 'base64');
};

export const loadEncryptionKey = (config: ConfigService): Buffer => {
  const raw = config.get<string>('ENCRYPTION_KEY');
  if (!raw) {
    throw new Error('ENCRYPTION_KEY is not configured');
  }
  const buf = decodeKey(raw);
  if (buf.length !== KEY_BYTES) {
    throw new Error(
      `ENCRYPTION_KEY must decode to ${KEY_BYTES} bytes (base64 or hex); got ${buf.length}`,
    );
  }
  cachedKey = buf;
  return buf;
};

const getKey = (): Buffer => {
  if (!cachedKey) {
    throw new Error(
      'EncryptionUtil used before loadEncryptionKey() — call loadEncryptionKey(config) at boot',
    );
  }
  return cachedKey;
};

export const encrypt = (plaintext: string): string => {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(SEPARATOR);
};

export const decrypt = (payload: string): string => {
  const key = getKey();
  const parts = payload.split(SEPARATOR);
  if (parts.length !== 3) {
    throw new Error('decrypt: malformed payload');
  }
  const [ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ct = Buffer.from(ctB64, 'base64');
  if (iv.length !== IV_BYTES) {
    throw new Error(`decrypt: iv must be ${IV_BYTES} bytes`);
  }
  if (tag.length !== TAG_BYTES) {
    throw new Error(`decrypt: auth tag must be ${TAG_BYTES} bytes`);
  }
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(ct), decipher.final()]);
  return dec.toString('utf8');
};

export const __resetEncryptionKeyForTests = (): void => {
  cachedKey = null;
};

export const __setEncryptionKeyForTests = (key: Buffer): void => {
  if (key.length !== KEY_BYTES) {
    throw new Error(`Test key must be ${KEY_BYTES} bytes`);
  }
  cachedKey = key;
};
