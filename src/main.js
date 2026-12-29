import { createAudio } from './audio.js';
import {
  build,
  buildWonderStage,
  demolish,
  inspireTile,
  tick,
} from './sim.js';
import {
  loadRecords,
  loadState,
  recordVictory,
  resetState,
  saveState,
} from './state.js';
import { createUI } from './ui.js';

const BG_IDLE_KEY = 'helios-grid-bg-idle';
const TERRAIN_PREF_KEY = 'helios-grid-terrain-enabled';
const SAVE_INTERVAL_SEC = 2;
const MAX_DT_SEC = 0.25;
const MAX_BG_CATCHUP_SEC = 3600;

function loadBoolPref(key, fallback = true) {
  try {
    const v = globalThis.localStorage?.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

const audio = createAudio();
let terrainEnabled = loadBoolPref(TERRAIN_PREF_KEY, true);
let state = loadState(globalThis.localStorage, { withTerrain: terrainEnabled });
let records = loadRecords();
let isNewBestTime = false;
let earnedMedal = null;
let bgIdleEnabled = loadBoolPref(BG_IDLE_KEY, true);
let lastFrameTime = performance.now();
let lastWallTime = Date.now();
let saveAccumulator = 0;

function renderNow() {
  ui.render(state, { records, isNewBestTime, medal: earnedMedal });
}

const ui = createUI({
  onBuild(index, buildingId) {
    const result = build(state, index, buildingId);
    if (result.ok) {
      audio.playBuild();
      saveState(state);
      renderNow();
    }
    return result;
  },
  onDemolish(index) {
    const result = demolish(state, index);
    if (result.ok) {
      audio.playDemolish();
      saveState(state);
      renderNow();
    }
    return result;
  },
  onInspire(index) {
    const result = inspireTile(state, index);
    if (result.ok) {
      audio.playInspire();
      saveState(state);
      renderNow();
    }
    return result;
  },
  onBuildWonder() {
    const result = buildWonderStage(state);
    if (result.ok) {
      if (result.victory) {
        const rec = recordVictory(state);
        records = rec.records;
        isNewBestTime = rec.isNewBestTime;
        earnedMedal = rec.medal;
        audio.playVictory();
      } else {
        audio.playWonderStage();
      }
      saveState(state);
      renderNow();
    }
    return result;
  },
  onReset() {
    state = resetState(globalThis.localStorage, { withTerrain: terrainEnabled });
    isNewBestTime = false;
    earnedMedal = null;
    saveState(state);
    renderNow();
  },
  onToggleTerrain() {
    terrainEnabled = !terrainEnabled;
    try {
      globalThis.localStorage?.setItem(TERRAIN_PREF_KEY, terrainEnabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    state = resetState(globalThis.localStorage, { withTerrain: terrainEnabled });
    isNewBestTime = false;
    earnedMedal = null;
    saveState(state);
    renderNow();
    return terrainEnabled;
  },
  onToggleIdle() {
    bgIdleEnabled = !bgIdleEnabled;
    try {
      globalThis.localStorage?.setItem(BG_IDLE_KEY, bgIdleEnabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    lastWallTime = Date.now();
    lastFrameTime = performance.now();
    return bgIdleEnabled;
  },
  onToggleMute() {
    return audio.toggleMute();
  },
  onSelectChange() {
    renderNow();
  },
});

ui.updateTerrainButton(terrainEnabled);
ui.updateIdleButton(bgIdleEnabled);
ui.updateMuteButton(audio.isMuted());

function applyBackgroundCatchup() {
  const nowWall = Date.now();
  const wallDt = (nowWall - lastWallTime) / 1000;
  lastWallTime = nowWall;
  lastFrameTime = performance.now();

  if (bgIdleEnabled && wallDt > MAX_DT_SEC) {
    tick(state, Math.min(wallDt, MAX_BG_CATCHUP_SEC));
    saveState(state);
    renderNow();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    applyBackgroundCatchup();
  } else {
    lastWallTime = Date.now();
    saveState(state);
  }
});

function loop(now) {
  const nowWall = Date.now();
  const wallDt = (nowWall - lastWallTime) / 1000;
  const rawDt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  lastWallTime = nowWall;

  const dt = bgIdleEnabled && wallDt > MAX_DT_SEC
    ? Math.min(wallDt, MAX_BG_CATCHUP_SEC)
    : Math.min(Math.max(rawDt, 0), MAX_DT_SEC);

  tick(state, dt);

  saveAccumulator += dt;
  if (saveAccumulator >= SAVE_INTERVAL_SEC) {
    saveAccumulator = 0;
    saveState(state);
  }

  renderNow();
  requestAnimationFrame(loop);
}

window.addEventListener('beforeunload', () => {
  saveState(state);
});

renderNow();
requestAnimationFrame(loop);
