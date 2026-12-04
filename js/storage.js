const STORAGE_KEY = 'fakkaha_belmasry_v1';

export const MAX_STAR_HINTS = 2;
export const HINT_1_STAR_COST = 1;
export const HINT_2_STAR_COST = 2;
export const MAX_FREE_EXTRA_HINTS_PER_DAY = 2;

export function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getYesterdayDateKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function getDefaultState() {
  return {
    points: 0,
    stars: 2,
    starHintsUsed: 0,
    streak: 0,
    bestStreak: 0,
    lastDailySolvedDate: null,
    currentStageIndex: 0,
    solvedPuzzles: {},
    dailyState: null,
    activeRound: null,
    freeExtraHints: {
      date: getLocalDateKey(),
      used: 0,
    },
    roundsSinceInterstitial: 0,
    settings: {
      soundMuted: false,
      adsEnabled: true,
    },
  };
}

export function loadGameState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    const defaults = getDefaultState();
    return {
      ...defaults,
      ...parsed,
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      freeExtraHints: { ...defaults.freeExtraHints, ...(parsed.freeExtraHints || {}) },
      solvedPuzzles: parsed.solvedPuzzles || {},
    };
  } catch {
    return getDefaultState();
  }
}

export function saveGameState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function resetGameProgress(keepSettings = true) {
  const current = loadGameState();
  const fresh = getDefaultState();
  if (keepSettings) fresh.settings = { ...current.settings };
  saveGameState(fresh);
  return fresh;
}
