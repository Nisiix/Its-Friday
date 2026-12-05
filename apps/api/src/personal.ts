import type { PersonalOrder, SummaryItem, VenueSnapshot } from '../../../packages/contracts/src/models.ts';
import { localDate, validateMealDate, validatePriceCents } from '../../../packages/contracts/src/index.ts';
import { fail, iso, safeUrl, text } from './domain.ts';
import { digest } from './repository.ts';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
type Commune = { code: string; name: string };

export function validatePersonal(p: Record<string, unknown>, communes: Map<string, Commune>): Omit<PersonalOrder, 'id' | 'createdAt'> {
  const v = (p.venue ?? {}) as Record<string, unknown>, c = communes.get(String(v.municipalityCode));
  if (!c) fail('INVALID_MUNICIPALITY');
  const menuUrl = safeUrl(v.menuUrl); if (!menuUrl) fail('MENU_LINK_REQUIRED');
  const mealDate = validateMealDate(p.mealDate), ahead = new Date(); ahead.setFullYear(ahead.getFullYear() + 1);
  if (mealDate < '2000-01-01' || mealDate > localDate(ahead)) fail('INVALID_MEAL_DATE');
  const stars = p.stars; if (typeof stars !== 'number' || !Number.isInteger(stars) || stars < 1 || stars > 5) fail('INVALID_STARS');
  const note = typeof p.note === 'string' && p.note.trim() ? text(p.note, 1000) : '';
  const venue: VenueSnapshot = { name: text(v.name, 160), menuUrl, municipalityCode: c!.code, municipalityName: c!.name, delivery: [] };
  return { venue, mealDate, itemsText: text(p.itemsText, 1000), priceCents: validatePriceCents(p.priceCents), stars: stars as number, note };
}

/** Idempotent: a retry with the same Idempotency-Key returns the row already written. */
export async function addPersonal(db: D1Database, uid: string, key: string, input: Omit<PersonalOrder, 'id' | 'createdAt'>): Promise<PersonalOrder> {
  const order: PersonalOrder = { id: await digest(`${uid}:personal:${key}`), ...input, createdAt: iso(Date.now()) };
  await db.prepare('INSERT INTO personal_orders(id,user_id,body) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(order.id, uid, JSON.stringify(order)).run();
  const row = await db.prepare('SELECT body FROM personal_orders WHERE id=? AND user_id=?').bind(order.id, uid).first<{ body: string }>();
  return row ? JSON.parse(row.body) : fail('IDEMPOTENCY_CONFLICT', 409);
}

/** Keeps id and createdAt: only the fields the form can change are replaced. */
export async function updatePersonal(db: D1Database, uid: string, oid: string, input: Omit<PersonalOrder, 'id' | 'createdAt'>): Promise<PersonalOrder> {
  const row = await db.prepare('SELECT body FROM personal_orders WHERE id=? AND user_id=?').bind(oid, uid).first<{ body: string }>(); if (!row) fail('NOT_FOUND', 404);
  const previous = JSON.parse(row!.body) as PersonalOrder, order: PersonalOrder = { id: previous.id, ...input, createdAt: previous.createdAt };
  await db.prepare('UPDATE personal_orders SET body=? WHERE id=? AND user_id=?').bind(JSON.stringify(order), oid, uid).run(); return order;
}

export async function deletePersonal(db: D1Database, uid: string, oid: string) {
  const r = await db.prepare('DELETE FROM personal_orders WHERE id=? AND user_id=?').bind(oid, uid).run();
  if (!r.meta?.changes) fail('NOT_FOUND', 404);
}

// Former members keep their own spending here; `active` only tells the client whether the group is still reachable.
// shortcut: at most 1000 rows per kind in one period; add a cursor if someone exceeds it.
export async function summary(db: D1Database, uid: string, params: URLSearchParams): Promise<{ items: SummaryItem[] }> {
  const from = params.get('from') ?? '0000-01-01', to = params.get('to') ?? '9999-12-31';
  if (!DAY.test(from) || !DAY.test(to)) fail('INVALID_INPUT');
  const personal = await db.prepare('SELECT body FROM personal_orders WHERE user_id=? AND meal_date BETWEEN ? AND ? ORDER BY meal_date DESC LIMIT 1000').bind(uid, from, to).all<{ body: string }>();
  const group = await db.prepare(`SELECT o.group_id AS groupId,mb.active AS active,json_extract(g.body,'$.name') AS groupName,o.id AS orderId,json_extract(o.body,'$.mealDate') AS mealDate,json_extract(o.body,'$.venue') AS venue,json_extract(m.body,'$.itemsText') AS itemsText,json_extract(m.body,'$.priceCents') AS priceCents,(SELECT json_extract(r.body,'$.stars') FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id AND json_extract(r.body,'$.authorId')=?1) AS stars,(SELECT json_extract(r.body,'$.note') FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id AND json_extract(r.body,'$.authorId')=?1) AS note
    FROM meal_requests m JOIN orders o ON o.group_id=m.group_id AND o.id=m.order_id JOIN groups g ON g.id=o.group_id JOIN members mb ON mb.group_id=o.group_id AND mb.id=?1
    WHERE json_extract(m.body,'$.authorId')=?1 AND json_extract(m.body,'$.state')='valid' AND json_extract(o.body,'$.state')='active' AND json_extract(o.body,'$.mealDate') BETWEEN ?2 AND ?3 ORDER BY json_extract(o.body,'$.mealDate') DESC LIMIT 1000`).bind(uid, from, to).all<Record<string, unknown>>();
  const items: SummaryItem[] = [
    ...personal.results.map(r => { const o = JSON.parse(r.body) as PersonalOrder; return { kind: 'personal' as const, id: o.id, mealDate: o.mealDate, venue: o.venue, itemsText: o.itemsText, priceCents: o.priceCents, stars: o.stars, note: o.note }; }),
    ...group.results.map(r => ({ kind: 'group' as const, id: String(r.orderId), groupId: String(r.groupId), groupName: String(r.groupName), active: r.active === 1, mealDate: String(r.mealDate), venue: JSON.parse(String(r.venue)), itemsText: String(r.itemsText), priceCents: Number(r.priceCents), stars: r.stars == null ? undefined : Number(r.stars), note: r.note == null ? undefined : String(r.note) })),
  ];
  return { items: items.sort((a, b) => b.mealDate.localeCompare(a.mealDate)) };
}
