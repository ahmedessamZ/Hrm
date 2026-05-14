import * as fs from 'fs';
import * as path from 'path';

const I18N_DIR = path.resolve(__dirname);

function getKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return prefix ? [prefix] : [];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => {
    const full = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'object' && v !== null ? getKeys(v, full) : [full];
  });
}

const namespaces = fs
  .readdirSync(path.join(I18N_DIR, 'en'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace('.json', ''));

describe('i18n key parity (en vs ar)', () => {
  test.each(namespaces)('%s namespace has identical keys in en and ar', (ns) => {
    const enPath = path.join(I18N_DIR, 'en', `${ns}.json`);
    const arPath = path.join(I18N_DIR, 'ar', `${ns}.json`);

    expect(fs.existsSync(arPath)).toBe(true);

    const enObj = JSON.parse(fs.readFileSync(enPath, 'utf-8'));
    const arObj = JSON.parse(fs.readFileSync(arPath, 'utf-8'));

    const enKeys = getKeys(enObj).sort();
    const arKeys = getKeys(arObj).sort();

    const missingInAr = enKeys.filter((k) => !arKeys.includes(k));
    const extraInAr = arKeys.filter((k) => !enKeys.includes(k));

    if (missingInAr.length > 0) {
      throw new Error(`MISSING in ar/${ns}.json: ${missingInAr.join(', ')}`);
    }
    if (extraInAr.length > 0) {
      throw new Error(`EXTRA in ar/${ns}.json: ${extraInAr.join(', ')}`);
    }

    expect(arKeys).toEqual(enKeys);
  });
});
