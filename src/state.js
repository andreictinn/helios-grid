import { BUILDINGS, INITIAL_RESOURCES, TILE_COUNT } from './data.js';

export const STORAGE_KEY = 'helios-grid-m1-save';
export const RECORDS_KEY = 'helios-grid-records';

export function loadRecords(storage = globalThis.localStorage) {
  const defaults = { wins: 0, bestTimeSec: null, fewestRemodels: null };
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(RECORDS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      wins: Number.isInteger(parsed?.wins) ? Math.max(0, parsed.wins) : 0,
      bestTimeSec: Number.isFinite(parsed?.bestTimeSec) ? Math.max(0, parsed.bestTimeSec) : null,
      fewestRemodels: Number.isInteger(parsed?.fewestRemodels) ? Math.max(0, parsed.fewestRemodels) : null,
    };
  } catch {
    return defaults;
  }
}

export function recordVictory(state, storage = globalThis.localStorage) {
  const prev = loadRecords(storage);
  const isNewBestTime = prev.bestTimeSec === null || state.elapsedSec < prev.bestTimeSec;
  const next = {
    wins: prev.wins + 1,
    bestTimeSec: isNewBestTime ? state.elapsedSec : prev.bestTimeSec,
    fewestRemodels:
      prev.fewestRemodels === null
        ? state.stats.demolishes
        : Math.min(prev.fewestRemodels, state.stats.demolishes),
  };
  if (storage) {
    try {
      storage.setItem(RECORDS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return { records: next, isNewBestTime };
}

export function createInitialState() {
  return {
    resources: { ...INITIAL_RESOURCES },
    grid: Array(TILE_COUNT).fill(null),
    age: 1,
    wonderStage: 0,
    elapsedSec: 0,
    stats: {
      builds: 0,
      demolishes: 0,
      inspires: 0,
    },
    tileCooldowns: Array(TILE_COUNT).fill(0),
  };
}

function sanitizeState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;

  const resources = {
    timber: Number.isFinite(raw.resources?.timber) ? Math.max(0, raw.resources.timber) : base.resources.timber,
    marble: Number.isFinite(raw.resources?.marble) ? Math.max(0, raw.resources.marble) : base.resources.marble,
    favor: Number.isFinite(raw.resources?.favor) ? Math.max(0, raw.resources.favor) : base.resources.favor,
  };

  const grid = Array.isArray(raw.grid) && raw.grid.length === TILE_COUNT
    ? raw.grid.map((id) => (typeof id === 'string' && BUILDINGS[id] ? id : null))
    : base.grid;

  const tileCooldowns = Array.isArray(raw.tileCooldowns) && raw.tileCooldowns.length === TILE_COUNT
    ? raw.tileCooldowns.map((cd) => (Number.isFinite(cd) ? Math.max(0, cd) : 0))
    : base.tileCooldowns;

  const wonderStage = Number.isInteger(raw.wonderStage)
    ? Math.min(3, Math.max(0, raw.wonderStage))
    : base.wonderStage;

  const minAgeForStage = wonderStage >= 2 ? 3 : wonderStage >= 1 ? 2 : 1;
  const age = Number.isInteger(raw.age)
    ? Math.min(3, Math.max(minAgeForStage, raw.age))
    : minAgeForStage;

  const elapsedSec = Number.isFinite(raw.elapsedSec) ? Math.max(0, raw.elapsedSec) : 0;

  const stats = {
    builds: Number.isInteger(raw.stats?.builds) ? Math.max(0, raw.stats.builds) : 0,
    demolishes: Number.isInteger(raw.stats?.demolishes) ? Math.max(0, raw.stats.demolishes) : 0,
    inspires: Number.isInteger(raw.stats?.inspires) ? Math.max(0, raw.stats.inspires) : 0,
  };

  return {
    resources,
    grid,
    age,
    wonderStage,
    elapsedSec,
    stats,
    tileCooldowns,
  };
}

export function saveState(state, storage = globalThis.localStorage) {
  if (!storage) return false;
  try {
    const payload = {
      resources: state.resources,
      grid: state.grid,
      age: state.age,
      wonderStage: state.wonderStage,
      elapsedSec: state.elapsedSec,
      stats: state.stats,
      tileCooldowns: state.tileCooldowns,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadState(storage = globalThis.localStorage) {
  if (!storage) return createInitialState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createInitialState();
  }
}

export function resetState(storage = globalThis.localStorage) {
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  return createInitialState();
}
