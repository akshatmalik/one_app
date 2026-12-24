'use client';

import { purchaseInsight, type CardPurchaseProps } from '../lib/card-purchase';

export function CardPurchase(props: CardPurchaseProps) {
  const insight = purchaseInsight(props);
  if (!insight) return null;
  const color = insight.tone === 'plus' ? 'text-indigo-200' : insight.tone === 'deal'
    ? 'text-emerald-200' : insight.tone === 'expired' ? 'text-amber-200' : 'text-cyan-200';
  return (
    <span className="block min-w-0 text-xs leading-relaxed">
      <span className={color}>{insight.title}</span>
      {insight.detail && <span className="block text-white/75 tabular-nums">{insight.detail}</span>}
    </span>
  );
}
