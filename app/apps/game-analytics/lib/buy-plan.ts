import type { GameRecommendation, PurchaseDecision, PurchaseQueueEntry } from './types';
import { latestAvailableMonth, monthlyClaimDeadline } from './subscription-settings';
import { localPurchaseDate } from './purchase';

export const decisionLabels = {
  now: 'Buy now', sale: 'Buy next sale', discount: 'Wait for a specific discount',
  deadline: 'Buy before a date', potential: 'Potential purchase', reconsider: 'Reconsider',
};
export const decisions = Object.keys(decisionLabels) as PurchaseDecision[];

export function decisionFor(entry: PurchaseQueueEntry): PurchaseDecision {
  if (entry.purchaseDecision) return entry.purchaseDecision;
  if (entry.intent === 'maybe' || (!entry.intent && entry.isMaybe)) return 'potential';
  if (entry.intent === 'deferred') return entry.targetPrice == null ? 'reconsider' : 'discount';
  if (entry.buyByDate) return 'deadline';
  return entry.isDayOneBuy ? 'now' : entry.targetPrice != null ? 'discount' : 'sale';
}

export function planDraft(entry?: PurchaseQueueEntry) {
  return {
    decision: entry ? decisionFor(entry) : 'sale' as PurchaseDecision,
    percent: entry?.targetDiscountPercent?.toString() ?? '',
    buyBy: entry?.buyByDate ?? '',
    offerEnd: entry?.offerEndsOn ?? '',
  };
}

export function planUpdate(plan: ReturnType<typeof planDraft>, msrp?: number, target?: number) {
  const { decision, buyBy, offerEnd } = plan;
  const percent = plan.percent === '' ? null : Number(plan.percent);
  if (percent != null) {
    if (!Number.isFinite(percent) || percent < 0 || percent > 100 || (msrp != null && msrp < 0)) return null;
    if (msrp) target = Math.round(msrp * (100 - percent)) / 100;
  }
  if (decision === 'discount' && target == null && percent == null) return null;
  if (decision === 'deadline' && !buyBy) return null;
  const intent = decision === 'potential' ? 'maybe' : decision === 'reconsider' ? 'deferred' : 'committed';
  return {
    purchaseDecision: decision, intent, isMaybe: intent === 'maybe', isDayOneBuy: decision === 'now',
    targetPrice: target, targetDiscountPercent: percent, buyByDate: buyBy,
    offerEndsOn: offerEnd,
  } satisfies Partial<PurchaseQueueEntry>;
}

export function currentPlusDrop(rec: GameRecommendation, now = new Date()) {
  return rec.subscriptionService === 'PS Plus' && rec.catalogMonth === latestAvailableMonth(now)
    && rec.status !== 'dismissed' && rec.status !== 'played';
}

export function plusDeadline(rec: GameRecommendation, now = new Date()) {
  if (!currentPlusDrop(rec, now) || rec.subscriptionBucket !== 'monthly') return undefined;
  const date = monthlyClaimDeadline(rec.catalogMonth!);
  date.setDate(date.getDate() - 1);
  return localPurchaseDate(date);
}

export function plusMatch(entry: Pick<PurchaseQueueEntry, 'gameName' | 'platform' | 'rawgId'>, recs: GameRecommendation[], now = new Date()) {
  if (entry.platform && !/^(PS[45]|PlayStation)/i.test(entry.platform)) return undefined;
  return recs.find(rec => currentPlusDrop(rec, now) && (entry.rawgId && rec.rawgId
    ? entry.rawgId === rec.rawgId : entry.gameName.trim().toLowerCase() === rec.gameName.trim().toLowerCase()));
}

export function offerTiming(offerEnd: string, playDate?: string, today = localPurchaseDate()) {
  if (offerEnd < today) return 'Offer ended · check the price again';
  if (!playDate) return 'Play date unknown';
  return playDate > offerEnd ? 'Offer ends before planned play' : 'Offer covers planned play';
}
