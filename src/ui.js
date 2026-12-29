import { BUILDING_IMAGES, EMPTY_TILE_IMG, renderColossusArt } from './art.js';
import {
  AGE_LABELS,
  BUILDING_ORDER,
  BUILDINGS,
  INSPIRE_COOLDOWN_SEC,
  INSPIRE_EMPTY_TIMBER,
  RESOURCE_META,
  RESOURCES,
  TILE_COUNT,
  WONDER_STAGES,
} from './data.js';
import {
  calcGridRates,
  canAfford,
  getBuildCost,
  getDemolishRefund,
  getNextWonderStage,
  getSynergyHighlights,
  isVictory,
  previewBuildImpact,
} from './sim.js';

function formatTime(totalSec) {
  if (!Number.isFinite(totalSec)) return '--:--';
  const sec = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatNum(value, decimals = 1) {
  return Number(value || 0).toFixed(decimals);
}

function formatRateCompact(rate) {
  const parts = [];
  for (const res of RESOURCES) {
    if (rate[res] > 0.0001) {
      parts.push(`+${formatNum(rate[res], 1)} ${RESOURCE_META[res].short}/s`);
    }
  }
  return parts.join(' ');
}

function formatResourceDelta(delta) {
  const parts = [];
  for (const res of RESOURCES) {
    if (delta[res] > 0.0001) {
      const val = Number.isInteger(delta[res]) ? String(delta[res]) : formatNum(delta[res], 1);
      parts.push(`+${val} ${RESOURCE_META[res].short}`);
    }
  }
  return parts.join(' ');
}

function renderCostHtml(cost, resources) {
  const tags = [];
  for (const res of RESOURCES) {
    const amt = cost[res] || 0;
    if (amt <= 0) continue;
    const ok = (resources[res] || 0) >= amt;
    const val = Number.isInteger(amt) ? String(amt) : formatNum(amt, 1);
    tags.push(
      `<span class="cost-tag tabular ${ok ? 'ok' : 'short'}">${val} ${RESOURCE_META[res].short}</span>`
    );
  }
  return `<div class="cost-line">${tags.join('')}</div>`;
}

function formatPreviewSummary(impact) {
  if (!impact) return { text: '', neutral: true };
  const net = formatRateCompact(impact.totalDelta);
  if (!net) {
    return { text: 'Place next to buildings for output', neutral: true };
  }
  const extra = impact.boostedNeighbors > 0
    ? ` (boosts ${impact.boostedNeighbors} adj)`
    : impact.tileInfo.bonusPct > 0
      ? ` (+${impact.tileInfo.bonusPct}% syn)`
      : '';
  return { text: `Net ${net}${extra}`, neutral: false };
}

export function createUI(callbacks) {
  const dom = {
    ageBadge: document.getElementById('age-badge'),
    resTimber: document.getElementById('res-timber'),
    resMarble: document.getElementById('res-marble'),
    resFavor: document.getElementById('res-favor'),
    rateTimber: document.getElementById('rate-timber'),
    rateMarble: document.getElementById('rate-marble'),
    rateFavor: document.getElementById('rate-favor'),
    bestBadge: document.getElementById('best-badge'),
    elapsedTimer: document.getElementById('elapsed-timer'),
    btnIdle: document.getElementById('btn-idle'),
    btnMute: document.getElementById('btn-mute'),
    btnReset: document.getElementById('btn-reset'),
    cityGrid: document.getElementById('city-grid'),
    wonderStageLabel: document.getElementById('wonder-stage-label'),
    wonderArt: document.getElementById('wonder-art'),
    wonderPips: Array.from(document.querySelectorAll('.wonder-pip')),
    wonderBody: document.getElementById('wonder-body'),
    inspectorContent: document.getElementById('inspector-content'),
    victoryOverlay: document.getElementById('victory-overlay'),
    victoryRecordBanner: document.getElementById('victory-record-banner'),
    statTime: document.getElementById('stat-time'),
    statBest: document.getElementById('stat-best'),
    statBuilds: document.getElementById('stat-builds'),
    statDemolishes: document.getElementById('stat-demolishes'),
    btnPlayAgain: document.getElementById('btn-play-again'),
  };

  let selectedTile = 0;
  let hoveredTile = null;
  let hoveredBuildId = null;
  let lastInspectorKey = '';
  let lastWonderKey = '';
  const lastTileBuildingIds = Array(TILE_COUNT).fill(undefined);

  // Create persistent 3x3 tile buttons once
  const tileEls = [];
  for (let i = 0; i < TILE_COUNT; i += 1) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tile empty';
    btn.dataset.index = String(i);
    btn.setAttribute('role', 'gridcell');
    btn.innerHTML = `
      <img class="tile-bg-img" src="${EMPTY_TILE_IMG}" alt="" />
      <div class="tile-top">
        <span class="tile-idx tabular">${i + 1}</span>
        <span class="tile-bonus tabular hidden-vis"></span>
      </div>
      <div class="tile-plaque">
        <div class="tile-code">Open Plot</div>
        <div class="tile-rate tabular">Click to inspect</div>
      </div>
      <div class="tile-cd-bar"></div>
    `;

    btn.addEventListener('click', () => {
      if (selectedTile === i) {
        const res = callbacks.onInspire(i);
        if (res?.ok) spawnTilePop(i, formatResourceDelta(res.gained) || 'Inspired');
      } else {
        selectedTile = i;
        hoveredBuildId = null;
        lastInspectorKey = '';
        callbacks.onSelectChange?.();
      }
    });

    btn.addEventListener('mouseenter', () => {
      hoveredTile = i;
    });

    btn.addEventListener('mouseleave', () => {
      if (hoveredTile === i) hoveredTile = null;
    });

    dom.cityGrid.appendChild(btn);
    tileEls.push(btn);
  }

  dom.btnIdle.addEventListener('click', () => {
    const enabled = callbacks.onToggleIdle();
    updateIdleButton(enabled);
  });

  dom.btnMute.addEventListener('click', () => {
    const muted = callbacks.onToggleMute();
    updateMuteButton(muted);
  });

  dom.btnReset.addEventListener('click', () => {
    callbacks.onReset();
    lastInspectorKey = '';
    lastWonderKey = '';
  });

  dom.btnPlayAgain.addEventListener('click', () => {
    callbacks.onReset();
    lastInspectorKey = '';
    lastWonderKey = '';
  });

  // Keyboard shortcuts: 1-9 select tile, Space inspires selected tile
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;

    if (e.key >= '1' && e.key <= '9') {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < TILE_COUNT) {
        selectedTile = idx;
        hoveredBuildId = null;
        lastInspectorKey = '';
        callbacks.onSelectChange?.();
      }
    } else if (e.code === 'Space' && e.target === document.body) {
      e.preventDefault();
      const res = callbacks.onInspire(selectedTile);
      if (res?.ok) spawnTilePop(selectedTile, formatResourceDelta(res.gained) || 'Inspired');
    }
  });

  function updateIdleButton(enabled) {
    dom.btnIdle.textContent = enabled ? 'Idle: On' : 'Idle: Off';
  }

  function updateMuteButton(muted) {
    dom.btnMute.textContent = muted ? 'SFX: Off' : 'SFX: On';
  }

  function spawnTilePop(index, text) {
    const tile = tileEls[index];
    if (!tile || !text) return;
    const pop = document.createElement('span');
    pop.className = 'tile-pop tabular';
    pop.textContent = text;
    tile.appendChild(pop);
    setTimeout(() => pop.remove(), 740);
  }

  function pulseTileBuilt(index) {
    const tile = tileEls[index];
    if (!tile) return;
    tile.classList.remove('just-built');
    void tile.offsetWidth;
    tile.classList.add('just-built');
  }

  function renderWonderStructure(state) {
    const key = `${state.wonderStage}`;
    if (key === lastWonderKey) return;
    lastWonderKey = key;

    dom.wonderStageLabel.textContent = `Stage ${state.wonderStage} / ${WONDER_STAGES.length}`;
    dom.wonderArt.innerHTML = renderColossusArt(state.wonderStage);

    for (const pip of dom.wonderPips) {
      const stageNum = Number(pip.dataset.stage);
      pip.classList.toggle('done', state.wonderStage >= stageNum);
      pip.classList.toggle('current', state.wonderStage + 1 === stageNum);
    }

    const next = getNextWonderStage(state);
    if (!next) {
      dom.wonderBody.innerHTML = `<p class="wonder-reward">The Colossus of Rhodes stands complete!</p>`;
      return;
    }

    dom.wonderBody.innerHTML = `
      <div><strong>Next: ${next.name}</strong></div>
      <div id="wonder-cost"></div>
      <div class="wonder-reward">${next.rewardText}</div>
      <button id="btn-wonder-build" class="btn btn-primary" type="button">
        Construct ${next.name}
      </button>
    `;

    const buildBtn = document.getElementById('btn-wonder-build');
    buildBtn.addEventListener('click', () => {
      callbacks.onBuildWonder();
      lastInspectorKey = '';
      lastWonderKey = '';
    });
  }

  function renderWonderDynamic(state) {
    const next = getNextWonderStage(state);
    if (!next) return;
    const costEl = document.getElementById('wonder-cost');
    const buildBtn = document.getElementById('btn-wonder-build');
    if (costEl) costEl.innerHTML = renderCostHtml(next.cost, state.resources);
    if (buildBtn) buildBtn.disabled = !canAfford(state.resources, next.cost);
  }

  function renderInspectorStructure(state, rates) {
    const buildingId = state.grid[selectedTile];
    const key = `${selectedTile}|${buildingId}|${state.age}|${state.wonderStage}|${state.grid.join(',')}`;
    if (key === lastInspectorKey) return;
    lastInspectorKey = key;

    if (!buildingId) {
      const buildButtonsHtml = BUILDING_ORDER.map((id) => {
        const def = BUILDINGS[id];
        const locked = def.age > state.age;
        const impact = locked ? null : previewBuildImpact(state, selectedTile, id);
        const preview = formatPreviewSummary(impact);
        return `
          <button
            type="button"
            class="build-item"
            data-build-id="${id}"
            ${locked ? 'disabled' : ''}
          >
            <div class="build-item-top">
              <span class="build-item-name">
                <img class="mini-thumb" src="${BUILDING_IMAGES[id]}" alt="" />
                <span>${def.name}</span>
              </span>
              <span class="badge">${locked ? `Age ${def.age} Locked` : `Age ${def.age}`}</span>
            </div>
            <div class="build-item-rule">${def.ruleText}</div>
            <div class="build-item-footer">
              <div class="build-item-cost" data-cost-for="${id}"></div>
              ${locked ? '' : `<span class="build-preview tabular ${preview.neutral ? 'neutral' : ''}">${preview.text}</span>`}
            </div>
          </button>
        `;
      }).join('');

      dom.inspectorContent.innerHTML = `
        <div class="inspector-title-row">
          <div class="inspector-title">Plot #${selectedTile + 1} — Open Land</div>
          <span class="badge">Build or Inspire</span>
        </div>
        <div class="action-row">
          <button id="btn-inspire" class="btn btn-primary flex-1" type="button">
            Inspire (+${INSPIRE_EMPTY_TIMBER} T)
          </button>
        </div>
        <div class="build-list">${buildButtonsHtml}</div>
      `;

      const inspireBtn = document.getElementById('btn-inspire');
      inspireBtn.addEventListener('click', () => {
        const res = callbacks.onInspire(selectedTile);
        if (res?.ok) spawnTilePop(selectedTile, formatResourceDelta(res.gained));
      });

      const items = dom.inspectorContent.querySelectorAll('.build-item');
      items.forEach((btn) => {
        const id = btn.dataset.buildId;
        btn.addEventListener('click', () => {
          const res = callbacks.onBuild(selectedTile, id);
          if (res?.ok) {
            hoveredBuildId = null;
            lastInspectorKey = '';
            pulseTileBuilt(selectedTile);
          }
        });
        btn.addEventListener('mouseenter', () => {
          hoveredBuildId = id;
        });
        btn.addEventListener('mouseleave', () => {
          if (hoveredBuildId === id) hoveredBuildId = null;
        });
      });
    } else {
      const def = BUILDINGS[buildingId];
      const tileInfo = rates.tiles[selectedTile];
      const refund = getDemolishRefund(buildingId);
      const refundText = formatResourceDelta(refund);

      const bonusItemsHtml = tileInfo.bonuses.length > 0
        ? `<ul class="breakdown-list">${tileInfo.bonuses
            .map(
              (b) =>
                `<li>+${b.pct}% from ${b.label} (Plot #${b.sourceIndex + 1})</li>`
            )
            .join('')}</ul>`
        : `<div class="rule-note">No active adjacency bonuses yet.</div>`;

      dom.inspectorContent.innerHTML = `
        <div class="inspector-title-row">
          <div class="inspector-title">
            <img class="mini-thumb" src="${BUILDING_IMAGES[buildingId]}" alt="" />
            <span>Plot #${selectedTile + 1} — ${def.name}</span>
          </div>
          <span class="badge">Age ${def.age}</span>
        </div>
        <p class="rule-note">${def.ruleText}</p>
        <div class="breakdown-box">
          <div class="breakdown-row">
            <span>Base Output</span>
            <strong class="tabular">${formatRateCompact(tileInfo.baseRate) || 'None'}</strong>
          </div>
          <div class="breakdown-row">
            <span>Additive Bonus</span>
            <strong class="tabular">+${tileInfo.bonusPct}% (×${tileInfo.multiplier.toFixed(2)})</strong>
          </div>
          ${bonusItemsHtml}
          <div class="breakdown-row">
            <span>Boosted Output</span>
            <strong class="tabular">${formatRateCompact(tileInfo.rate) || 'Aura Only'}</strong>
          </div>
        </div>
        <div class="action-row">
          <button id="btn-inspire" class="btn btn-primary flex-1" type="button">Inspire (+2s)</button>
          <button id="btn-demolish" class="btn btn-danger" type="button" title="Refunds 50% of base cost">
            Demolish (${refundText})
          </button>
        </div>
      `;

      const inspireBtn = document.getElementById('btn-inspire');
      inspireBtn.addEventListener('click', () => {
        const res = callbacks.onInspire(selectedTile);
        if (res?.ok) spawnTilePop(selectedTile, formatResourceDelta(res.gained) || 'Inspired');
      });

      const demolishBtn = document.getElementById('btn-demolish');
      demolishBtn.addEventListener('click', () => {
        const res = callbacks.onDemolish(selectedTile);
        if (res?.ok) {
          spawnTilePop(selectedTile, formatResourceDelta(res.refund));
          lastInspectorKey = '';
        }
      });
    }
  }

  function renderInspectorDynamic(state, rates) {
    const cd = state.tileCooldowns[selectedTile] || 0;
    const inspireBtn = document.getElementById('btn-inspire');
    const buildingId = state.grid[selectedTile];

    if (inspireBtn) {
      if (isVictory(state)) {
        inspireBtn.disabled = true;
      } else if (cd > 0) {
        inspireBtn.disabled = true;
        inspireBtn.textContent = `Inspire (${cd.toFixed(1)}s)`;
      } else if (!buildingId) {
        inspireBtn.disabled = false;
        inspireBtn.textContent = `Inspire (+${INSPIRE_EMPTY_TIMBER} T)`;
      } else {
        const tileInfo = rates.tiles[selectedTile];
        const preview = {
          timber: tileInfo.rate.timber * 2,
          marble: tileInfo.rate.marble * 2,
          favor: tileInfo.rate.favor * 2,
        };
        const deltaText = formatResourceDelta(preview);
        inspireBtn.disabled = !deltaText;
        inspireBtn.textContent = deltaText ? `Inspire (${deltaText})` : 'Inspire (No Output)';
      }
    }

    if (!buildingId) {
      for (const id of BUILDING_ORDER) {
        const def = BUILDINGS[id];
        const btn = dom.inspectorContent.querySelector(`.build-item[data-build-id="${id}"]`);
        const costContainer = dom.inspectorContent.querySelector(`[data-cost-for="${id}"]`);
        const cost = getBuildCost(state, id);
        if (costContainer && cost) {
          costContainer.innerHTML = renderCostHtml(cost, state.resources);
        }
        if (btn) {
          const locked = def.age > state.age;
          btn.disabled = locked || isVictory(state) || !canAfford(state.resources, cost);
        }
      }
    }
  }

  function render(state, meta = {}) {
    const rates = calcGridRates(state);
    const records = meta.records || null;

    // Top HUD
    dom.ageBadge.textContent = AGE_LABELS[state.age] || `Age ${state.age}`;
    dom.resTimber.textContent = formatNum(state.resources.timber, 1);
    dom.resMarble.textContent = formatNum(state.resources.marble, 1);
    dom.resFavor.textContent = formatNum(state.resources.favor, 1);
    dom.rateTimber.textContent = `+${formatNum(rates.total.timber, 1)}/s`;
    dom.rateMarble.textContent = `+${formatNum(rates.total.marble, 1)}/s`;
    dom.rateFavor.textContent = `+${formatNum(rates.total.favor, 1)}/s`;
    dom.elapsedTimer.textContent = formatTime(state.elapsedSec);

    if (records && records.bestTimeSec !== null) {
      dom.bestBadge.textContent = `Best ${formatTime(records.bestTimeSec)}`;
      dom.bestBadge.classList.remove('hidden');
    } else {
      dom.bestBadge.classList.add('hidden');
    }

    // Compute hover synergy highlights
    let highlights = { receivesFrom: [], boosts: [] };
    if (hoveredBuildId && state.grid[selectedTile] === null) {
      highlights = getSynergyHighlights(state, selectedTile, hoveredBuildId);
    } else if (hoveredTile !== null && state.grid[hoveredTile] !== null) {
      highlights = getSynergyHighlights(state, hoveredTile);
    }
    const receivesSet = new Set(highlights.receivesFrom);
    const boostsSet = new Set(highlights.boosts);

    // Update 3x3 Grid tiles in place
    for (let i = 0; i < TILE_COUNT; i += 1) {
      const el = tileEls[i];
      const tileInfo = rates.tiles[i];
      const buildingId = tileInfo.buildingId;
      const isSelected = i === selectedTile;
      const isReceives = receivesSet.has(i);
      const isBoosts = boostsSet.has(i);

      el.classList.toggle('empty', !buildingId);
      el.classList.toggle('selected', isSelected);
      el.classList.toggle('synergy-both', isReceives && isBoosts);
      el.classList.toggle('synergy-receives', isReceives && !isBoosts);
      el.classList.toggle('synergy-boosts', isBoosts && !isReceives);

      const imgEl = el.querySelector('.tile-bg-img');
      const codeEl = el.querySelector('.tile-code');
      const bonusEl = el.querySelector('.tile-bonus');
      const rateEl = el.querySelector('.tile-rate');
      const cdBar = el.querySelector('.tile-cd-bar');

      if (lastTileBuildingIds[i] !== buildingId) {
        lastTileBuildingIds[i] = buildingId;
        if (buildingId) {
          const def = BUILDINGS[buildingId];
          imgEl.src = BUILDING_IMAGES[buildingId];
          codeEl.textContent = def.name;
        } else {
          imgEl.src = EMPTY_TILE_IMG;
          codeEl.textContent = 'Open Plot';
        }
      }

      if (buildingId) {
        if (tileInfo.bonusPct > 0) {
          bonusEl.textContent = `+${tileInfo.bonusPct}%`;
          bonusEl.classList.remove('hidden-vis');
        } else {
          bonusEl.textContent = '';
          bonusEl.classList.add('hidden-vis');
        }
        const compact = formatRateCompact(tileInfo.rate);
        rateEl.textContent = compact || (buildingId === 'aqueduct' ? 'Aura +50%' : '+0.0/s');
      } else {
        bonusEl.textContent = '';
        bonusEl.classList.add('hidden-vis');
        rateEl.textContent = isSelected ? 'Click again: +1 T' : 'Empty';
      }

      const cd = state.tileCooldowns[i] || 0;
      cdBar.style.width = cd > 0 ? `${Math.min(100, (cd / INSPIRE_COOLDOWN_SEC) * 100)}%` : '0%';
    }

    // Wonder & Inspector
    renderWonderStructure(state);
    renderWonderDynamic(state);
    renderInspectorStructure(state, rates);
    renderInspectorDynamic(state, rates);

    // Victory Modal
    const won = isVictory(state);
    dom.victoryOverlay.classList.toggle('hidden', !won);
    if (won) {
      dom.statTime.textContent = formatTime(state.elapsedSec);
      dom.statBest.textContent = formatTime(records?.bestTimeSec ?? state.elapsedSec);
      dom.statBuilds.textContent = String(state.stats.builds);
      dom.statDemolishes.textContent = String(state.stats.demolishes);
      dom.victoryRecordBanner.classList.toggle('hidden', !meta.isNewBestTime);
    }
  }

  return { render, updateMuteButton, updateIdleButton };
}
