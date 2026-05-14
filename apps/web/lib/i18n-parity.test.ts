import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';

function getKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return prefix ? [prefix] : [];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => {
    const full = prefix ? `${prefix}.${k}` : k;
    return typeof v === 'object' && v !== null ? getKeys(v, full) : [full];
  });
}

describe('Web i18n key parity (en.json vs ar.json)', () => {
  const messagesDir = path.resolve(process.cwd(), 'messages');
  const enPath = path.join(messagesDir, 'en.json');
  const arPath = path.join(messagesDir, 'ar.json');

  it('ar.json exists', () => {
    assert.ok(fs.existsSync(arPath), 'messages/ar.json not found');
  });

  it('en.json and ar.json have identical key sets', () => {
    const enObj = JSON.parse(fs.readFileSync(enPath, 'utf-8'));
    const arObj = JSON.parse(fs.readFileSync(arPath, 'utf-8'));

    const enKeys = getKeys(enObj).sort();
    const arKeys = getKeys(arObj).sort();

    const missingInAr = enKeys.filter((k) => !arKeys.includes(k));
    const extraInAr = arKeys.filter((k) => !enKeys.includes(k));

    if (missingInAr.length > 0) {
      assert.fail(`MISSING in ar.json: ${missingInAr.join(', ')}`);
    }
    if (extraInAr.length > 0) {
      assert.fail(`EXTRA in ar.json (not in en.json): ${extraInAr.join(', ')}`);
    }

    assert.deepEqual(arKeys, enKeys);
  });
});
