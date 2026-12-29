import {
  BUILDINGS,
  COST_SCALE_FACTOR,
  DEMOLISH_REFUND_RATE,
  GRID_SIZE,
  INSPIRE_BUILT_SECONDS,
  INSPIRE_COOLDOWN_SEC,
  INSPIRE_EMPTY_TIMBER,
  RESOURCES,
  TERRAINS,
  TILE_COUNT,
  WONDER_STAGES,
} from './data.js';

function emptyResources() {
  return { timber: 0, marble: 0, favor: 0 };
}

export function isValidTileIndex(index) {
  return Number.isInteger(index) && index >= 0 && index < TILE_COUNT;
}

export function getNeighbors(index) {
  if (!isValidTileIndex(index)) return [];
  const row = Math.floor(index / GRID_SIZE);
  const col = index % GRID_SIZE;
  const neighbors = [];
  if (row > 0) neighbors.push((row - 1) * GRID_SIZE + col);
  if (row < GRID_SIZE - 1) neighbors.push((row + 1) * GRID_SIZE + col);
  if (col > 0) neighbors.push(row * GRID_SIZE + (col - 1));
  if (col < GRID_SIZE - 1) neighbors.push(row * GRID_SIZE + (col + 1));
  return neighbors;
}

export function isVictory(state) {
  return state.wonderStage >= WONDER_STAGES.length;
}

export function countOwned(state, buildingId) {
  let count = 0;
  for (let i = 0; i < state.grid.length; i += 1) {
    if (state.grid[i] === buildingId) count += 1;
  }
  return count;
}

export function getBuildCost(state, buildingId) {
  const def = BUILDINGS[buildingId];
  if (!def) return null;
  const owned = countOwned(state, buildingId);
  const factor = Math.pow(COST_SCALE_FACTOR, owned);
  const cost = emptyResources();
  for (const res of RESOURCES) {
    const base = def.baseCost[res] || 0;
    cost[res] = base > 0 ? Math.round(base * factor) : 0;
  }
  return cost;
}

export function getDemolishRefund(buildingId) {
  const def = BUILDINGS[buildingId];
  if (!def) return emptyResources();
  const refund = emptyResources();
  for (const res of RESOURCES) {
    refund[res] = (def.baseCost[res] || 0) * DEMOLISH_REFUND_RATE;
  }
  return refund;
}

export function canAfford(resources, cost) {
  if (!resources || !cost) return false;
  for (const res of RESOURCES) {
    if ((resources[res] || 0) < (cost[res] || 0)) {
      return false;
    }
  }
  return true;
}

function spendResources(resources, cost) {
  for (const res of RESOURCES) {
    resources[res] -= cost[res] || 0;
  }
}

function addResources(resources, delta) {
  for (const res of RESOURCES) {
    resources[res] += delta[res] || 0;
  }
}

export function calcTileRate(state, index) {
  const buildingId = state.grid[index];
  const terrainId = Array.isArray(state.terrain) ? state.terrain[index] : null;
  const terrainDef = terrainId && TERRAINS[terrainId] ? TERRAINS[terrainId] : null;

  if (!buildingId || !BUILDINGS[buildingId]) {
    return {
      index,
      buildingId: null,
      terrainId: terrainDef ? terrainDef.id : null,
      baseRate: emptyResources(),
      bonusPct: 0,
      multiplier: 1,
      rate: emptyResources(),
      bonuses: [],
    };
  }

  const def = BUILDINGS[buildingId];
  const neighborIndices = getNeighbors(index);
  const neighborIds = neighborIndices
    .map((ni) => ({ index: ni, id: state.grid[ni] }))
    .filter((entry) => entry.id !== null);

  const baseRate = { ...def.baseRate };
  const bonuses = [];
  let bonusPct = 0;

  // Special base rate calculation for Agora: per unique adjacent building type
  if (buildingId === 'agora') {
    const uniqueTypes = new Set(neighborIds.map((n) => n.id));
    const uniqueCount = uniqueTypes.size;
    for (const res of RESOURCES) {
      baseRate[res] = (def.perUniqueAdjRate[res] || 0) * uniqueCount;
    }
  }

  // Incoming self-rules from adjacent tiles
  if (buildingId === 'lumber_camp') {
    for (const n of neighborIds) {
      if (n.id === 'lumber_camp') {
        bonusPct += 25;
        bonuses.push({
          kind: 'adjacency',
          sourceIndex: n.index,
          sourceId: n.id,
          label: 'Lumber Camp',
          pct: 25,
        });
      }
    }
  } else if (buildingId === 'quarry') {
    const adjLumber = neighborIds.find((n) => n.id === 'lumber_camp');
    if (adjLumber) {
      bonusPct += 50;
      bonuses.push({
        kind: 'adjacency',
        sourceIndex: adjLumber.index,
        sourceId: adjLumber.id,
        label: 'Lumber Camp',
        pct: 50,
      });
    }
  } else if (buildingId === 'temple') {
    for (const n of neighborIds) {
      if (n.id === 'quarry') {
        bonusPct += 50;
        bonuses.push({
          kind: 'adjacency',
          sourceIndex: n.index,
          sourceId: n.id,
          label: 'Quarry',
          pct: 50,
        });
      }
    }
  }

  // Outgoing aura bonuses from adjacent tiles (Aqueduct, Oracle)
  for (const n of neighborIds) {
    if (n.id === 'aqueduct') {
      bonusPct += 50;
      bonuses.push({
        kind: 'aura',
        sourceIndex: n.index,
        sourceId: n.id,
        label: 'Aqueduct Aura',
        pct: 50,
      });
    }
    if (n.id === 'oracle' && buildingId === 'temple') {
      bonusPct += 100;
      bonuses.push({
        kind: 'aura',
        sourceIndex: n.index,
        sourceId: n.id,
        label: 'Oracle Aura',
        pct: 100,
      });
    }
  }

  // Terrain modifier (additive +50% on matching produced resource)
  const terrainBonusByRes = emptyResources();
  if (terrainDef && baseRate[terrainDef.resource] > 0) {
    terrainBonusByRes[terrainDef.resource] = terrainDef.bonusPct;
    bonuses.push({
      kind: 'terrain',
      sourceIndex: index,
      sourceId: terrainDef.id,
      resource: terrainDef.resource,
      label: terrainDef.name,
      pct: terrainDef.bonusPct,
    });
  }

  const rate = emptyResources();
  for (const res of RESOURCES) {
    const resMultiplier = 1 + (bonusPct + terrainBonusByRes[res]) / 100;
    rate[res] = baseRate[res] * resMultiplier;
  }

  // Effective display bonusPct: universal bonus + terrain bonus if active
  const activeTerrainPct =
    terrainDef && baseRate[terrainDef.resource] > 0 ? terrainDef.bonusPct : 0;
  const totalDisplayBonusPct = bonusPct + activeTerrainPct;
  const multiplier = 1 + totalDisplayBonusPct / 100;

  return {
    index,
    buildingId,
    terrainId: terrainDef ? terrainDef.id : null,
    baseRate,
    bonusPct: totalDisplayBonusPct,
    multiplier,
    rate,
    bonuses,
  };
}

export function calcGridRates(state) {
  const tiles = [];
  const total = emptyResources();

  for (let i = 0; i < TILE_COUNT; i += 1) {
    const tileInfo = calcTileRate(state, i);
    tiles.push(tileInfo);
    for (const res of RESOURCES) {
      total[res] += tileInfo.rate[res];
    }
  }

  return { tiles, total };
}

/**
 * Computes which orthogonal neighbors have a synergy relationship with `index`
 * (either using the current building on `index` or a hypothetical `previewBuildingId`).
 */
export function getSynergyHighlights(state, index, previewBuildingId = null) {
  if (!isValidTileIndex(index)) {
    return { receivesFrom: [], boosts: [] };
  }

  const targetId = previewBuildingId ?? state.grid[index];
  if (!targetId || !BUILDINGS[targetId]) {
    return { receivesFrom: [], boosts: [] };
  }

  const neighbors = getNeighbors(index);
  const receivesFrom = new Set();
  const boosts = new Set();

  for (const ni of neighbors) {
    const nid = state.grid[ni];
    if (!nid) continue;

    // Does `ni` boost `index`?
    if (nid === 'aqueduct') receivesFrom.add(ni);
    if (targetId === 'lumber_camp' && nid === 'lumber_camp') receivesFrom.add(ni);
    if (targetId === 'quarry' && nid === 'lumber_camp') receivesFrom.add(ni);
    if (targetId === 'temple' && (nid === 'quarry' || nid === 'oracle')) receivesFrom.add(ni);
    if (targetId === 'agora') receivesFrom.add(ni);

    // Does `index` boost `ni`?
    if (targetId === 'aqueduct') boosts.add(ni);
    if (targetId === 'lumber_camp' && (nid === 'lumber_camp' || nid === 'quarry')) boosts.add(ni);
    if (targetId === 'quarry' && nid === 'temple') boosts.add(ni);
    if (targetId === 'oracle' && nid === 'temple') boosts.add(ni);
    if (nid === 'agora') boosts.add(ni);
  }

  return {
    receivesFrom: Array.from(receivesFrom),
    boosts: Array.from(boosts),
  };
}

/**
 * Purely simulates placing `buildingId` on `index` without mutating `state`.
 * Returns exact projected self rate, neighbor delta, and total island rate delta.
 */
export function previewBuildImpact(state, index, buildingId) {
  if (!isValidTileIndex(index) || !BUILDINGS[buildingId]) {
    return null;
  }

  const before = calcGridRates(state);
  const nextGrid = state.grid.slice();
  nextGrid[index] = buildingId;
  const after = calcGridRates({ ...state, grid: nextGrid });

  const tileInfo = after.tiles[index];
  const neighborDelta = emptyResources();
  const totalDelta = emptyResources();
  let boostedNeighbors = 0;

  for (let i = 0; i < TILE_COUNT; i += 1) {
    if (i === index) continue;
    let changed = false;
    for (const res of RESOURCES) {
      const diff = after.tiles[i].rate[res] - before.tiles[i].rate[res];
      if (Math.abs(diff) > 1e-9) {
        neighborDelta[res] += diff;
        if (diff > 0) changed = true;
      }
    }
    if (changed) boostedNeighbors += 1;
  }

  for (const res of RESOURCES) {
    totalDelta[res] = after.total[res] - before.total[res];
  }

  return {
    tileInfo,
    neighborDelta,
    totalDelta,
    boostedNeighbors,
  };
}

export function build(state, index, buildingId) {
  if (isVictory(state)) return { ok: false, reason: 'victory' };
  if (!isValidTileIndex(index)) return { ok: false, reason: 'invalid_tile' };
  if (state.grid[index] !== null) return { ok: false, reason: 'tile_occupied' };

  const def = BUILDINGS[buildingId];
  if (!def) return { ok: false, reason: 'unknown_building' };
  if (def.age > state.age) return { ok: false, reason: 'age_locked' };

  const cost = getBuildCost(state, buildingId);
  if (!canAfford(state.resources, cost)) return { ok: false, reason: 'insufficient_resources' };

  spendResources(state.resources, cost);
  state.grid[index] = buildingId;
  state.tileCooldowns[index] = 0;
  state.stats.builds += 1;

  return { ok: true, cost };
}

export function demolish(state, index) {
  if (isVictory(state)) return { ok: false, reason: 'victory' };
  if (!isValidTileIndex(index)) return { ok: false, reason: 'invalid_tile' };

  const buildingId = state.grid[index];
  if (!buildingId) return { ok: false, reason: 'tile_empty' };

  const refund = getDemolishRefund(buildingId);
  addResources(state.resources, refund);
  state.grid[index] = null;
  state.tileCooldowns[index] = 0;
  state.stats.demolishes += 1;

  return { ok: true, buildingId, refund };
}

export function inspireTile(state, index) {
  if (isVictory(state)) return { ok: false, reason: 'victory' };
  if (!isValidTileIndex(index)) return { ok: false, reason: 'invalid_tile' };
  if (state.tileCooldowns[index] > 0) return { ok: false, reason: 'cooldown' };

  const gained = emptyResources();
  if (state.grid[index] === null) {
    gained.timber = INSPIRE_EMPTY_TIMBER;
  } else {
    const tileInfo = calcTileRate(state, index);
    for (const res of RESOURCES) {
      gained[res] = tileInfo.rate[res] * INSPIRE_BUILT_SECONDS;
    }
  }

  addResources(state.resources, gained);
  state.tileCooldowns[index] = INSPIRE_COOLDOWN_SEC;
  state.stats.inspires += 1;

  return { ok: true, gained };
}

export function getNextWonderStage(state) {
  if (state.wonderStage >= WONDER_STAGES.length) return null;
  return WONDER_STAGES[state.wonderStage];
}

export function buildWonderStage(state) {
  const nextStage = getNextWonderStage(state);
  if (!nextStage) return { ok: false, reason: 'already_complete' };
  if (!canAfford(state.resources, nextStage.cost)) {
    return { ok: false, reason: 'insufficient_resources' };
  }

  spendResources(state.resources, nextStage.cost);
  state.wonderStage = nextStage.stage;
  if (nextStage.unlocksAge > state.age) {
    state.age = nextStage.unlocksAge;
  }

  return {
    ok: true,
    stage: nextStage.stage,
    age: state.age,
    victory: isVictory(state),
  };
}

export function tick(state, dt) {
  if (!Number.isFinite(dt) || dt <= 0) {
    return calcGridRates(state);
  }
  if (isVictory(state)) {
    return calcGridRates(state);
  }

  const rates = calcGridRates(state);
  for (const res of RESOURCES) {
    state.resources[res] += rates.total[res] * dt;
  }
  state.elapsedSec += dt;

  for (let i = 0; i < TILE_COUNT; i += 1) {
    if (state.tileCooldowns[i] > 0) {
      state.tileCooldowns[i] = Math.max(0, state.tileCooldowns[i] - dt);
    }
  }

  return rates;
}
