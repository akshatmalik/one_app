'use client';

import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { getUserGamingPace } from '../lib/calculations';
import { EstimatorSettings, loadEstimatorSettings, saveEstimatorSettings } from '../lib/estimator-settings';
import type { Game } from '../lib/types';

// Refresh day-based recommendations even if the app stayed open overnight.
export function usePlanningSettings(userId: string, games: Game[]) {
  const [today, setToday] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  useEffect(() => {
    const refresh = () => setToday(format(new Date(), 'yyyy-MM-dd'));
    const interval = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const [override, setOverride] = useState<{ userId: string; settings: EstimatorSettings }>();
  const defaults = useMemo(() => loadEstimatorSettings(userId, getUserGamingPace(games)), [userId, games]);
  const settings = override?.userId === userId ? override.settings : defaults;
  const changeSettings = (next: EstimatorSettings) => {
    if (Object.values(next).some(n => !Number.isFinite(n) || n <= 0)) return;
    saveEstimatorSettings(userId, next);
    setOverride({ userId, settings: next });
  };
  return { today, settings, changeSettings };
}
