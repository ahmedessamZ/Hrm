import { randomUUID, randomBytes } from 'crypto';

export type IdStrategy = 'uuid' | 'ulid';

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function generateId(strategy: IdStrategy = 'uuid'): string {
  return strategy === 'ulid' ? ulid() : randomUUID();
}

// 26-char Crockford base32 ULID: 48-bit ms timestamp + 80-bit randomness.
// Monotonically sortable, URL-safe, no hyphens. Matches the ULID spec
// (https://github.com/ulid/spec) at the resolution we need for a PK.
function ulid(): string {
  const ts = encodeTime(Date.now(), 10);
  const rand = encodeRandom(16);
  return ts + rand;
}

function encodeTime(ms: number, length: number): string {
  let out = '';
  for (let i = length - 1; i >= 0; i--) {
    out = CROCKFORD[ms % 32] + out;
    ms = Math.floor(ms / 32);
  }
  return out;
}

function encodeRandom(length: number): string {
  const bytes = randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CROCKFORD[bytes[i] % 32];
  }
  return out;
}
