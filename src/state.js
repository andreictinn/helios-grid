import {
  BUILDINGS,
  INITIAL_RESOURCES,
  MEDAL_TIERS,
  TERRAIN_ORDER,
  TERRAINS,
  TILE_COUNT,
} from './data.js';

export const STORAGE_KEY = 'helios-grid-m1-save';
export const RECORDS_KEY = 'helios-grid-records';

const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 };

export function getMedalForTime(elapsedSec) {
  for (const tier of MEDAL_TIERS) {
    if (elapsedSec <= tier.maxSec) return tier;
  }
  return MEDAL_TIERS[MEDAL_TIERS.length - 1];
}

export function generateIslandTerrain(rng = Math.random) {
  const terrain = Array(TILE_COUNT).fill(null);
  const indices = Array.from({ length: TILE_COUNT }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  TERRAIN_ORDER.forEach((terrainId, idx) => {
    terrain[indices[idx]] = terrainId;
  });
  return terrain;
}

export function loadRecords(storage = globalThis.localStorage) {
  const defaults = { wins: 0, bestTimeSec: null, fewestRemodels: null, bestMedal: null };
  if (!storage) return defaults;
  try {
    const raw = storage.getItem(RECORDS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const bestTimeSec = Number.isFinite(parsed?.bestTimeSec) ? Math.max(0, parsed.bestTimeSec) : null;
    const derivedMedal = bestTimeSec !== null ? getMedalForTime(bestTimeSec).id : null;
    return {
      wins: Number.isInteger(parsed?.wins) ? Math.max(0, parsed.wins) : 0,
      bestTimeSec,
      fewestRemodels: Number.isInteger(parsed?.fewestRemodels) ? Math.max(0, parsed.fewestRemodels) : null,
      bestMedal: parsed?.bestMedal && MEDAL_RANK[parsed.bestMedal] ? parsed.bestMedal : derivedMedal,
    };
  } catch {
    return defaults;
  }
}

export function recordVictory(state, storage = globalThis.localStorage) {
  const prev = loadRecords(storage);
  const isNewBestTime = prev.bestTimeSec === null || state.elapsedSec < prev.bestTimeSec;
  const runMedal = getMedalForTime(state.elapsedSec);
  const bestMedal =
    !prev.bestMedal || MEDAL_RANK[runMedal.id] > MEDAL_RANK[prev.bestMedal]
      ? runMedal.id
      : prev.bestMedal;
  const next = {
    wins: prev.wins + 1,
    bestTimeSec: isNewBestTime ? state.elapsedSec : prev.bestTimeSec,
    fewestRemodels:
      prev.fewestRemodels === null
        ? state.stats.demolishes
        : Math.min(prev.fewestRemodels, state.stats.demolishes),
    bestMedal,
  };
  if (storage) {
    try {
      storage.setItem(RECORDS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return { records: next, isNewBestTime, medal: runMedal };
}

export function createInitialState(options = {}) {
  const terrain = Array.isArray(options.terrain) && options.terrain.length === TILE_COUNT
    ? options.terrain.slice()
    : options.withTerrain
      ? generateIslandTerrain(options.rng)
      : Array(TILE_COUNT).fill(null);

  return {
    resources: { ...INITIAL_RESOURCES },
    grid: Array(TILE_COUNT).fill(null),
    terrain,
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

  const terrain = Array.isArray(raw.terrain) && raw.terrain.length === TILE_COUNT
    ? raw.terrain.map((id) => (typeof id === 'string' && TERRAINS[id] ? id : null))
    : base.terrain;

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
    terrain,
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
      terrain: state.terrain || Array(TILE_COUNT).fill(null),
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

export function loadState(storage = globalThis.localStorage, fallbackOptions = {}) {
  if (!storage) return createInitialState(fallbackOptions);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState(fallbackOptions);
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createInitialState(fallbackOptions);
  }
}

export function resetState(storage = globalThis.localStorage, options = {}) {
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  return createInitialState(options);
}
