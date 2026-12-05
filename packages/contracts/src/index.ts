export const TIME_ZONE = 'Europe/Rome';
export const LOCALES = ['it', 'en', 'de', 'fr', 'es'] as const;
export type Locale = typeof LOCALES[number];
export type Theme = 'system' | 'light' | 'dark';
export type RotationMode = 'user' | 'subgroup';
export type OrderMode = 'random' | 'admin';
export type TurnStatus = 'waiting' | 'polling' | 'collecting' | 'completed' | 'passed';

export class DomainError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, status = 422) {
    super(code);
    this.name = 'DomainError';
    this.code = code;
    this.status = status;
  }
}

export function priceToCents(value: string): number {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value.trim())) throw new DomainError('INVALID_PRICE');
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return validatePriceCents(cents);
}

export function validatePriceCents(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new DomainError('INVALID_PRICE');
  }
  return value;
}

const romeDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function localDate(instant: Date | number): string {
  const parts = romeDate.formatToParts(instant);
  const part = (type: string) => parts.find(value => value.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function validateMealDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new DomainError('INVALID_MEAL_DATE');
  }
  const parsed = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new DomainError('INVALID_MEAL_DATE');
  }
  return value;
}

export function validateCutoff(value: unknown, mealDate: string, now: number): string {
  validateMealDate(mealDate);
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) {
    throw new DomainError('INVALID_CUTOFF');
  }
  try {
    validateMealDate(value.slice(0, 10));
  } catch {
    throw new DomainError('INVALID_CUTOFF');
  }
  if (Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 || Number(value.slice(17, 19)) > 59) {
    throw new DomainError('INVALID_CUTOFF');
  }
  const cutoff = Date.parse(value);
  if (!Number.isFinite(cutoff) || cutoff <= now || localDate(cutoff) > mealDate) {
    throw new DomainError('INVALID_CUTOFF');
  }
  return new Date(cutoff).toISOString();
}

export function collectionIsOpen(orderCutoffAt: string, now: number): boolean {
  return now < Date.parse(orderCutoffAt);
}

export function validateReview(stars: unknown, note: unknown): { stars: number; note: string } {
  if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new DomainError('INVALID_STARS');
  }
  if (typeof note !== 'string' || !note.trim() || note.trim().length > 1000) {
    throw new DomainError('INVALID_REVIEW_NOTE');
  }
  return { stars, note: note.trim() };
}

export function reviewAverage(reviews: ReadonlyArray<{ stars: number }>): number | null {
  return reviews.length ? reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length : null;
}

export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/['’]/g, '').trim();
}

export function resolveLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.toLowerCase().split(/[-_]/)[0];
    if (LOCALES.includes(base as Locale)) return base as Locale;
  }
  return 'en';
}
