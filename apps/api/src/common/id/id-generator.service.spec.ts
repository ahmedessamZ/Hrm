import { ConfigService } from '@nestjs/config';
import { IdGeneratorService } from './id-generator.service';

const fakeConfig = (strategy: string) =>
  ({ get: () => strategy }) as unknown as ConfigService;

describe('IdGeneratorService', () => {
  it('returns a v4 UUID by default', () => {
    const id = new IdGeneratorService(fakeConfig('uuid')).generate();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('returns a 26-char Crockford ULID when strategy=ulid', () => {
    const id = new IdGeneratorService(fakeConfig('ulid')).generate();
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('produces unique IDs across many calls', () => {
    const svc = new IdGeneratorService(fakeConfig('ulid'));
    const ids = new Set<string>();
    for (let i = 0; i < 1_000; i++) ids.add(svc.generate());
    expect(ids.size).toBe(1_000);
  });

  it('ULIDs are roughly time-sortable (later = greater)', async () => {
    const svc = new IdGeneratorService(fakeConfig('ulid'));
    const a = svc.generate();
    await new Promise((r) => setTimeout(r, 5));
    const b = svc.generate();
    expect(b > a).toBe(true);
  });
});
