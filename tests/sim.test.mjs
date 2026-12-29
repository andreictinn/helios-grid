import test from 'node:test';
import assert from 'node:assert/strict';

import { BUILDINGS, WONDER_STAGES } from '../src/data.js';
import { createInitialState, generateIslandTerrain, getMedalForTime } from '../src/state.js';
import {
  build,
  buildWonderStage,
  calcGridRates,
  calcTileRate,
  canAfford,
  demolish,
  getBuildCost,
  inspireTile,
  isVictory,
  previewBuildImpact,
  tick,
} from '../src/sim.js';

function approxEqual(actual, expected, eps = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `Expected ${actual} to be within ${eps} of ${expected}`
  );
}

test('initial state matches M1 specification', () => {
  const state = createInitialState();
  assert.deepEqual(state.resources, { timber: 15, marble: 0, favor: 0 });
  assert.equal(state.grid.length, 9);
  assert.ok(state.grid.every((tile) => tile === null));
  assert.equal(state.age, 1);
  assert.equal(state.wonderStage, 0);
  assert.equal(state.elapsedSec, 0);
  assert.deepEqual(state.tileCooldowns, Array(9).fill(0));
});

test('(a) adjacency math is additive, orthogonal-only, and exact', () => {
  const state = createInitialState();
  state.age = 3;
  // Grid layout (indices 0..8):
  // 0: LC   1: QR   2: LC
  // 3: AQ   4: TM   5: OR
  // 6: LC   7: AG   8: null
  state.grid = [
    'lumber_camp', 'quarry', 'lumber_camp',
    'aqueduct',    'temple', 'oracle',
    'lumber_camp', 'agora',  null,
  ];

  const rates = calcGridRates(state);

  // Tile 1 (Quarry): adj to 2 Lumber Camps (0, 2) -> flat +50% (not +100%)
  // Base 0.8 M/s * 1.5 = 1.2 M/s
  assert.equal(rates.tiles[1].bonusPct, 50);
  approxEqual(rates.tiles[1].rate.marble, 1.2);

  // Tile 4 (Temple): adj to Quarry (1: +50%), Aqueduct (3: +50%), Oracle (5: +100%), Agora (7: +0%)
  // Additive total = +200% (x3.0). Base 0.6 F/s * 3.0 = 1.8 F/s
  assert.equal(rates.tiles[4].bonusPct, 200);
  approxEqual(rates.tiles[4].multiplier, 3.0);
  approxEqual(rates.tiles[4].rate.favor, 1.8);

  // Tile 0 (Lumber Camp): adj to Quarry (1) and Aqueduct (3: +50%).
  // Diagonal Lumber Camp at 2 or 6 must NOT count!
  assert.equal(rates.tiles[0].bonusPct, 50);
  approxEqual(rates.tiles[0].rate.timber, 1.5);

  // Tile 7 (Agora): adj to Temple (4) and Lumber Camp (6) -> 2 unique types
  // Base = 2 * (1.0 T, 0.8 M, 0.5 F) = (2.0 T, 1.6 M, 1.0 F), no aqueduct adj -> bonus 0%
  assert.equal(rates.tiles[7].bonusPct, 0);
  approxEqual(rates.tiles[7].rate.timber, 2.0);
  approxEqual(rates.tiles[7].rate.marble, 1.6);
  approxEqual(rates.tiles[7].rate.favor, 1.0);

  // Test Agora duplicate neighbor types + Aqueduct additive boost
  const agoraState = createInitialState();
  agoraState.age = 3;
  // 1: LC, 3: LC, 4: AG, 5: AQ -> unique adj types = {lumber_camp, aqueduct} = 2
  // Base = (2.0 T, 1.6 M, 1.0 F), Aqueduct adds +50% -> (3.0 T, 2.4 M, 1.5 F)
  agoraState.grid[1] = 'lumber_camp';
  agoraState.grid[3] = 'lumber_camp';
  agoraState.grid[4] = 'agora';
  agoraState.grid[5] = 'aqueduct';

  const agTile = calcTileRate(agoraState, 4);
  assert.equal(agTile.bonusPct, 50);
  approxEqual(agTile.rate.timber, 3.0);
  approxEqual(agTile.rate.marble, 2.4);
  approxEqual(agTile.rate.favor, 1.5);

  // Test Lumber Camp additive stacking with 2 orthogonal Lumber Camps
  const lcState = createInitialState();
  lcState.grid[1] = 'lumber_camp';
  lcState.grid[3] = 'lumber_camp';
  lcState.grid[4] = 'lumber_camp';
  lcState.grid[0] = 'lumber_camp'; // diagonal to 4, orthogonal to 1 and 3
  const centerLc = calcTileRate(lcState, 4);
  assert.equal(centerLc.bonusPct, 50); // 25% + 25% from tiles 1 and 3 only
  approxEqual(centerLc.rate.timber, 1.5);
});

test('(b) demolishing an Aqueduct leaves zero ghost bonuses on neighbours', () => {
  const state = createInitialState();
  state.age = 3;
  // Center (4) = Aqueduct; orthogonal neighbours 1 (LC), 3 (QR), 5 (TM), 7 (OR)
  state.grid[4] = 'aqueduct';
  state.grid[1] = 'lumber_camp';
  state.grid[3] = 'quarry';
  state.grid[5] = 'temple';
  state.grid[7] = 'oracle';

  const before = calcGridRates(state);
  assert.equal(before.tiles[1].bonusPct, 50);
  assert.equal(before.tiles[3].bonusPct, 50);
  assert.equal(before.tiles[5].bonusPct, 50);
  assert.equal(before.tiles[7].bonusPct, 50);
  approxEqual(before.tiles[1].rate.timber, 1.5);
  approxEqual(before.tiles[3].rate.marble, 1.2);
  approxEqual(before.tiles[5].rate.favor, 0.9);
  approxEqual(before.tiles[7].rate.favor, 1.5);

  const res = demolish(state, 4);
  assert.equal(res.ok, true);
  assert.equal(state.grid[4], null);

  const after = calcGridRates(state);
  for (const idx of [1, 3, 5, 7]) {
    assert.equal(after.tiles[idx].bonusPct, 0);
    assert.equal(after.tiles[idx].bonuses.length, 0);
  }
  approxEqual(after.tiles[1].rate.timber, 1.0);
  approxEqual(after.tiles[3].rate.marble, 0.8);
  approxEqual(after.tiles[5].rate.favor, 0.6);
  approxEqual(after.tiles[7].rate.favor, 1.0);
});

test('(c) cost scaling and demolish 50% base cost refund', () => {
  const state = createInitialState();
  state.age = 3;
  state.resources = { timber: 500, marble: 500, favor: 500 };

  // Build 1st Lumber Camp: cost = round(10 * 1.35^0) = 10 T
  assert.deepEqual(getBuildCost(state, 'lumber_camp'), { timber: 10, marble: 0, favor: 0 });
  assert.equal(build(state, 0, 'lumber_camp').ok, true);

  // Build 2nd Lumber Camp: cost = round(10 * 1.35^1) = 14 T
  assert.deepEqual(getBuildCost(state, 'lumber_camp'), { timber: 14, marble: 0, favor: 0 });
  assert.equal(build(state, 1, 'lumber_camp').ok, true);

  // Demolish 2nd Lumber Camp: refunds 50% of BASE cost (5 T), not scaled cost (7 T)
  const timberBefore = state.resources.timber;
  const demoLc = demolish(state, 1);
  assert.equal(demoLc.ok, true);
  assert.deepEqual(demoLc.refund, { timber: 5, marble: 0, favor: 0 });
  approxEqual(state.resources.timber, timberBefore + 5);

  // Verify 50% baseCost refund for every building type
  for (const [id, def] of Object.entries(BUILDINGS)) {
    const s = createInitialState();
    s.age = 3;
    s.resources = { timber: 1000, marble: 1000, favor: 1000 };
    assert.equal(build(s, 0, id).ok, true);
    const snap = { ...s.resources };
    const d = demolish(s, 0);
    assert.equal(d.ok, true);
    approxEqual(s.resources.timber, snap.timber + def.baseCost.timber * 0.5);
    approxEqual(s.resources.marble, snap.marble + def.baseCost.marble * 0.5);
    approxEqual(s.resources.favor, snap.favor + def.baseCost.favor * 0.5);
  }
});

test('(d) Age II/III unlock on Colossus stages 1 & 2, and victory triggers on stage 3', () => {
  const state = createInitialState();
  state.resources = { timber: 1000, marble: 1000, favor: 1000 };

  // Age II & III buildings locked in Age I
  assert.equal(build(state, 0, 'temple').reason, 'age_locked');
  assert.equal(build(state, 0, 'agora').reason, 'age_locked');

  // Stage 1: Pedestal (80 T, 40 M) -> unlocks Age II
  const s1 = buildWonderStage(state);
  assert.equal(s1.ok, true);
  assert.equal(s1.stage, 1);
  assert.equal(s1.victory, false);
  assert.equal(state.wonderStage, 1);
  assert.equal(state.age, 2);
  assert.equal(state.resources.timber, 1000 - WONDER_STAGES[0].cost.timber);
  assert.equal(state.resources.marble, 1000 - WONDER_STAGES[0].cost.marble);

  // Age II buildings now unlocked, Age III still locked
  assert.equal(build(state, 0, 'temple').ok, true);
  assert.equal(build(state, 1, 'agora').reason, 'age_locked');

  // Stage 2: Bronze Frame (180 T, 140 M, 50 F) -> unlocks Age III
  const s2 = buildWonderStage(state);
  assert.equal(s2.ok, true);
  assert.equal(s2.stage, 2);
  assert.equal(s2.victory, false);
  assert.equal(state.wonderStage, 2);
  assert.equal(state.age, 3);
  assert.equal(build(state, 1, 'agora').ok, true);

  // Stage 3: Sun Crown (450 T, 380 M, 220 F) -> Victory
  tick(state, 12.5);
  assert.equal(state.elapsedSec, 12.5);

  const s3 = buildWonderStage(state);
  assert.equal(s3.ok, true);
  assert.equal(s3.stage, 3);
  assert.equal(s3.victory, true);
  assert.equal(isVictory(state), true);

  // Post-victory tick freezes timer and resources
  const snapResources = { ...state.resources };
  tick(state, 10);
  assert.equal(state.elapsedSec, 12.5);
  assert.deepEqual(state.resources, snapResources);
  assert.equal(buildWonderStage(state).reason, 'already_complete');
});

test('inspire click gives +1 T on empty, +2s boosted output on built, with 3s cooldown', () => {
  const state = createInitialState();

  // Empty tile inspire
  const r1 = inspireTile(state, 0);
  assert.equal(r1.ok, true);
  assert.deepEqual(r1.gained, { timber: 1, marble: 0, favor: 0 });
  assert.equal(state.resources.timber, 16);
  assert.equal(state.tileCooldowns[0], 3);

  // Blocked during cooldown
  assert.equal(inspireTile(state, 0).reason, 'cooldown');

  // Tick 3s clears cooldown
  tick(state, 3);
  assert.equal(state.tileCooldowns[0], 0);

  // Build two adjacent Lumber Camps (tiles 0 and 1 -> each produces 1.25 T/s)
  state.resources.timber = 100;
  assert.equal(build(state, 0, 'lumber_camp').ok, true);
  assert.equal(build(state, 1, 'lumber_camp').ok, true);

  const timberBefore = state.resources.timber;
  const r2 = inspireTile(state, 0);
  assert.equal(r2.ok, true);
  approxEqual(r2.gained.timber, 2.5); // 2s * 1.25 T/s
  approxEqual(state.resources.timber, timberBefore + 2.5);
  assert.equal(canAfford(state.resources, { timber: 50, marble: 0, favor: 0 }), true);
});

test('previewBuildImpact projects exact self + neighbor deltas without mutating state', () => {
  const state = createInitialState();
  state.age = 3;
  // Place Lumber Camp (1) and Temple (5) around empty center (4)
  state.grid[1] = 'lumber_camp';
  state.grid[5] = 'temple';

  const gridSnapshot = state.grid.slice();
  const impact = previewBuildImpact(state, 4, 'aqueduct');

  // Must not mutate state
  assert.deepEqual(state.grid, gridSnapshot);

  // Aqueduct boosts LC (+0.5 T/s) and Temple (+0.3 F/s)
  assert.equal(impact.boostedNeighbors, 2);
  approxEqual(impact.tileInfo.rate.timber, 0);
  approxEqual(impact.neighborDelta.timber, 0.5);
  approxEqual(impact.neighborDelta.favor, 0.3);
  approxEqual(impact.totalDelta.timber, 0.5);
  approxEqual(impact.totalDelta.favor, 0.3);
});

test('terrain modifiers add +50% to matching produced resource and stack additively', () => {
  const state = createInitialState({
    terrain: ['grove', 'vein', 'spring', null, null, null, null, null, null],
  });
  state.age = 3;

  // Lumber Camp on Sacred Grove (+50% T) adjacent to Lumber Camp at tile 3 (+25% T) -> +75% = 1.75 T/s
  state.grid[0] = 'lumber_camp';
  state.grid[3] = 'lumber_camp';
  const lcOnGrove = calcTileRate(state, 0);
  assert.equal(lcOnGrove.bonusPct, 75);
  approxEqual(lcOnGrove.rate.timber, 1.75);

  // Quarry on Oracle Spring (Favor terrain) gets 0% terrain bonus
  state.grid[2] = 'quarry';
  const qrOnSpring = calcTileRate(state, 2);
  assert.equal(qrOnSpring.bonusPct, 0);
  approxEqual(qrOnSpring.rate.marble, 0.8);

  // Agora on Marble Vein (tile 1) adjacent to LC (0) and QR (2) -> 2 unique types
  // Base = (2.0 T, 1.6 M, 1.0 F); Marble Vein boosts ONLY Marble by +50% -> (2.0 T, 2.4 M, 1.0 F)
  state.grid[1] = 'agora';
  const agOnVein = calcTileRate(state, 1);
  approxEqual(agOnVein.rate.timber, 2.0);
  approxEqual(agOnVein.rate.marble, 2.4);
  approxEqual(agOnVein.rate.favor, 1.0);

  // generateIslandTerrain places 1 of each terrain on 3 distinct plots
  const generated = generateIslandTerrain();
  assert.equal(generated.length, 9);
  assert.equal(generated.filter(Boolean).length, 3);
  assert.deepEqual(generated.filter(Boolean).sort(), ['grove', 'spring', 'vein']);
});

test('speedrun medal tiers award Gold, Silver, and Bronze based on elapsed time', () => {
  assert.equal(getMedalForTime(180).id, 'gold');
  assert.equal(getMedalForTime(240).id, 'gold');
  assert.equal(getMedalForTime(241).id, 'silver');
  assert.equal(getMedalForTime(330).id, 'silver');
  assert.equal(getMedalForTime(331).id, 'bronze');
});
