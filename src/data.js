export const GRID_SIZE = 3;
export const TILE_COUNT = GRID_SIZE * GRID_SIZE;

export const RESOURCES = ['timber', 'marble', 'favor'];

export const RESOURCE_META = {
  timber: { id: 'timber', name: 'Timber', short: 'T', color: '#c48a47' },
  marble: { id: 'marble', name: 'Marble', short: 'M', color: '#d9dfe8' },
  favor: { id: 'favor', name: 'Favor', short: 'F', color: '#e8c452' },
};

export const INITIAL_RESOURCES = {
  timber: 15,
  marble: 0,
  favor: 0,
};

export const COST_SCALE_FACTOR = 1.35;
export const DEMOLISH_REFUND_RATE = 0.5;
export const INSPIRE_COOLDOWN_SEC = 3;
export const INSPIRE_EMPTY_TIMBER = 1;
export const INSPIRE_BUILT_SECONDS = 2;

export const BUILDING_ORDER = [
  'lumber_camp',
  'quarry',
  'temple',
  'aqueduct',
  'agora',
  'oracle',
];

export const BUILDINGS = {
  lumber_camp: {
    id: 'lumber_camp',
    code: 'LC',
    name: 'Lumber Camp',
    age: 1,
    color: '#5a7d4c',
    baseCost: { timber: 10, marble: 0, favor: 0 },
    baseRate: { timber: 1.0, marble: 0, favor: 0 },
    ruleText: '+1.0 T/s | +25% per adj Lumber Camp',
    shortRule: 'Base +1.0 T/s • +25% per adj LC',
  },
  quarry: {
    id: 'quarry',
    code: 'QR',
    name: 'Quarry',
    age: 1,
    color: '#76828e',
    baseCost: { timber: 25, marble: 0, favor: 0 },
    baseRate: { timber: 0, marble: 0.8, favor: 0 },
    ruleText: '+0.8 M/s | +50% if adj to ≥1 Lumber Camp',
    shortRule: 'Base +0.8 M/s • +50% if adj ≥1 LC',
  },
  temple: {
    id: 'temple',
    code: 'TM',
    name: 'Temple',
    age: 2,
    color: '#b68f3c',
    baseCost: { timber: 35, marble: 30, favor: 0 },
    baseRate: { timber: 0, marble: 0, favor: 0.6 },
    ruleText: '+0.6 F/s | +50% per adj Quarry',
    shortRule: 'Base +0.6 F/s • +50% per adj QR',
  },
  aqueduct: {
    id: 'aqueduct',
    code: 'AQ',
    name: 'Aqueduct',
    age: 2,
    color: '#3f7ea6',
    baseCost: { timber: 0, marble: 45, favor: 0 },
    baseRate: { timber: 0, marble: 0, favor: 0 },
    ruleText: 'No base output | Boosts all adj tiles +50%',
    shortRule: 'Aura • Boosts all adj tiles +50%',
  },
  agora: {
    id: 'agora',
    code: 'AG',
    name: 'Agora',
    age: 3,
    color: '#a85d44',
    baseCost: { timber: 60, marble: 60, favor: 25 },
    baseRate: { timber: 0, marble: 0, favor: 0 },
    perUniqueAdjRate: { timber: 1.0, marble: 0.8, favor: 0.5 },
    ruleText: '+1.0 T, +0.8 M, +0.5 F per unique adj building type',
    shortRule: '+1T/+0.8M/+0.5F per unique adj type',
  },
  oracle: {
    id: 'oracle',
    code: 'OR',
    name: 'Oracle',
    age: 3,
    color: '#7a57a3',
    baseCost: { timber: 0, marble: 80, favor: 45 },
    baseRate: { timber: 0, marble: 0, favor: 1.0 },
    ruleText: '+1.0 F/s | +100% Favor output of adj Temples',
    shortRule: 'Base +1.0 F/s • Adj Temple +100%',
  },
};

export const WONDER_STAGES = [
  {
    stage: 1,
    name: 'Pedestal',
    cost: { timber: 80, marble: 40, favor: 0 },
    unlocksAge: 2,
    rewardText: 'Unlocks Age II (Temple, Aqueduct)',
  },
  {
    stage: 2,
    name: 'Bronze Frame',
    cost: { timber: 180, marble: 140, favor: 50 },
    unlocksAge: 3,
    rewardText: 'Unlocks Age III (Agora, Oracle)',
  },
  {
    stage: 3,
    name: 'Sun Crown',
    cost: { timber: 450, marble: 380, favor: 220 },
    unlocksAge: 3,
    rewardText: 'Completes the Colossus — Victory!',
  },
];

export const AGE_LABELS = {
  1: 'Age I — Settlement',
  2: 'Age II — Polis',
  3: 'Age III — Golden Age',
};

export const TERRAIN_ORDER = ['grove', 'vein', 'spring'];

export const TERRAINS = {
  grove: {
    id: 'grove',
    name: 'Sacred Grove',
    shortLabel: 'Grove +50% T',
    resource: 'timber',
    bonusPct: 50,
    description: '+50% Timber output on this plot',
  },
  vein: {
    id: 'vein',
    name: 'Marble Vein',
    shortLabel: 'Vein +50% M',
    resource: 'marble',
    bonusPct: 50,
    description: '+50% Marble output on this plot',
  },
  spring: {
    id: 'spring',
    name: 'Oracle Spring',
    shortLabel: 'Spring +50% F',
    resource: 'favor',
    bonusPct: 50,
    description: '+50% Favor output on this plot',
  },
};

export const MEDAL_TIERS = [
  { id: 'gold', name: 'Gold Laurel', icon: '🥇', maxSec: 240, label: '≤ 04:00' },
  { id: 'silver', name: 'Silver Laurel', icon: '🥈', maxSec: 330, label: '≤ 05:30' },
  { id: 'bronze', name: 'Bronze Laurel', icon: '🥉', maxSec: Infinity, label: 'Complete' },
];
