// js/studio/studio-missions.js
// Wave 4 Gamified Landscape Architecture Studio Missions + Save / Flip Scenario Compare (Existing | Option A | Option B).
// Evaluates live student/stakeholder 3D designs against real NC A&T Inspiration Courtyard criteria:
//  1. Zero-Runoff Rain Gardens (3/3 Monroe Downspouts + native sedges)
//  2. Unlock Courtyard & ADA Flow (12+ seats + desire-line walk or ADA pinch cleared)
//  3. Cool Campus Oasis (15%+ tree canopy + 250+ ft² native pollinator/rain beds)
//  4. SITES v2 Gold/Platinum under $250K campus improvement budget!

const STORE_SCENARIOS = 'ava_studio_scenarios_v1';

export class StudioMissions {
  constructor(deps, showToast = () => {}) {
    // deps = { assets, grading, kit, pathsPlanting, drafting, inspector }
    this.deps = deps;
    this.showToast = showToast;
    this.activeScenario = 'live'; // 'baseline' | 'optionA' | 'optionB' | 'live'
    this.scenarios = this._loadScenarios();
    this.onChanged = null;
  }

  _loadScenarios() {
    try {
      const raw = localStorage.getItem(STORE_SCENARIOS);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { optionA: null, optionB: null };
  }

  _persistScenarios() {
    try {
      localStorage.setItem(STORE_SCENARIOS, JSON.stringify(this.scenarios));
    } catch (_) {}
  }

  evaluateMissions() {
    const { assets, grading, kit, pathsPlanting, inspector } = this.deps;
    const canopy = assets.getCanopyStats();
    const ew = grading?.getEarthworkSummary() || {};
    const ks = kit?.getKitSummary() || {};
    const pp = pathsPlanting?.getSummary() || {};
    const dash = inspector?.getLastMetrics?.() || { sitesEst: 71, addedImprovementsCost: 0 };

    const m1 = {
      id: 'zero_runoff',
      title: 'Zero-Runoff Rain Gardens',
      detail: `${ew.capturedDownspouts || 0}/3 Monroe DS captured · ${pp.rainGardenTufts || 0} sedges`,
      done: (ew.capturedDownspouts || 0) >= 3 && (pp.rainGardenTufts || 0) >= 10
    };

    const m2 = {
      id: 'ada_social',
      title: 'Unlock Seating & ADA Flow',
      detail: `+${ks.totalSeats || 0}/12 seats · ${pp.pathCount || 0} path · ${ks.pinchResolved ? 'Pinch Fixed' : 'Open'}`,
      done: (ks.totalSeats || 0) >= 12 && ((pp.pathCount || 0) >= 1 || !!ks.pinchResolved)
    };

    const m3 = {
      id: 'cool_oasis',
      title: 'Cool Native Campus Oasis',
      detail: `${canopy.canopyPct}%/15% canopy · ${pp.plantAreaFt2 || 0}/250 ft² native`,
      done: canopy.canopyPct >= 15.0 && (pp.plantAreaFt2 || 0) >= 250
    };

    const addedCost = dash.addedImprovementsCost || 0;
    const m4 = {
      id: 'sites_gold',
      title: 'SITES v2 Gold Under $250K',
      detail: `${dash.sitesEst}/100 SITES · $${Math.round(addedCost / 1000)}K/$250K`,
      done: dash.sitesEst >= 100 && addedCost <= 250000
    };

    const list = [m1, m2, m3, m4];
    const completedCount = list.filter((m) => m.done).length;
    return {
      list,
      completedCount,
      totalCount: list.length,
      rankLabel: completedCount === 4 ? 'Master Designer' : completedCount >= 2 ? 'Studio Rising' : 'Design Ready'
    };
  }

  _captureCurrentSnapshot(name) {
    const { assets, grading, kit, pathsPlanting, inspector } = this.deps;
    const canopy = assets.getCanopyStats();
    const ew = grading?.getEarthworkSummary() || {};
    const ks = kit?.getKitSummary() || {};
    const dash = inspector?.getLastMetrics?.() || { sitesEst: 71, addedImprovementsCost: 0 };

    return {
      name,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      summary: {
        sitesEst: dash.sitesEst,
        addedCost: dash.addedImprovementsCost || 0,
        canopyPct: canopy.canopyPct,
        runoffPct: ew.runoffCapturedPct || 0,
        seats: ks.totalSeats || 0
      },
      grading: grading?.exportState?.() || null,
      kit: kit?.exportState?.() || null,
      pathsPlanting: pathsPlanting?.exportState?.() || null,
      plantedTrees: (assets.plantedTrees || []).map((t) => ({
        speciesKey: t.speciesKey,
        x: Number(t.anchor.x.toFixed(3)),
        y: Number(t.anchor.y.toFixed(3)),
        z: Number(t.anchor.z.toFixed(3))
      }))
    };
  }

  saveScenario(slotKey) {
    if (!['optionA', 'optionB'].includes(slotKey)) return false;
    const label = slotKey === 'optionA' ? 'Option A' : 'Option B';
    this.scenarios[slotKey] = this._captureCurrentSnapshot(label);
    this.activeScenario = slotKey;
    this._persistScenarios();
    this.onChanged?.();
    this.showToast(`Saved current 3D design to ${label} (${this.scenarios[slotKey].summary.sitesEst} SITES)`);
    return true;
  }

  async loadScenario(slotKey) {
    const { assets, grading, kit, pathsPlanting, inspector } = this.deps;
    if (slotKey === 'baseline') {
      grading?.resetGrade?.();
      kit?.clearPlacedItems?.();
      kit?.restoreAllDemolished?.();
      pathsPlanting?.clearPaths?.();
      pathsPlanting?.clearPlantings?.();
      assets.clearPlantedTrees?.();
      this.activeScenario = 'baseline';
      inspector?.renderDashboardMetrics?.();
      this.onChanged?.();
      this.showToast('Loaded Existing Baseline Courtyard (v13)');
      return true;
    }

    const snap = this.scenarios[slotKey];
    if (!snap) {
      this.showToast(`No design saved in ${slotKey === 'optionA' ? 'Option A' : 'Option B'} yet — click Save first!`);
      return false;
    }

    if (snap.grading) grading?.importState?.(snap.grading);
    if (snap.kit) kit?.importState?.(snap.kit);
    if (snap.pathsPlanting) pathsPlanting?.importState?.(snap.pathsPlanting);
    assets.clearPlantedTrees?.();
    for (const pt of (snap.plantedTrees || [])) {
      await assets.plantTreeAt({ x: pt.x, y: pt.y + 0.1, z: pt.z }, pt.speciesKey);
    }

    this.activeScenario = slotKey;
    inspector?.renderDashboardMetrics?.();
    this.onChanged?.();
    this.showToast(`Switched to ${snap.name} (${snap.summary.sitesEst} SITES · +$${Math.round(snap.summary.addedCost / 1000)}K)`);
    return true;
  }

  // 1-Click Full SITES Platinum Master Showcase: runs all 4 waves harmoniously so William can experience
  // the full gamified design studio in ONE click and save it as Option A!
  async applyPlatinumStudioDemo() {
    const { assets, grading, kit, pathsPlanting } = this.deps;
    grading?.applyMonroeRainGardenPreset?.();
    kit?.applyOutdoorLivingLabPreset?.();
    pathsPlanting?.applyDemoDesireLinePath?.();
    pathsPlanting?.applyDemoNativePlantingGuilds?.();
    // Plant 3 native NC Piedmont shade/bloom trees positioned clear of all camera presets to hit >=15% canopy!
    await assets.plantTreeAt({ x: -13.5, y: 0.7, z: -15.2 }, 'eastern_redbud');
    await assets.plantTreeAt({ x: 8.8, y: 0.7, z: -16.2 }, 'river_birch');
    await assets.plantTreeAt({ x: -18.5, y: 0.7, z: -2.2 }, 'willow_oak');
    this.deps.inspector?.renderDashboardMetrics?.();
    this.saveScenario('optionA');
    this.showToast('Complete 4-Wave NC A&T Living Lab Design loaded & saved to Option A!');
  }
}
