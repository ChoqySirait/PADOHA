import { ACT_ORDER, ActId, Difficulty } from '../config/acts';
import { readStorage, writeStorage } from './storage';

export const PROGRESS_STORAGE_KEY = 'padoha.progress.v1';

export interface BestRecord {
  readonly time: number;
  readonly rank: number;
  readonly hits: number;
  readonly perfectParries: number;
  readonly nearMisses: number;
  readonly unbrokenBindings: number;
}

export interface ProgressData {
  readonly highestAct: ActId;
  readonly completed: boolean;
  readonly bestRecords: Readonly<Partial<Record<Difficulty, BestRecord>>>;
}

const DEFAULT_PROGRESS: ProgressData = {
  highestAct: 1,
  completed: false,
  bestRecords: {},
};

const isActId = (v: unknown): v is ActId =>
  typeof v === 'number' && (ACT_ORDER as readonly number[]).includes(v);

const sanitizeRecord = (raw: unknown): BestRecord | null => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const time = num(o.time);
  const rank = num(o.rank);
  const hits = num(o.hits);
  const perfectParries = num(o.perfectParries);
  const nearMisses = num(o.nearMisses);
  const unbrokenBindings = num(o.unbrokenBindings);
  if (time === null || rank === null || hits === null || perfectParries === null || nearMisses === null || unbrokenBindings === null) {
    return null;
  }
  return {
    time,
    rank: Math.min(5, Math.max(1, Math.round(rank))),
    hits: Math.round(hits),
    perfectParries: Math.round(perfectParries),
    nearMisses: Math.round(nearMisses),
    unbrokenBindings: Math.round(unbrokenBindings),
  };
};

export function loadProgress(): ProgressData {
  const raw = readStorage(PROGRESS_STORAGE_KEY);
  if (!raw) return DEFAULT_PROGRESS;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return DEFAULT_PROGRESS;
    const o = parsed as Record<string, unknown>;
    const highestAct: ActId = isActId(o.highestAct) ? o.highestAct : 1;
    const completed = o.completed === true;
    const records: Partial<Record<Difficulty, BestRecord>> = {};
    if (typeof o.bestRecords === 'object' && o.bestRecords !== null && !Array.isArray(o.bestRecords)) {
      const r = o.bestRecords as Record<string, unknown>;
      for (const diff of ['relaxed', 'normal', 'wrath'] as const) {
        const rec = sanitizeRecord(r[diff]);
        if (rec) records[diff] = rec;
      }
    }
    return { highestAct, completed, bestRecords: records };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveProgress(data: ProgressData): void {
  writeStorage(PROGRESS_STORAGE_KEY, JSON.stringify(data));
}

export function recordActReached(act: ActId): ProgressData {
  const cur = loadProgress();
  if (act <= cur.highestAct) return cur;
  const next: ProgressData = { ...cur, highestAct: act };
  saveProgress(next);
  return next;
}

export function recordCampaignComplete(difficulty: Difficulty, record: BestRecord): { data: ProgressData; isNewBest: boolean } {
  const cur = loadProgress();
  const prev = cur.bestRecords[difficulty];
  const isNewBest = !prev || record.rank > prev.rank || (record.rank === prev.rank && record.time < prev.time);
  const bestRecords: Partial<Record<Difficulty, BestRecord>> = {
    ...cur.bestRecords,
    ...(isNewBest ? { [difficulty]: record } : {}),
  };
  const next: ProgressData = {
    highestAct: 4,
    completed: true,
    bestRecords,
  };
  saveProgress(next);
  return { data: next, isNewBest };
}
