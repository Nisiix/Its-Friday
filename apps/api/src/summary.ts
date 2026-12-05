import type { SummaryItem } from '../../../packages/contracts/src/models.ts';
import { fail } from './domain.ts';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What a group order counts in the person's total, by who paid (see SummaryItem). */
function spend(r: Record<string, unknown>, uid: string): Pick<SummaryItem, 'priceCents' | 'shareCents' | 'payerName' | 'paidForCount'> {
  const own = Number(r.priceCents ?? 0);
  if (r.mode !== 'one') return { priceCents: own };
  if (r.payerId !== uid) return { priceCents: 0, shareCents: own, payerName: String(r.payerName) };
  const [requests, totalCents] = JSON.parse(String(r.totals)) as [number, number]; return { priceCents: totalCents, shareCents: own, paidForCount: requests };
}

// Former members keep their own spending here; `active` only tells the client whether the group is still reachable.
// Lunches logged on one's own (table personal_orders) are no longer shown: the app now serves only office groups; the rows stay stored.
// shortcut: at most 1000 rows in one period; add a cursor if someone exceeds it.
export async function summary(db: D1Database, uid: string, params: URLSearchParams): Promise<{ items: SummaryItem[] }> {
  const from = params.get('from') ?? '0000-01-01', to = params.get('to') ?? '9999-12-31';
  if (!DAY.test(from) || !DAY.test(to)) fail('INVALID_INPUT');
  // Group orders where the person sent a request or paid for everyone. A valid request is unique per person and order (meal_once).
  const group = await db.prepare(`SELECT o.group_id AS groupId,mb.active AS active,json_extract(g.body,'$.name') AS groupName,o.id AS orderId,json_extract(o.body,'$.mealDate') AS mealDate,json_extract(o.body,'$.venue') AS venue,json_extract(o.body,'$.payment.mode') AS mode,json_extract(o.body,'$.payment.payerId') AS payerId,json_extract(o.body,'$.payment.payerName') AS payerName,json_extract(m.body,'$.itemsText') AS itemsText,json_extract(m.body,'$.priceCents') AS priceCents,
    -- The order's totals matter only to whoever paid for everyone.
    (CASE WHEN json_extract(o.body,'$.payment.payerId')=?1 THEN (SELECT json_array(count(*),coalesce(sum(json_extract(a.body,'$.priceCents')),0)) FROM meal_requests a WHERE a.group_id=o.group_id AND a.order_id=o.id AND json_extract(a.body,'$.state')='valid') END) AS totals,
    (SELECT json_extract(r.body,'$.stars') FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id AND json_extract(r.body,'$.authorId')=?1) AS stars,(SELECT json_extract(r.body,'$.note') FROM reviews r WHERE r.group_id=o.group_id AND r.order_id=o.id AND json_extract(r.body,'$.authorId')=?1) AS note
    FROM members mb JOIN groups g ON g.id=mb.group_id JOIN orders o ON o.group_id=mb.group_id LEFT JOIN meal_requests m ON m.group_id=o.group_id AND m.order_id=o.id AND json_extract(m.body,'$.authorId')=?1 AND json_extract(m.body,'$.state')='valid'
    WHERE mb.id=?1 AND json_extract(o.body,'$.state')='active' AND json_extract(o.body,'$.mealDate') BETWEEN ?2 AND ?3 AND (m.id IS NOT NULL OR (json_extract(o.body,'$.payment.mode')='one' AND json_extract(o.body,'$.payment.payerId')=?1)) ORDER BY json_extract(o.body,'$.mealDate') DESC LIMIT 1000`).bind(uid, from, to).all<Record<string, unknown>>();
  const items: SummaryItem[] = group.results.map(r => ({ id: String(r.orderId), groupId: String(r.groupId), groupName: String(r.groupName), active: r.active === 1, mealDate: String(r.mealDate), venue: JSON.parse(String(r.venue)), itemsText: r.itemsText == null ? '' : String(r.itemsText), stars: r.stars == null ? undefined : Number(r.stars), note: r.note == null ? undefined : String(r.note), ...spend(r, uid) }));
  return { items };
}
