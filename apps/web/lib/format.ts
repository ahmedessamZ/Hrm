export function getInitials(name: string): string {
  if (!name?.trim()) return '?';
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function formatCurrency(
  amount: number,
  locale: string,
  currency = 'EGP'
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(amount);
}

export function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const FILE_SIZE_UNITS_AR = [
  'بايت',
  'كيلوبايت',
  'ميجابايت',
  'جيجابايت',
  'تيرابايت',
] as const;

/**
 * Locale-aware file-size formatting.
 *
 * @example
 *   formatFileSize(2_457_600, 'en')  // "2.4 MB"
 *   formatFileSize(2_457_600, 'ar')  // "٢٫٤ ميجابايت"
 */
export function formatFileSize(bytes: number, locale: string): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  const isAr = locale.toLowerCase().startsWith('ar');
  if (bytes === 0) {
    return `${formatNumber(0, locale)} ${isAr ? FILE_SIZE_UNITS_AR[0] : FILE_SIZE_UNITS[0]}`;
  }
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    FILE_SIZE_UNITS.length - 1,
  );
  const value = bytes / Math.pow(1024, exponent);
  const rounded = exponent === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  const formatted = new Intl.NumberFormat(locale, {
    maximumFractionDigits: exponent === 0 ? 0 : 1,
  }).format(rounded);
  const unit = isAr ? FILE_SIZE_UNITS_AR[exponent] : FILE_SIZE_UNITS[exponent];
  return `${formatted} ${unit}`;
}
