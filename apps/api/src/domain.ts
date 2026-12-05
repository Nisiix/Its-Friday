import { addDays, DomainError, defaultPayment, isPayer, localDate, nextMealDay, validateMealDays, normalizeSearch, reviewAverage, validateCutoff, validateMealDate, validatePriceCents, validateReview, venueNameFromLink } from '../../../packages/contracts/src/index.ts';
import type { OrderMode } from '../../../packages/contracts/src/index.ts';
import type { GroupState, GroupView, Member, Order, OrderDetail, Payment, Poll, Profile, Turn, VenueSnapshot } from '../../../packages/contracts/src/models.ts';
export const id = () => crypto.randomUUID();
export const iso = (now: number) => new Date(now).toISOString();
export function fail(code: string, status = 422): never { throw new DomainError(code, status); }
export function text(value: unknown, max = 120): string { if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail('INVALID_INPUT'); return value.trim(); }
export function member(s: GroupState, uid: string): Member { return s.members.find(m => m.id === uid && m.active) ?? fail('NOT_FOUND', 404); }
export function admin(s: GroupState, uid: string): Member { const m = member(s, uid); if (m.role !== 'admin') fail('FORBIDDEN', 403); return m; }
export function creator(s: GroupState, uid: string) { member(s, uid); if (s.group.creatorId !== uid) fail('FORBIDDEN', 403); }
export function current(s: GroupState): Turn | undefined { return s.turns.find(t => t.id === s.group.currentTurnId); }
// 'admin' order mode: only the active creator ever gets the turn, so they alone choose the venue.
export function eligible(s: GroupState, mode = s.group.rotationMode): string[] { return s.group.orderMode === 'admin' ? s.members.filter(m => m.active && m.id === s.group.creatorId).map(m => m.id) : rotationEligible(s, mode); }
function rotationEligible(s: GroupState, mode: string): string[] { return mode === 'user' ? s.members.filter(m => m.active).map(m => m.id).sort() : s.subgroups.filter(g => g.active && s.members.some(m => m.active && m.subgroupId === g.id)).map(g => g.id).sort(); }
const label = (s: GroupState, mode: string, uid: string) => (mode === 'user' ? s.members.find(m => m.id === uid)?.name : s.subgroups.find(g => g.id === uid)?.name) ?? uid;
export function canPropose(s: GroupState, uid: string): boolean { const m = member(s, uid), t = current(s); return !!t && (t.mode === 'user' ? t.assigneeId === uid : t.assigneeId === m.subgroupId); }
export function nextAssignee(s: GroupState, now: number): string | null {
  if (!current(s)) return null;
  const preview = {...s,group:{...s.group},rounds:[...s.rounds],turns:[...s.turns]};
  openNext(preview, now);
  return current(preview)?.assigneeName ?? null;
}
function openNext(s: GroupState, now: number): void {
  let t = current(s), round = s.rounds.find(r => r.id === t?.roundId), position = (t?.position ?? -1) + 1;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!round || position >= round.sequence.length) {
      const available = eligible(s); if (!available.length) { delete s.group.currentTurnId; return; }
      round = { id: id(), index: (s.rounds.at(-1)?.index ?? 0) + 1, mode: s.group.orderMode === 'admin' ? 'user' : s.group.rotationMode, sequence: [...s.group.sequence.filter(x => available.includes(x)), ...available.filter(x => !s.group.sequence.includes(x))], startedAt: iso(now) }; s.rounds.push(round); position = 0;
    }
    const available = eligible(s, round.mode);
    while (position < round.sequence.length && !available.includes(round.sequence[position])) position++;
    if (position < round.sequence.length) {
      const mealDate = scheduledDate(s, now);
      t = { id: id(), roundId: round.id, position, index: (s.turns.at(-1)?.index ?? 0) + 1, mode: round.mode, assigneeId: round.sequence[position], assigneeName: label(s, round.mode, round.sequence[position]), status: 'waiting', revision: 0, openedAt: iso(now), ...(mealDate ? { mealDate } : {}) }; s.turns.push(t); s.group.currentTurnId = t.id; return;
    }
  }
  delete s.group.currentTurnId;
}
export function safeUrl(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  let u: URL; try { u = new URL(String(value)); } catch { return fail('INVALID_URL'); }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !u.hostname.includes('.') || /^(?:\d{1,3}\.){3}\d{1,3}$|(?:^|\.)localhost$|\.local$|\.internal$/i.test(u.hostname) || u.hostname.includes(':')) fail('INVALID_URL');
  u.hash = ''; return u.href;
}
/** What a person types for a venue, for group and individual orders alike: town from the catalogue, mandatory https menu link, name. */
export function venueInput(v: Record<string, unknown>, communes: Map<string, { code: string; name: string }>) {
  const c = communes.get(String(v.municipalityCode)) ?? fail('INVALID_MUNICIPALITY');
  const menuUrl = safeUrl(v.menuUrl) ?? fail('MENU_LINK_REQUIRED');
  // A recognised delivery-platform link names the venue by itself; any other link needs the name.
  return { name: text(typeof v.name === 'string' && v.name.trim() ? v.name : venueNameFromLink(menuUrl), 160), menuUrl, municipalityCode: c.code, municipalityName: c.name };
}
export function validateVenue(value: unknown): VenueSnapshot {
  const v = value as Partial<VenueSnapshot>;
  if (!v || typeof v !== 'object' || !/^\d{6}$/.test(String(v.municipalityCode))) fail('INVALID_MUNICIPALITY');
  return { name: text(v.name, 160), municipalityCode: v.municipalityCode!, municipalityName: text(v.municipalityName), menuUrl: safeUrl(v.menuUrl), delivery: Array.from({ length: 7 }, (_, i) => v.delivery?.[i] ?? { state: 'unknown', intervals: [] }), street: v.street, postalCode: v.postalCode, city: v.city, readAt: v.readAt, source: v.source,reuseVenueId:v.reuseVenueId };
}
const activeMember = (s: GroupState) => (memberId: string) => s.members.some(m => m.active && m.id === memberId);
/** Who pays: an explicit choice is checked against the active members; without one the group's last choice comes back (defaultPayment). Never throws for undefined. */
export function resolvePayment(s: GroupState, value: unknown): Payment {
  const v = (value ?? defaultPayment(s.group.payment, activeMember(s))) as Partial<Payment>; if (!v || typeof v !== 'object') fail('INVALID_INPUT');
  if (v.mode === 'each') return { mode: 'each' };
  if (v.mode !== 'one') fail('INVALID_INPUT');
  const payer = s.members.find(m => m.active && m.id === v.payerId) ?? fail('INVALID_PAYER'); return { mode: 'one', payerId: payer.id, payerName: payer.name };
}
function publish(s: GroupState, author: Member, venue: VenueSnapshot, mealDate: string, cutoffAt: string, now: number, chosen: Payment | undefined, pollId?: string, historical = false): Order {
  // A poll keeps the choice made when it opened; publish runs inside advance (also on reads), so a payer who left meanwhile falls back silently.
  const payment = chosen?.mode === 'one' && activeMember(s)(chosen.payerId!) ? chosen : chosen?.mode === 'one' || !chosen ? resolvePayment(s, undefined) : chosen;
  const t = current(s) ?? fail('TURN_UNAVAILABLE', 409); if (t.activeOrderId) fail('CHOICE_TAKEN', 409);
  if (!historical) validateCutoff(cutoffAt, mealDate, now);
  let existing = venue.reuseVenueId ? s.venues.find(v=>v.id===venue.reuseVenueId&&v.municipalityCode===venue.municipalityCode) : venue.menuUrl ? s.venues.find(v => v.menuUrl === venue.menuUrl && v.municipalityCode === venue.municipalityCode) : undefined;
  if (!existing) { existing = { ...venue, id: id() }; s.venues.push(existing); }
  const order: Order = { id: id(), turnId: t.id, venueId: existing.id, venue: structuredClone(venue), authorId: author.id, authorName: author.name, assigneeName: t.assigneeName, mode: t.mode, mealDate, cutoffAt, createdAt: iso(now), state: 'active', pollId, payment };
  s.group.payment = payment; s.orders.push(order); t.activeOrderId = order.id; t.status = 'collecting'; t.revision++; return order;
}
function finalizePoll(s: GroupState, poll: Poll, now: number) {
  if (poll.state !== 'open' || now < Date.parse(poll.voteCutoffAt)) return;
  poll.counts = poll.options.map(o => s.pollVotes.filter(v => v.pollId === poll.id && v.optionId === o.id).length);
  const max = Math.max(...poll.counts), winners = poll.counts.flatMap((n, i) => n === max ? [i] : []);
  if (!max || winners.length > 1) { poll.state = 'decision'; return; }
  const order = publish(s, s.members.find(m => m.id === poll.authorId)!, poll.options[winners[0]].venue, poll.mealDate, poll.cutoffAt, Date.parse(poll.voteCutoffAt), poll.payment, poll.id, true);
  poll.recoveredLate = now >= Date.parse(poll.cutoffAt); poll.state = 'resolved'; poll.orderId = order.id; poll.resolution = 'majority';
}
export function advance(s: GroupState, now: number): void {
  if (!s.group.started) return;
  let t = current(s); if (!t) { openNext(s, now); return; }
  if (t.pollId) { const p = s.polls.find(p => p.id === t!.pollId); if (p) finalizePoll(s, p, now); }
  t = current(s); const o = s.orders.find(o => o.id === t?.activeOrderId);
  if (t && ((o && now >= Date.parse(o.cutoffAt)) || (t.status === 'waiting' && !eligible(s, t.mode).includes(t.assigneeId)))) { t.status = 'completed'; t.endedAt = o?.cutoffAt ?? iso(now); t.revision++; openNext(s, now); }
  t = current(s);
  const undecided = s.polls.find(p => p.id === t?.pollId && p.state === 'decision');
  if (t?.mealDate && localDate(now) > t.mealDate && (t.status === 'waiting' || (t.status === 'polling' && undecided))) {
    if (undecided) { undecided.state = 'cancelled'; delete t.pollId; }
    t.status = 'skipped'; t.endedAt = iso(now); t.revision++; openNext(s, now);
  }
}
/** Lunch day of the next turn under the group's frequency: the first meal day after the last lunch already ordered or skipped, never in the past.
 * A passed turn, or one closed because its assignee left, does not use up its day: the next person gets the same lunch.
 * "Solo amministratore" has no frequency: the admin orders when needed. */
function scheduledDate(s: GroupState, now: number): string | undefined {
  if (s.group.orderMode === 'admin') return undefined;
  const last = [...s.orders.filter(o => o.state === 'active').map(o => o.mealDate), ...s.turns.filter(t => t.status === 'skipped').map(t => t.mealDate ?? '')].sort().at(-1), today = localDate(now);
  return nextMealDay(s.group.mealDays, last && addDays(last, 1) > today ? addDays(last, 1) : today);
}
const scheduledOnly = (t: Turn, mealDate: string) => { if (t.mealDate && mealDate !== t.mealDate) fail('MEAL_DATE_NOT_SCHEDULED'); return mealDate; };
export function orderMode(value: unknown): OrderMode { if (value !== undefined && value !== 'random' && value !== 'admin') fail('INVALID_INPUT'); return (value ?? 'random') as OrderMode; }
export function createState(profile: Profile, name: string, allowTurnPass: boolean, now: number, mode: OrderMode = 'random', mealDays: readonly number[] = []): GroupState {
  return { group: { id: id(), name: text(name), creatorId: profile.id, revision: 0, orderMode: mode, rotationMode: 'user', sequence: [profile.id], allowTurnPass, mealDays: [...mealDays], started: false, createdAt: iso(now) }, members: [{ id: profile.id, name: profile.name, role: 'admin', subgroupId: null, active: true }], subgroups: [], invites: [], rounds: [], turns: [], venues: [], orders: [], mealRequests: [], reviews: [], polls: [], pollVotes: [] };
}
export function command(s: GroupState, uid: string, action: string, p: Record<string, unknown>, now: number): unknown {
  const m = member(s, uid); advance(s, now); const t = current(s);
  switch (action) {
    case 'configure': {
      admin(s, uid); if (p.name !== undefined) s.group.name = text(p.name);
      if (p.allowTurnPass !== undefined) { creator(s, uid); if (typeof p.allowTurnPass !== 'boolean') fail('INVALID_INPUT'); s.group.allowTurnPass = p.allowTurnPass; }
      if (p.orderMode !== undefined) { creator(s, uid); s.group.orderMode = orderMode(p.orderMode); }
      if (p.mealDays !== undefined) { creator(s, uid); s.group.mealDays = validateMealDays(p.mealDays); }
      if ((p.mealDays !== undefined || p.orderMode !== undefined) && t?.status === 'waiting') { const previous = t.mealDate; delete t.mealDate; const mealDate = scheduledDate(s, now); if (mealDate) t.mealDate = mealDate; if (mealDate !== previous) t.revision++; }
      if (p.rotationMode !== undefined) { if (!['user', 'subgroup'].includes(String(p.rotationMode))) fail('INVALID_INPUT'); s.group.rotationMode = p.rotationMode as 'user' | 'subgroup'; }
      if (p.sequence !== undefined) { const a = rotationEligible(s, s.group.rotationMode), list = p.sequence; if (!Array.isArray(list) || list.length !== a.length || new Set(list).size !== list.length || list.some(x => !a.includes(x))) fail('INVALID_SEQUENCE'); s.group.sequence = list; }
      else if (p.rotationMode !== undefined) s.group.sequence = rotationEligible(s, s.group.rotationMode);
      if (p.start === true) { if (!eligible(s).length) fail('NO_ELIGIBLE'); s.group.started = true; }
      if (s.group.started) advance(s, now);
      return { effectiveRound: (s.rounds.at(-1)?.index ?? 0) + (t ? 1 : 0) };
    }
    case 'subgroup': {
      admin(s, uid); const existing = s.subgroups.find(g => g.id === p.id); if (p.id && !existing) fail('NOT_FOUND', 404);
      if (existing) { if (p.name !== undefined) existing.name = text(p.name); if (p.active !== undefined) { if (typeof p.active !== 'boolean') fail('INVALID_INPUT'); existing.active = p.active; } }
      else s.subgroups.push({ id: id(), name: text(p.name), active: true }); advance(s, now); return {};
    }
    case 'member': {
      admin(s, uid); const target = s.members.find(m => m.id === p.id) ?? fail('NOT_FOUND', 404);
      if(target.id===s.group.creatorId&&(p.active===false||p.role==='member'))fail('OWNERSHIP_TRANSFER_REQUIRED',409);
      if(target.historical)fail('IMPORTED_ARCHIVE',409);
      if (p.role !== undefined && !['admin', 'member'].includes(String(p.role))) fail('INVALID_INPUT');
      if (p.subgroupId && !s.subgroups.some(g => g.id === p.subgroupId && g.active)) fail('NOT_FOUND', 404);
      if (p.active !== undefined && typeof p.active !== 'boolean') fail('INVALID_INPUT');
      if ((p.active === false || p.role === 'member') && target.role === 'admin' && !s.members.some(x => x.active && x.role === 'admin' && x.id !== target.id)) fail('LAST_ADMIN', 409);
      if (p.role !== undefined) target.role = p.role as Member['role']; if (p.active !== undefined) target.active = p.active as boolean; if (p.subgroupId !== undefined) target.subgroupId = p.subgroupId ? String(p.subgroupId) : null;
      advance(s, now); return {};
    }
    case 'invite': {
      admin(s, uid); const email = text(p.email, 254).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('INVALID_EMAIL');
      const invite = { id: id(), email, hash: text(p.hash, 64), expiresAt: iso(now + 7 * 86400000) }; s.invites.push(invite); return { id: invite.id, expiresAt: invite.expiresAt };
    }
    case 'order': {
      if (!t || t.id !== p.turnId) fail('STALE_TURN', 409); if (!canPropose(s, uid)) fail('FORBIDDEN', 403); if (t.status !== 'waiting') fail('CHOICE_TAKEN', 409);
      return publish(s, m, validateVenue(p.venue), scheduledOnly(t, validateMealDate(p.mealDate)), String(p.cutoffAt), now, resolvePayment(s, p.payment));
    }
    case 'withdraw': {
      const o = s.orders.find(o => o.id === p.orderId) ?? fail('NOT_FOUND', 404); if (o.authorId !== uid) fail('FORBIDDEN', 403);
      if (!t || t.activeOrderId !== o.id || o.state !== 'active' || now >= Date.parse(o.cutoffAt)) fail('COLLECTION_CLOSED', 409);
      o.state = 'withdrawn'; o.withdrawnAt = iso(now); for (const r of s.mealRequests) if (r.orderId === o.id) r.state = 'cancelled'; delete t.activeOrderId; delete t.pollId; t.status = 'waiting'; t.revision++; return {};
    }
    case 'meal': {
      const o = s.orders.find(o => o.id === p.orderId) ?? fail('NOT_FOUND', 404);
      if (!t || t.activeOrderId !== o.id || o.state !== 'active' || now >= Date.parse(o.cutoffAt)) fail('COLLECTION_CLOSED', 409);
      if (s.mealRequests.some(r => r.orderId === o.id && r.authorId === uid)) fail('MEAL_REQUEST_ALREADY_EXISTS', 409);
      validatePriceCents(s.mealRequests.filter(r=>r.orderId===o.id&&r.state==='valid').reduce((n,r)=>n+r.priceCents,0)+validatePriceCents(p.priceCents));
      const r = { id: id(), orderId: o.id, authorId: uid, authorName: m.name, itemsText: text(p.itemsText, 1000), priceCents: validatePriceCents(p.priceCents), sentAt: iso(now), state: 'valid' as const }; s.mealRequests.push(r); return r;
    }
    case 'review': {
      const o = s.orders.find(o => o.id === p.orderId) ?? fail('NOT_FOUND', 404); if (o.state === 'withdrawn') fail('ORDER_WITHDRAWN', 409); if (localDate(now) < o.mealDate) fail('REVIEW_TOO_EARLY', 409);
      if(o.imported)fail('IMPORTED_ARCHIVE',409);
      if (s.reviews.some(r => r.orderId === o.id && r.authorId === uid)) fail('REVIEW_ALREADY_EXISTS', 409);
      const r = { id: id(), orderId: o.id, authorId: uid, authorName: m.name, ...validateReview(p.stars, p.note), sentAt: iso(now) }; s.reviews.push(r); return r;
    }
    case 'pass': {
      if (!t || t.id !== p.turnId || t.revision !== p.revision) fail('STALE_TURN', 409);
      if (!(t.mode === 'user' && t.assigneeId === uid) && !(s.group.creatorId === uid && s.group.allowTurnPass)) fail('FORBIDDEN', 403);
      if (t.status !== 'waiting' || eligible(s, t.mode).filter(x => x !== t.assigneeId).length === 0) fail('TURN_NOT_PASSABLE', 409);
      t.status = 'passed'; t.passedBy = uid; t.endedAt = iso(now); t.revision++; openNext(s, now); return {};
    }
    case 'poll': {
      if (!t || t.id !== p.turnId) fail('STALE_TURN', 409); if (!canPropose(s, uid)) fail('FORBIDDEN', 403); if (t.status !== 'waiting') fail('CHOICE_TAKEN', 409);
      if (!Array.isArray(p.options) || p.options.length < 2 || p.options.length > 3) fail('POLL_OPTIONS_REQUIRED');
      const options = p.options.map(validateVenue);
      const optionKeys = options.map(v => v.reuseVenueId ? `id:${v.reuseVenueId}` : v.menuUrl ? `url:${v.menuUrl}` : `manual:${v.municipalityCode}:${normalizeSearch(v.name)}`);
      if (new Set(optionKeys).size !== options.length || options.some((v,i) => options.slice(0,i).some(other => v.menuUrl && v.menuUrl === other.menuUrl))) fail('DISTINCT_OPTIONS_REQUIRED');
      const mealDate = scheduledOnly(t, validateMealDate(p.mealDate)), cutoffAt = validateCutoff(p.cutoffAt, mealDate, now), voteCutoffAt = validateCutoff(p.voteCutoffAt, mealDate, now); if (voteCutoffAt >= cutoffAt) fail('INVALID_CUTOFF');
      if (p.subgroupId && !s.subgroups.some(g => g.active && g.id === p.subgroupId)) fail('NOT_FOUND', 404);
      const voters = s.members.filter(m => m.active && (!p.subgroupId || m.subgroupId === p.subgroupId)).map(m => m.id); if (!voters.length) fail('NO_ELIGIBLE');
      const previous = s.polls.at(-1); if (previous && ['open', 'decision'].includes(previous.state)) fail('POLL_ACTIVE', 409); if (previous) { s.pollVotes = s.pollVotes.filter(v => v.pollId !== previous.id); previous.eligible = []; }
      const poll: Poll = { id: id(), createdAt:iso(now), turnId: t.id, authorId: uid, options: options.map(venue => ({ id: id(), venue })), eligible: voters, subgroupId: p.subgroupId ? String(p.subgroupId) : null, mealDate, cutoffAt, voteCutoffAt, state: 'open', counts: options.map(()=>0), payment: resolvePayment(s, p.payment) }; s.polls.push(poll); t.status = 'polling'; t.pollId = poll.id; t.revision++; return poll;
    }
    case 'vote': {
      const poll = s.polls.find(v => v.id === p.pollId) ?? fail('NOT_FOUND', 404); if (poll.state !== 'open' || now >= Date.parse(poll.voteCutoffAt)) fail('POLL_CLOSED', 409);
      if (!poll.eligible.includes(uid) || (poll.subgroupId && m.subgroupId !== poll.subgroupId)) fail('FORBIDDEN', 403); if (!poll.options.some(o => o.id === p.optionId)) fail('INVALID_OPTION'); if (s.pollVotes.some(v => v.pollId === poll.id && v.authorId === uid)) fail('VOTE_ALREADY_EXISTS', 409);
      s.pollVotes.push({ id: id(), pollId: poll.id, authorId: uid, optionId: String(p.optionId) }); poll.counts = poll.options.map(o => s.pollVotes.filter(v => v.pollId === poll.id && v.optionId === o.id).length); return {};
    }
    case 'resolve': {
      const poll = s.polls.find(v => v.id === p.pollId) ?? fail('NOT_FOUND', 404); if (poll.authorId !== uid) fail('FORBIDDEN', 403); if (poll.state !== 'decision' || t?.pollId !== poll.id) fail('POLL_CLOSED', 409);
      const option = poll.options.find(v => v.id === p.optionId) ?? fail('INVALID_OPTION'), max = Math.max(...poll.counts); if (max && poll.counts[poll.options.indexOf(option)] !== max) fail('INVALID_OPTION');
      if (now >= Date.parse(poll.cutoffAt)) { poll.recoveredLate = true; poll.mealDate = scheduledOnly(t, validateMealDate(p.mealDate)); poll.cutoffAt = validateCutoff(p.cutoffAt, poll.mealDate, now); }
      const o = publish(s, m, option.venue, poll.mealDate, poll.cutoffAt, now, poll.payment, poll.id); poll.state = 'resolved'; poll.orderId = o.id; poll.resolution = max ? 'author_tie' : 'author_zero'; return o;
    }
    case 'payment': {
      // Who really paid is often known only after lunch: the venue chooser or an admin can correct it at any time.
      const o = s.orders.find(o => o.id === p.orderId) ?? fail('NOT_FOUND', 404); if (o.authorId !== uid && m.role !== 'admin') fail('FORBIDDEN', 403);
      if (o.state === 'withdrawn') fail('ORDER_WITHDRAWN', 409); if (o.imported) fail('IMPORTED_ARCHIVE', 409);
      const before = o.payment?.payerId; o.payment = resolvePayment(s, { mode: p.mode, payerId: p.payerId }); if (o.payment.payerId !== before) delete o.repaid;
      if (s.orders.filter(x => x.state === 'active').at(-1) === o) s.group.payment = o.payment; return o.payment;
    }
    case 'repaid': {
      // Only the member who paid for everyone ticks who has given the money back.
      const o = s.orders.find(o => o.id === p.orderId) ?? fail('NOT_FOUND', 404); if (!isPayer(o.payment, uid)) fail('FORBIDDEN', 403); if (o.state === 'withdrawn') fail('ORDER_WITHDRAWN', 409);
      if (typeof p.repaid !== 'boolean' || p.authorId === uid || !s.mealRequests.some(r => r.orderId === o.id && r.state === 'valid' && r.authorId === p.authorId)) fail('INVALID_INPUT');
      const list = (o.repaid ?? []).filter(x => x !== p.authorId); if (p.repaid) list.push(String(p.authorId)); o.repaid = list; return { repaid: list };
    }
    case 'cancelPoll': {
      const poll = s.polls.find(v => v.id === p.pollId) ?? fail('NOT_FOUND', 404);
      if (poll.authorId !== uid && !(s.group.creatorId===uid&&!s.members.some(m=>m.id===poll.authorId&&m.active))) fail('FORBIDDEN', 403);
      if (!['open', 'decision'].includes(poll.state) || t?.pollId !== poll.id) fail('POLL_CLOSED', 409);
      poll.state = 'cancelled'; t.status = 'waiting'; delete t.pollId; t.revision++; advance(s,now); return {};
    }
    default: return fail('NOT_FOUND', 404);
  }
}
export function orderDetail(s: GroupState, o: Order, uid: string, now: number): OrderDetail {
  const reviews = s.reviews.filter(r => r.orderId === o.id), meals = s.mealRequests.filter(r => r.orderId === o.id && r.state === 'valid');
  return { ...o, pollRecoveredLate:!!s.polls.find(p=>p.id===o.pollId)?.recoveredLate, reviews, reviewCount: reviews.length, average: reviewAverage(reviews), participantCount: meals.length, totalCents: meals.reduce((n, r) => n + r.priceCents, 0), myMealRequest: s.mealRequests.find(r => r.orderId === o.id && r.authorId === uid) ?? null, myReview: reviews.find(r => r.authorId === uid) ?? null, collectionOpen: o.state === 'active' && current(s)?.activeOrderId === o.id && now < Date.parse(o.cutoffAt),
    // Whoever chose the venue places the order and whoever pays for everyone settles it: only they get the full list.
    ...(uid === o.authorId || isPayer(o.payment, uid) ? { mealRequests: meals } : {}), repaid: isPayer(o.payment, uid) ? o.repaid ?? [] : undefined };
}
export function view(s: GroupState, uid: string, now: number): Omit<GroupView, 'progress'> {
  const m = member(s, uid), t = current(s), poll = s.polls.find(p => p.id === t?.pollId);
  const publicPoll = poll ? { ...poll, myVote: s.pollVotes.find(v => v.pollId === poll.id && v.authorId === uid)?.optionId ?? null, canVote: poll.eligible.includes(uid) && (!poll.subgroupId || m.subgroupId === poll.subgroupId) } : null;
  if (publicPoll) delete (publicPoll as Partial<Poll>).eligible;
  return { group: s.group, members: s.members.filter(m => m.active), subgroups: s.subgroups, turn: t ?? null, nextAssignee: nextAssignee(s, now), poll: publicPoll, currentOrder: (o => o ? orderDetail(s, o, uid, now) : null)(s.orders.find(o => o.id === t?.activeOrderId)), canPropose: !!t && t.status === 'waiting' && canPropose(s, uid), canPass: !!t && t.status === 'waiting' && eligible(s, t.mode).some(x => x !== t.assigneeId) && ((t.mode === 'user' && t.assigneeId === uid) || (s.group.creatorId === uid && s.group.allowTurnPass)), isAdmin: m.role === 'admin', isCreator: s.group.creatorId === uid, serverTime: iso(now) };
}
