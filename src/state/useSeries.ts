import { useEffect, useReducer } from 'react';
import { createSeries, seriesReducer, type Series } from './series';

const STORAGE_KEY = 'draftlab.series.v1';

function loadSeries(): Series {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeries();
    const parsed = JSON.parse(raw) as Series;
    if (!parsed || !Array.isArray(parsed.games)) return createSeries();
    return parsed;
  } catch {
    return createSeries();
  }
}

export function useSeries() {
  const [series, dispatch] = useReducer(seriesReducer, null, loadSeries);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(series));
    } catch {
      /* storage full or blocked — the board still works in memory */
    }
  }, [series]);

  return [series, dispatch] as const;
}
