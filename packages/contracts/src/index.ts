export const TIME_ZONE = 'Europe/Rome';
export const LOCALES = ['it', 'en', 'de', 'fr', 'es'] as const;
export type Locale = typeof LOCALES[number];
export type Theme = 'system' | 'light' | 'dark';
export type RotationMode = 'user' | 'subgroup';
export type OrderMode = 'random' | 'admin';
export type TurnStatus = 'waiting' | 'polling' | 'collecting' | 'completed' | 'passed' | 'skipped';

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

/** Days of the week of a group's lunches, 1 = Monday … 7 = Sunday; empty means no fixed frequency ("Libera"). */
export const WORKING_DAYS: readonly number[] = [1, 2, 3, 4, 5];

export function validateMealDays(value: unknown): number[] {
  if (!Array.isArray(value) || value.some(day => !Number.isInteger(day) || day < 1 || day > 7) || new Set(value).size !== value.length) {
    throw new DomainError('INVALID_MEAL_DAYS');
  }
  return [...value].sort((a, b) => a - b);
}

export function weekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay() || 7;
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** First date on or after `from` that falls on one of `days`; undefined when the group has no fixed frequency. */
export function nextMealDay(days: readonly number[] | undefined, from: string): string | undefined {
  if (!days?.length) return undefined;
  let date = from;
  while (!days.includes(weekday(date))) date = addDays(date, 1);
  return date;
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

/** Venue name read from the address of a Just Eat, Deliveroo or Glovo venue page; '' for any other link. Nothing is fetched. */
export function venueNameFromLink(link: string): string {
  let url: URL; try { url = new URL(link.trim()); } catch { return ''; }
  const host = url.hostname.replace(/^www\./, ''), parts = url.pathname.split('/').filter(Boolean), menu = parts.indexOf('menu');
  let slug: string | undefined;
  // justeat.it/restaurants-<slug>/menu, just-eat.ch/<lang>/menu/<slug>
  if (/^just-?eat\.(?:co\.)?[a-z]{2,3}$/.test(host)) slug = parts[0]?.match(/^restaurants-(.+)$/)?.[1] ?? (menu >= 0 && menu <= 1 && parts.length === menu + 2 ? parts[menu + 1] : undefined);
  // deliveroo.it/[<lang>/]menu/<city>/<area>/<slug>
  else if (/^deliveroo\.(?:com?\.)?[a-z]{2,3}$/.test(host)) slug = menu >= 0 && menu <= 1 && parts.length === menu + 4 ? parts[menu + 3] : undefined;
  // glovoapp.com/<a>/<b>/<city>/<slug>/ or …/<city>/stores/<slug>; category pages carry an underscore
  else if (host === 'glovoapp.com') slug = parts[3] === 'stores' ? parts[4] : parts.length === 4 && /^(?!categories$)[^_]+$/.test(parts[3]) ? parts[3] : undefined;
  if (!slug) return '';
  let words: string[]; try { words = decodeURIComponent(slug).split(/[-\s]+/).filter(Boolean); } catch { return ''; }
  // Glovo closes the slug with a three-letter city code (…-mil in /milano/): not part of the name.
  if (host === 'glovoapp.com' && words.length > 1 && words.at(-1)!.length === 3 && parts[2].startsWith(words.at(-1)!)) words.pop();
  return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ').slice(0, 160);
}

type PaymentChoice = { mode: 'each' | 'one'; payerId?: string };
/** The payment proposed for a new group order: the group's last choice while its payer is still active, otherwise each pays their own. */
export function defaultPayment(last: PaymentChoice | undefined, isActive: (memberId: string) => boolean): PaymentChoice {
  return last?.mode === 'one' && last.payerId && isActive(last.payerId) ? { mode: 'one', payerId: last.payerId } : { mode: 'each' };
}
export const isPayer = (payment: PaymentChoice | undefined, uid: string | undefined): boolean => payment?.mode === 'one' && !!uid && payment.payerId === uid;
