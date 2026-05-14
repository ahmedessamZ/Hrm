export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export const ACCEPTED_LOGO_MIME: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/svg+xml',
]);

export type LogoValidationResult =
  | { ok: true }
  | { ok: false; key: 'tooLarge' | 'invalidType' };

export function validateLogoFile(file: File): LogoValidationResult {
  if (file.size > MAX_LOGO_BYTES) return { ok: false, key: 'tooLarge' };
  if (!ACCEPTED_LOGO_MIME.has(file.type)) return { ok: false, key: 'invalidType' };
  return { ok: true };
}
