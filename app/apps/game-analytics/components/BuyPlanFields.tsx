import { decisionLabels, decisions, planDraft, planUpdate } from '../lib/buy-plan';
import type { PurchaseDecision } from '../lib/types';

type Draft = ReturnType<typeof planDraft>;
const field = 'mt-1 block min-w-0 w-full rounded-lg border border-white/15 bg-[#191922] p-2 text-sm text-white [color-scheme:dark]';

export function BuyPlanFields({ plan, change, msrp, target }: {
  plan: Draft; change: (plan: Draft) => void; msrp?: number; target?: number;
}) {
  const update = planUpdate(plan, msrp, target);
  return (
    <div className="grid grid-cols-2 gap-2 text-xs text-white/70">
      <label className="col-span-2">Purchase plan
        <select className={field} value={plan.decision} onChange={e => change({ ...plan, decision: e.target.value as PurchaseDecision })}>
          {decisions.map(d => <option key={d} value={d}>{decisionLabels[d]}</option>)}
        </select>
      </label>
      <label className="min-w-0">Target % off MSRP
        <input className={field} type="number" min="0" max="100" placeholder="Optional" value={plan.percent}
          onChange={e => change({ ...plan, percent: e.target.value })} />
      </label>
      <label className="min-w-0">Offer ends
        <input type="date" className={field} value={plan.offerEnd} onChange={e => change({ ...plan, offerEnd: e.target.value })} />
      </label>
      {(plan.decision === 'deadline' || plan.buyBy) && <label className="col-span-2">Buy by
        <input className={field} type="date" value={plan.buyBy} onChange={e => change({ ...plan, buyBy: e.target.value })} />
      </label>}
      {!update ? <p className="col-span-2 text-amber-300">
        {plan.decision === 'deadline' && !plan.buyBy ? 'Choose a purchase deadline.' :
          plan.percent ? 'Enter a discount from 0 to 100%.' : 'Enter a target price or discount.'}
      </p> : <p className="col-span-2 text-white/60">
        {plan.percent && !msrp && <>Add MSRP later to calculate a dollar target. </>}
        {update.targetPrice != null && <>Target ${update.targetPrice.toFixed(2)} · </>}
        {update.intent === 'committed' ? 'Included in planned spending' : 'Excluded from planned spending'}
      </p>}
    </div>
  );
}
