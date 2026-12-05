import type { Locale, OrderMode, RotationMode, Theme, TurnStatus } from './index.ts';
/** Who pays a group order. The app only records it: purchase happens on the venue's site or delivery platform. 'one' names the member who pays for everyone. */
/** Order.repaid: authors of requests who gave the money back to the member who paid for everyone; ticked by that member only. */
export interface Payment { mode: 'each' | 'one'; payerId?: string; payerName?: string }
export interface Identity { sub: string; email: string; name: string; emailVerified: boolean; authoritativeEmail: boolean; hd?: string; picture?: string }
export interface Profile { id: string; name: string; email: string; locale: Locale; theme: Theme; preferences: string[]; municipalityCode?: string; municipalityName?: string; avatarUrl?: string; createdAt: string }
export interface Member { id: string; name: string; role: 'admin' | 'member'; subgroupId: string | null; active: boolean; historical?: boolean }
export interface Subgroup { id: string; name: string; active: boolean }
export interface Invite { id: string; email: string; hash: string; expiresAt: string; redeemedBy?: string }
export interface Round { id: string; index: number; mode: RotationMode; sequence: string[]; startedAt: string }
export interface Turn { id: string; roundId: string; position: number; index: number; mode: RotationMode; assigneeId: string; assigneeName: string; status: TurnStatus; revision: number; activeOrderId?: string; pollId?: string; openedAt: string; endedAt?: string; passedBy?: string; mealDate?: string }
export type DeliveryDay = { state: 'known' | 'closed' | 'unknown'; intervals: Array<{ from: string; to: string }> };
export interface VenueSnapshot { name: string; menuUrl?: string; municipalityCode: string; municipalityName: string; street?: string; postalCode?: string; city?: string; delivery: DeliveryDay[]; readAt?: string; source?: string; reuseVenueId?: string }
export interface Venue extends VenueSnapshot { id: string }
export interface Order { id: string; turnId: string; venueId: string; venue: VenueSnapshot; authorId: string; authorName: string; assigneeName: string; mode: RotationMode; mealDate: string; cutoffAt: string; state: 'active' | 'withdrawn'; createdAt: string; withdrawnAt?: string; pollId?: string; imported?: boolean; payment?: Payment; repaid?: string[] }
export interface MealRequest { id: string; orderId: string; authorId: string; authorName: string; itemsText: string; priceCents: number; sentAt: string; state: 'valid' | 'cancelled' }
export interface Review { id: string; orderId: string; authorId: string; authorName: string; stars: number; note: string; sentAt: string }
export interface Poll { id: string; turnId: string; authorId: string; options: Array<{ id: string; venue: VenueSnapshot }>; eligible: string[]; subgroupId: string | null; voteCutoffAt: string; cutoffAt: string; mealDate: string; state: 'open' | 'decision' | 'resolved' | 'cancelled'; counts: number[]; orderId?: string; resolution?: string; recoveredLate?: boolean; payment?: Payment; createdAt: string }
export interface PollVote { id: string; pollId: string; authorId: string; optionId: string }
export interface Group { id: string; name: string; creatorId: string; revision: number; orderMode?: OrderMode; rotationMode: RotationMode; sequence: string[]; allowTurnPass: boolean; mealDays?: number[]; started: boolean; currentTurnId?: string; createdAt: string; payment?: Payment }
export interface GroupState { group: Group; members: Member[]; subgroups: Subgroup[]; invites: Invite[]; rounds: Round[]; turns: Turn[]; venues: Venue[]; orders: Order[]; mealRequests: MealRequest[]; reviews: Review[]; polls: Poll[]; pollVotes: PollVote[] }
export interface PersonalOrder { id: string; venue: VenueSnapshot; mealDate: string; itemsText: string; priceCents: number; stars: number; note: string; createdAt: string }
/** priceCents is what counts in the person's total. A group order paid by one member counts in full for the payer (paidForCount requests, own request in shareCents) and zero for the others (own request in shareCents, payerName). */
export interface SummaryItem { kind: 'personal' | 'group'; id: string; groupId?: string; groupName?: string; active?: boolean; mealDate: string; venue: VenueSnapshot; itemsText: string; priceCents: number; stars?: number; note?: string; shareCents?: number; payerName?: string; paidForCount?: number }
export interface OrderDetail extends Order { pollRecoveredLate?: boolean; reviews: Review[]; average: number | null; reviewCount: number; participantCount: number; totalCents: number; myMealRequest: MealRequest | null; myReview: Review | null; collectionOpen: boolean; mealRequests?: MealRequest[] }
export interface GroupView { group: Group; members: Member[]; subgroups: Subgroup[]; turn: Turn | null; nextAssignee: string | null; poll: (Omit<Poll, 'eligible'> & { myVote: string | null; canVote: boolean }) | null; currentOrder: OrderDetail | null; progress: { orders: boolean; mealRequest: boolean; review: boolean }; canPropose: boolean; canPass: boolean; isAdmin: boolean; isCreator: boolean; serverTime: string }
export const ENTITY_KEYS = ['members', 'subgroups', 'invites', 'rounds', 'turns', 'venues', 'orders', 'mealRequests', 'reviews', 'polls', 'pollVotes'] as const;
export type EntityKey = typeof ENTITY_KEYS[number];
