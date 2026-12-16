// js/studio/studio-main.js
// Entry orchestrator for AVA Standalone Three.js Architectural 3D & DD/CD Studio (Phase A + Phase B).

import { StudioScene } from './studio-scene.js?v=36';
import { StudioAssets, TREE_SPECIES_META } from './studio-assets.js?v=36';
import { dayOfYearToDateParts } from './studio-phenology.js?v=14';
import { StudioInspector } from './studio-inspector.js?v=30';
import { StudioAvaBridge } from './studio-ava-bridge.js?v=22';
import { StudioLiving } from './studio-living.js?v=36';
import { StudioCinema } from './studio-cinema.js?v=36';
import { StudioGrass } from './studio-grass.js?v=22';
import { StudioCampusTiles } from './studio-campus-tiles.js?v=24';
import { StudioXR } from './studio-xr.js?v=14';
import { StudioDrafting, ZONE_TYPES } from './studio-drafting.js?v=24';
import { StudioGrading } from './studio-grading.js?v=26';
import { StudioKit, KIT_CATALOG } from './studio-kit.js?v=26';
import { StudioPathsPlanting, PATH_MATERIALS, PLANT_GUILDS } from './studio-paths-planting.js?v=27';
import { StudioMissions } from './studio-missions.js?v=27';
import { StudioInteriors, BUILDING_SPECS, SPACE_TYPES, ASSET_CATEGORIES } from './studio-interiors.js?v=31';
import { downloadCourtyardDXF } from './studio-dxf.js?v=14';
import { StudioSheets } from './studio-sheets.js?v=14';
import { StudioSplat } from './studio-splat.js?v=14';
import { StudioSpectralLab } from './studio-spectral-lab.js?v=35';
import { StudioFieldScans } from './studio-field-scans.js?v=35';

function $(id) {
  return document.getElementById(id);
}

function formatSolarTime(hourFloat) {
  const h24 = Math.floor(hourFloat);
  const mins = Math.round((hourFloat - h24) * 60);
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = ((h24 + 11) % 12) + 1;
  return `${h12}:${String(mins).padStart(2, '0')} ${ampm}`;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('studioToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

async function initStudio() {
  const canvas = $('studioCanvas');
  const stage = $('studioCanvasWrap');
  if (!canvas || !stage) return;

  const studioScene = new StudioScene(canvas, stage);
  const studioAssets = new StudioAssets(studioScene);

  const uiRefs = {
    tooltip: $('partTooltip'),
    tooltipCat: $('tooltipCat'),
    tooltipName: $('tooltipName'),
    tooltipMeta: $('tooltipMeta'),
    selectedPartCard: $('selectedPartCard'),
    hudTotalSF: $('hudTotalSF'),
    hudCanopyPct: $('hudCanopyPct'),
    hudSitesEst: $('hudSitesEst'),
    kpiPervious: $('kpiPervious'),
    kpiTotalCost: $('kpiTotalCost'),
    catList: $('categoryBreakdownList'),
    btnRunAvaRender: $('btnRunAvaRender'),
    renderStatusBox: $('renderStatusBox'),
    renderStatusText: $('renderStatusText'),
    recentRenderCard: $('recentRenderCard'),
    recentRenderThumb: $('recentRenderThumb'),
    btnOpenCompare: $('btnOpenCompare'),
    btnDownloadRender: $('btnDownloadRender'),
    compareModal: $('compareModal'),
    compareBeforeImg: $('compareBeforeImg'),
    compareAfterImg: $('compareAfterImg'),
    compareBeforeClip: $('compareBeforeClip'),
    compareDivider: $('compareDivider'),
    compareSlider: $('compareSlider'),
    btnCloseCompare: $('btnCloseCompare'),
    btnModalDownload: $('btnModalDownload')
  };

  let activeWalkMaterialLabel = 'Broom Concrete';
  const inspector = new StudioInspector(studioScene, studioAssets, uiRefs);
  const living = new StudioLiving(studioScene, studioAssets);
  const cinema = new StudioCinema(studioScene, studioAssets);
  const grass = new StudioGrass(studioScene, studioAssets);
  const campusTiles = new StudioCampusTiles(studioScene, studioAssets, ({ mode, label }) => {
    const badge = $('campusTilesBadge');
    if (badge) {
      badge.textContent = label || 'Campus 3D';
      badge.classList.toggle('green', mode === 'photoreal');
    }
    document.querySelectorAll('[data-campus-tiles]').forEach((b) => {
      b.classList.toggle('active', b.dataset.campusTiles === mode);
    });
  });
  const xr = new StudioXR(studioScene, studioAssets, showToast);
  const drafting = new StudioDrafting(studioScene, studioAssets, showToast);
  const grading = new StudioGrading(studioScene, studioAssets, drafting, living, showToast);
  const kit = new StudioKit(studioScene, studioAssets, grading, showToast);
  const pathsPlanting = new StudioPathsPlanting(studioScene, studioAssets, grading, showToast);
  const missions = new StudioMissions({ assets: studioAssets, grading, kit, pathsPlanting, drafting, inspector }, showToast);
  const interiors = new StudioInteriors(studioScene, studioAssets, showToast);
  const sheets = new StudioSheets(studioAssets, drafting, TREE_SPECIES_META, showToast);
  const splat = new StudioSplat(studioScene, studioAssets, showToast);
  const spectralLab = new StudioSpectralLab({ assets: studioAssets, grading, pathsPlanting, inspector }, showToast);
  const fieldScans = new StudioFieldScans(studioScene, studioAssets, showToast);
  const avaBridge = new StudioAvaBridge(studioScene, inspector, uiRefs, showToast, {
    getSceneSummary: () => {
      const dp = dayOfYearToDateParts(studioAssets.dayOfYear);
      const tStr = formatSolarTime(studioScene.solarHour);
      const stats = studioAssets.getCanopyStats();
      const ew = grading.getEarthworkSummary();
      const ks = kit.getKitSummary();
      const pp = pathsPlanting.getSummary();
      const gradeNote = (ew.cutCY > 0.5 || ew.fillCY > 0.5)
        ? `, sculpted earthwork (${ew.cutCY} CY cut rain-garden basins, ${ew.fillCY} CY fill berms)`
        : '';
      const kitNote = ks.placedCount > 0
        ? `, ${ks.placedCount} modeled 3D site furnishings/structures (render every modeled pergola, cedar seat-wall bench topper, study table, timber bench, LED bollard, bike rack & interpretive totem faithfully in place!)`
        : '';
      const ppNote = (pp.pathCount > 0 || pp.plantCount > 0)
        ? `, ${pp.pathCount} proposed 3D walkways and ${pp.plantAreaFt2} ft² native Piedmont rain-garden/pollinator planting beds faithfully preserved`
        : '';
      const bedsText = (studioAssets.bedsGroup.visible || pp.plantCount > 0) ? 'native Piedmont rain-garden & pollinator planting beds visible' : 'clean mowed fescue lawn (no added flower beds)';
      const intNote = interiors.isActive()
        ? `, architectural interior ${interiors.isWalkingInside ? 'walkthrough' : 'cutaway'} of ${BUILDING_SPECS[interiors.activeBuilding]?.name} Floor ${interiors.activeFloor} (preserve all modeled interior walls, studios, labs, furnishings & courtyard window views faithfully!)`
        : '';
      const weatherDesc = living.weatherMode === 'snow'
        ? `active winter snowfall with ${living.snowDepthIn.toFixed(1)} inches of fresh powdery snow across lawns, seat-wall tops, roofs, and bare winter branches (sheltered paving under blue awnings stays dry)`
        : living.weatherMode;
      return `${tStr}, ${dp.label}, sky=${studioScene.skyPreset}, weather=${weatherDesc}, walkways=${activeWalkMaterialLabel}, ground=${bedsText}${gradeNote}${kitNote}${ppNote}${intNote}, ${stats.treeCount} mature trees, ${living.peopleDensity} campus people (${living.peopleStyle}).`;
    },
    hideAnalyticalOverlays: () => {
      const prev = {
        contours: drafting.contoursGroup.visible,
        water: living.waterFlowGroup.visible,
        circ: living.circulationGroup.visible,
        gradingOverlay: grading.overlayGroup.visible,
        kitHelper: kit.helperGroup.visible,
        ppHelper: pathsPlanting.helperGroup.visible,
        intLabels: interiors.labelsGroup.visible,
        intPins: interiors.assetsPinGroup.visible,
        intHi: interiors.highlightGroup.visible,
        intDoorBadges: interiors.portalBadgesGroup.visible,
        emlidPins: fieldScans.emlidGroup.visible
      };
      drafting.contoursGroup.visible = false;
      living.waterFlowGroup.visible = false;
      living.circulationGroup.visible = false;
      grading.overlayGroup.visible = false;
      kit.helperGroup.visible = false;
      pathsPlanting.helperGroup.visible = false;
      interiors.labelsGroup.visible = false;
      interiors.assetsPinGroup.visible = false;
      interiors.highlightGroup.visible = false;
      interiors.portalBadgesGroup.visible = false;
      fieldScans.emlidGroup.visible = false;
      return prev;
    },
    restoreAnalyticalOverlays: (prev) => {
      if (!prev) return;
      drafting.contoursGroup.visible = prev.contours;
      living.waterFlowGroup.visible = prev.water;
      living.circulationGroup.visible = prev.circ;
      if (typeof prev.emlidPins === 'boolean') fieldScans.emlidGroup.visible = prev.emlidPins;
      grading.overlayGroup.visible = prev.gradingOverlay;
      kit.helperGroup.visible = prev.kitHelper;
      pathsPlanting.helperGroup.visible = prev.ppHelper;
      interiors.labelsGroup.visible = prev.intLabels;
      interiors.assetsPinGroup.visible = prev.intPins;
      interiors.highlightGroup.visible = prev.intHi;
      interiors.portalBadgesGroup.visible = prev.intDoorBadges;
    }
  });

  inspector.drafting = drafting;
  inspector.grading = grading;
  inspector.kit = kit;
  inspector.pathsPlanting = pathsPlanting;
  inspector.interiors = interiors;
  inspector.isInteractionBlocked = () => drafting.isActive() || grading.isActive() || kit.isActive() || pathsPlanting.isActive() || interiors.isActive();
  kit.isExternalToolActive = () => drafting.isActive() || grading.isActive() || pathsPlanting.isActive() || inspector.plantMode || interiors.isActive();
  interiors.isExternalToolActive = () => drafting.isActive() || grading.isActive() || kit.isActive() || pathsPlanting.isActive() || inspector.plantMode;

  window.AVA_THREE_STUDIO = { scene: studioScene, assets: studioAssets, inspector, avaBridge, living, cinema, grass, campusTiles, xr, drafting, grading, kit, pathsPlanting, missions, interiors, sheets, splat };
  studioScene.start();

  const setProgress = (pct, msg) => {
    const bar = $('loadingBar');
    const lbl = $('loadingPct');
    const sub = $('loadingSub');
    if (bar) bar.style.width = `${pct}%`;
    if (lbl) lbl.textContent = `${pct}%`;
    if (sub && msg) sub.textContent = msg;
  };

  try {
    await studioAssets.loadAll(setProgress);
    await drafting.loadCadVectors();
    grass.init();
    studioAssets.onTurfPhenologyChange = (turfCol) => grass.setSeasonTint(turfCol);
    studioAssets.setDayOfYear(studioAssets.dayOfYear);
    living.init();
    cinema.init();
    grading.init();
    kit.init();
    pathsPlanting.init();
    interiors.init();
    campusTiles.init().catch((err) => console.warn('[StudioCampusTiles] init warning:', err.message));
    xr.init($('btnEnterVR'), $('btnExportUSDZ')).catch(() => {});
    inspector.renderDashboardMetrics();

    const overlay = $('loadingOverlay');
    if (overlay) {
      overlay.classList.add('fade-out');
      setTimeout(() => overlay.classList.add('hidden'), 380);
    }
  } catch (err) {
    console.error('[AVA Three Studio] Asset load failure:', err);
    if ($('loadingTitle')) $('loadingTitle').textContent = 'Asset Loading Error';
    if ($('loadingSub')) $('loadingSub').textContent = err.message || 'Check network console for missing assets.';
    return;
  }

  // ── UI State Sync Helpers ──
  const syncModeUI = () => {
    const isOrtho = studioScene.mode === 'ortho';
    $('btnMode3D')?.classList.toggle('active', !isOrtho && !studioScene.walkMode);
    $('btnMode3D')?.setAttribute('aria-pressed', String(!isOrtho && !studioScene.walkMode));
    $('btnModeOrtho')?.classList.toggle('active', isOrtho);
    $('btnModeOrtho')?.setAttribute('aria-pressed', String(isOrtho));
    $('btnWalkMode')?.classList.toggle('active', studioScene.walkMode);
    $('btnWalkMode')?.setAttribute('aria-pressed', String(studioScene.walkMode));
    $('orthoScaleBar')?.classList.toggle('hidden', !isOrtho);
    if ($('hudProjectionTag')) {
      $('hudProjectionTag').textContent = isOrtho ? '2D True Ortho Plan' : (studioScene.walkMode ? 'First-Person Walk' : '3D Perspective');
    }
  };

  const setActivePresetPill = (key) => {
    document.querySelectorAll('.cam-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === key);
    });
  };

  const switchTab = (tabName) => {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const on = b.dataset.tab === tabName;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    document.querySelectorAll('.tab-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
  };

  inspector.onPartSelected = () => {
    const drawer = $('studioDrawer');
    if (drawer && !drawer.classList.contains('collapsed')) switchTab('takeoff');
  };

  inspector.onOpenInterior = (bldgId) => {
    switchTab('interiors');
    interiors.enterBuilding(bldgId, 1, { mode: 'cutaway', walk: false });
  };

  inspector.onWalkThroughDoor = (bldgId) => {
    switchTab('interiors');
    interiors.walkThroughExteriorDoor(bldgId);
  };

  // ── Navigable Building Interiors & Space Allocation UI Sync ──
  const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const renderInteriorUI = () => {
    const sum = interiors.getSummary();
    const activeBldg = sum.activeBuilding;
    const isOn = Boolean(activeBldg);

    document.querySelectorAll('[data-interior-bldg]').forEach((b) => {
      const target = b.dataset.interiorBldg;
      b.classList.toggle('active', (!isOn && target === 'off') || (isOn && target === activeBldg));
    });
    $('interiorControlsWrap')?.classList.toggle('hidden', !isOn);
    $('interiorDirectoryPanel')?.classList.toggle('hidden', !isOn);
    $('interiorAssetsPanel')?.classList.toggle('hidden', !isOn);
    $('interiorModeBanner')?.classList.toggle('hidden', !isOn);

    if (!isOn) {
      $('interiorSelectedCard')?.classList.add('hidden');
      syncModeUI();
      return;
    }

    const spec = BUILDING_SPECS[activeBldg];
    const floorSpec = spec.floors.find((f) => f.level === sum.activeFloor) || spec.floors[0];
    const bStats = sum.buildings[activeBldg];

    document.querySelectorAll('[data-interior-floor]').forEach((b) => {
      const lvl = Number(b.dataset.interiorFloor);
      const fl = spec.floors.find((f) => f.level === lvl);
      b.classList.toggle('active', lvl === sum.activeFloor);
      if (fl) b.textContent = fl.shortLabel;
    });
    document.querySelectorAll('[data-shell-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.shellMode === sum.shellMode);
    });
    if ($('chkSpaceColors')) $('chkSpaceColors').checked = sum.spaceColorMode;
    if ($('chkInteriorLabels')) $('chkInteriorLabels').checked = sum.showLabels;
    if ($('chkInteriorAssets')) $('chkInteriorAssets').checked = sum.showAssets;

    if ($('interiorBannerText')) {
      $('interiorBannerText').textContent = `CONCEPT INTERIOR MOCKUP · ${spec.name} (${floorSpec.shortLabel}) · Ready for LiDAR / BIM Swap`;
    }
    if ($('interiorDirTitle')) {
      $('interiorDirTitle').textContent = `${spec.name} · ${floorSpec.shortLabel} Rooms`;
    }
    if ($('kpiBldgFt2')) $('kpiBldgFt2').textContent = `${bStats.totalFt2.toLocaleString()} ft²`;
    if ($('kpiBldgSeats')) $('kpiBldgSeats').textContent = `${bStats.totalSeats} Seats`;

    // Room Directory List
    const roomsList = $('interiorRoomsList');
    if (roomsList) {
      roomsList.innerHTML = floorSpec.rooms.map((r) => {
        const st = SPACE_TYPES[r.type] || SPACE_TYPES.commons;
        const activeCls = r.id === interiors.selectedRoomId ? ' active' : '';
        return `
          <button type="button" class="room-row${activeCls}" data-select-room="${escHtml(r.id)}">
            <div class="room-row-main">
              <strong><span class="room-dot" style="background:${st.color}"></span>${escHtml(r.id)} · ${escHtml(r.name)}</strong>
              <small>${escHtml(st.label)} · ${escHtml(r.dept)}</small>
            </div>
            <div class="room-row-right">
              <span>${r.areaFt2.toLocaleString()} ft²</span>
              <small>${r.seats > 0 ? `${r.seats} seats` : 'Support'}</small>
            </div>
          </button>
        `;
      }).join('');
      roomsList.querySelectorAll('[data-select-room]').forEach((btn) => {
        btn.addEventListener('click', () => interiors.selectRoom(btn.dataset.selectRoom, { flyTo: true }));
      });
    }

    // Facilities & IoT Assets List
    const assetsList = $('interiorAssetsList');
    if (assetsList) {
      assetsList.innerHTML = floorSpec.assets.map((a) => {
        const cat = ASSET_CATEGORIES[a.cat] || ASSET_CATEGORIES.iot;
        const activeCls = a.id === interiors.selectedAssetId ? ' active' : '';
        return `
          <button type="button" class="room-row${activeCls}" data-select-asset="${escHtml(a.id)}">
            <div class="room-row-main">
              <strong><span class="room-dot" style="background:${cat.color}"></span>${escHtml(a.id)} · ${escHtml(a.label)}</strong>
              <small>${escHtml(a.status)}</small>
            </div>
            <div class="room-row-right">
              <span>${escHtml(a.roomId)}</span>
              <small>${escHtml(cat.label)}</small>
            </div>
          </button>
        `;
      }).join('');
      assetsList.querySelectorAll('[data-select-asset]').forEach((btn) => {
        btn.addEventListener('click', () => interiors.selectAsset(btn.dataset.selectAsset));
      });
    }

    // Selected Room / Asset Inspector Card
    const card = $('interiorSelectedCard');
    if (card) {
      const selAsset = interiors.getSelectedAsset();
      const selRoom = interiors.getSelectedRoom();
      if (selAsset) {
        const cat = ASSET_CATEGORIES[selAsset.cat] || ASSET_CATEGORIES.iot;
        card.classList.remove('hidden');
        card.innerHTML = `
          <span class="mini-badge gold">${escHtml(cat.label)} · ${escHtml(selAsset.id)}</span>
          <div class="inspect-title">${escHtml(selAsset.label)}</div>
          <div class="inspect-grid">
            <div class="inspect-stat"><span>Location</span><strong>${escHtml(selAsset.roomId)}</strong></div>
            <div class="inspect-stat"><span>Live Status</span><strong>${escHtml(selAsset.status)}</strong></div>
          </div>
          <div class="inspect-sites">${escHtml(selAsset.notes)}</div>
          <div class="interior-card-actions">
            <button type="button" id="btnCardWalkAssetRoom" class="ava-cta-btn">Walk to ${escHtml(selAsset.roomId)}</button>
            <button type="button" id="btnCardAssetDollhouse" class="secondary-btn">Dollhouse</button>
          </div>
        `;
        card.querySelector('#btnCardWalkAssetRoom')?.addEventListener('click', () => interiors.walkInsideRoom(selAsset.roomId));
        card.querySelector('#btnCardAssetDollhouse')?.addEventListener('click', () => interiors.zoomDollhouse());
      } else if (selRoom) {
        const st = SPACE_TYPES[selRoom.type] || SPACE_TYPES.commons;
        card.classList.remove('hidden');
        card.innerHTML = `
          <span class="mini-badge gold">${escHtml(selRoom.id)} · ${escHtml(st.label)}</span>
          <div class="inspect-title">${escHtml(selRoom.name)}</div>
          <div class="inspect-grid">
            <div class="inspect-stat"><span>Measured Area</span><strong>${selRoom.areaFt2.toLocaleString()} ft² (${selRoom.areaM2.toFixed(0)} m²)</strong></div>
            <div class="inspect-stat"><span>Capacity / Occ</span><strong>${selRoom.seats > 0 ? `${selRoom.seats} seats · ${escHtml(selRoom.telemetry.occ)}` : escHtml(selRoom.telemetry.occ)}</strong></div>
            <div class="inspect-stat"><span>Temp / CO₂</span><strong>${selRoom.telemetry.tempF}°F · ${selRoom.telemetry.co2} ppm</strong></div>
            <div class="inspect-stat"><span>Mockup EUI</span><strong>${selRoom.telemetry.eui} kBtu/ft²</strong></div>
          </div>
          <div class="inspect-sites">${escHtml(selRoom.dept)} · ${escHtml(selRoom.telemetry.hvac)} · Concept Mockup</div>
          <div class="interior-card-actions">
            <button type="button" id="btnCardWalkRoom" class="ava-cta-btn">Walk Inside ${escHtml(selRoom.id)}</button>
            <button type="button" id="btnCardRoomDollhouse" class="secondary-btn">Dollhouse</button>
          </div>
        `;
        card.querySelector('#btnCardWalkRoom')?.addEventListener('click', () => interiors.walkInsideRoom(selRoom.id));
        card.querySelector('#btnCardRoomDollhouse')?.addEventListener('click', () => interiors.zoomDollhouse());
      } else {
        card.classList.add('hidden');
      }
    }

    syncModeUI();
  };

  interiors.onChange = renderInteriorUI;
  interiors.onSelect = () => {
    const drawer = $('studioDrawer');
    if (drawer && !drawer.classList.contains('collapsed')) switchTab('interiors');
  };

  const launchWalkThroughDoor = (bldgId) => {
    if (drafting.isActive()) drafting.cancelDraft();
    if (grading.isActive()) grading.setTool(null);
    if (kit.isActive()) kit.cancelModes();
    if (pathsPlanting.isActive()) pathsPlanting.cancelMode();
    switchTab('interiors');
    interiors.walkThroughExteriorDoor(bldgId);
  };

  $('btnWalkInMonroeDoor')?.addEventListener('click', () => launchWalkThroughDoor('monroe'));
  $('btnWalkInMcNairDoor')?.addEventListener('click', () => launchWalkThroughDoor('mcnair'));

  document.querySelectorAll('[data-interior-bldg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.interiorBldg;
      if (target === 'off') {
        interiors.exitInterior({ flyHero: true });
      } else {
        // Cancel conflicting outdoor design tools cleanly
        if (drafting.isActive()) drafting.cancelDraft();
        if (grading.isActive()) grading.setTool(null);
        if (kit.isActive()) kit.cancelModes();
        if (pathsPlanting.isActive()) pathsPlanting.cancelMode();
        interiors.enterBuilding(target, 1, { mode: interiors.shellMode, walk: false });
      }
    });
  });

  document.querySelectorAll('[data-interior-floor]').forEach((btn) => {
    btn.addEventListener('click', () => interiors.setFloor(Number(btn.dataset.interiorFloor)));
  });

  document.querySelectorAll('[data-shell-mode]').forEach((btn) => {
    btn.addEventListener('click', () => interiors.setShellMode(btn.dataset.shellMode));
  });

  $('btnInteriorWalk')?.addEventListener('click', () => {
    const targetRoom = interiors.selectedRoomId || BUILDING_SPECS[interiors.activeBuilding]?.floors.find((f) => f.level === interiors.activeFloor)?.rooms[0]?.id;
    if (targetRoom) interiors.walkInsideRoom(targetRoom);
  });
  $('btnBannerInteriorWalk')?.addEventListener('click', () => {
    const targetRoom = interiors.selectedRoomId || BUILDING_SPECS[interiors.activeBuilding]?.floors.find((f) => f.level === interiors.activeFloor)?.rooms[0]?.id;
    if (targetRoom) interiors.walkInsideRoom(targetRoom);
  });
  $('btnInteriorDollhouse')?.addEventListener('click', () => interiors.zoomDollhouse());
  $('btnBannerInteriorDollhouse')?.addEventListener('click', () => interiors.zoomDollhouse());
  $('btnBannerExitInterior')?.addEventListener('click', () => interiors.exitInterior({ flyHero: true }));

  $('chkSpaceColors')?.addEventListener('change', (e) => interiors.setSpaceColorMode(e.target.checked));
  $('chkInteriorLabels')?.addEventListener('change', (e) => interiors.setLabelsVisible(e.target.checked));
  $('chkInteriorAssets')?.addEventListener('change', (e) => interiors.setAssetsVisible(e.target.checked));
  $('btnExportSpaceCsv')?.addEventListener('click', () => interiors.exportSpaceAllocationCSV());

  // ── Phase C: 3DGS Photorealistic Reality Mode Controls ──
  const syncSplatUI = (st = {}) => {
    const mode = st.mode || splat.mode;
    const isReality = mode !== 'cad';
    $('btnRealityMode')?.classList.toggle('active', isReality);
    $('btnRealityMode')?.setAttribute('aria-pressed', String(isReality));
    document.querySelectorAll('[data-splat-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.splatMode === mode);
    });
    const badge = $('splatStatusBadge');
    const info = splat.getInfo();
    if (badge) {
      if (st.status === 'loading') badge.textContent = 'Streaming...';
      else if (st.status === 'error') badge.textContent = 'Error';
      else if (info) badge.textContent = `${Math.round((info.splatCount || 0) / 1000)}K · ${info.sizeMB} MB`;
    }
    if ($('splatInfoNote') && info) {
      $('splatInfoNote').textContent = `Trained on RTX 3090 from ${info.sourcePhotos} overcast May 1 captures · ${info.alignmentMedianErrM}m ICP lock to v13 CAD.`;
    }
    syncModeUI();
  };
  splat.onStateChange = syncSplatUI;
  syncSplatUI({ mode: 'cad' });

  $('btnRealityMode')?.addEventListener('click', () => {
    const next = splat.mode === 'cad' ? 'reality' : 'cad';
    splat.setMode(next);
  });

  document.querySelectorAll('[data-splat-mode]').forEach((btn) => {
    btn.addEventListener('click', () => splat.setMode(btn.dataset.splatMode));
  });

  $('splatOpacitySlider')?.addEventListener('input', (e) => {
    const pct = parseInt(e.target.value, 10);
    if ($('splatOpacityOut')) $('splatOpacityOut').textContent = `${pct}%`;
    splat.setOpacity(pct / 100);
  });

  // On Netlify draft branch previews (--see-platform.netlify.app), Google Maps & Google 3D Tiles API keys
  // are referrer-restricted to thinkava.app — route the "Geoscope" back button cleanly to https://thinkava.app/
  // so Maps Plan View and Cesium 3D Photorealistic Tiles load with full authorization!
  const backBtn = $('btnBackGeoscope');
  if (backBtn && window.location.hostname.includes('--see-platform.netlify.app')) {
    backBtn.href = 'https://thinkava.app/';
    backBtn.title = 'Return to Authorized Production AVA Geoscope (thinkava.app)';
  }

  // ── Header Controls ──
  $('btnMode3D')?.addEventListener('click', () => {
    studioScene.setWalkMode(false);
    studioScene.setProjectionMode('perspective');
    cinema.syncEnvironment();
    syncModeUI();
  });

  $('btnModeOrtho')?.addEventListener('click', () => {
    studioScene.setProjectionMode('ortho');
    cinema.syncEnvironment();
    setActivePresetPill('ortho');
    syncModeUI();
    showToast('2D True-Scale Orthographic Plan (North-Up)');
  });

  $('btnWalkMode')?.addEventListener('click', () => {
    const next = !studioScene.walkMode;
    studioScene.setWalkMode(next);
    syncModeUI();
    showToast(next ? 'Walk Mode ON — Use W A S D keys + mouse drag' : 'Orbit Mode restored');
  });

  $('btnSnapshot')?.addEventListener('click', () => avaBridge.downloadViewportSnapshot());

  $('btnRenderAVA')?.addEventListener('click', () => {
    $('studioDrawer')?.classList.remove('collapsed');
    $('btnToggleDrawer')?.setAttribute('aria-expanded', 'true');
    switchTab('render');
    $('avaRenderPrompt')?.focus();
  });

  $('btnToggleDrawer')?.addEventListener('click', () => {
    const drawer = $('studioDrawer');
    if (!drawer) return;
    const collapsed = drawer.classList.toggle('collapsed');
    $('btnToggleDrawer')?.setAttribute('aria-expanded', String(!collapsed));
  });

  $('btnAlignNorth')?.addEventListener('click', () => {
    studioScene.alignNorth();
    showToast('Aligned True North');
  });

  document.querySelectorAll('.cam-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      studioScene.setWalkMode(false);
      studioScene.flyToPreset(key);
      cinema.syncEnvironment();
      setActivePresetPill(key);
      syncModeUI();
    });
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // ── Tab 1: Greensboro Sun, Continuous 365-Day Seasonality & Architectural Layers ──
  let playingYear = false;
  let dayFloat = studioScene.dayOfYear;

  const applyCalendarDay = (dayNum, syncButtons = true) => {
    const d = ((Math.round(dayNum) - 1 + 365) % 365) + 1;
    const dp = dayOfYearToDateParts(d);
    const solarRes = studioScene.setSkyAndSun(studioScene.solarHour, d, studioScene.skyPreset);
    studioAssets.setDayOfYear(d);
    cinema.syncEnvironment();

    const tStr = formatSolarTime(studioScene.solarHour);
    if ($('sunTimeOut')) $('sunTimeOut').textContent = tStr;
    if ($('dayOfYearOut')) $('dayOfYearOut').textContent = dp.label;
    if ($('dayOfYearSlider')) $('dayOfYearSlider').value = String(d);
    if ($('hudSunTime')) $('hudSunTime').textContent = `${tStr} · ${dp.monthName} ${dp.day}`;
    if ($('sunAltitudeBadge') && solarRes) $('sunAltitudeBadge').textContent = `${solarRes.altitudeDeg}° Alt`;

    if (syncButtons) {
      document.querySelectorAll('[data-day]').forEach((b) => {
        b.classList.toggle('active', Math.abs(parseInt(b.dataset.day, 10) - d) < 16);
      });
    }
  };

  $('sunTimeSlider')?.addEventListener('input', (e) => {
    studioScene.solarHour = parseFloat(e.target.value);
    applyCalendarDay(studioScene.dayOfYear, false);
  });

  $('dayOfYearSlider')?.addEventListener('input', (e) => {
    playingYear = false;
    if ($('btnPlayYear')) $('btnPlayYear').textContent = 'Play Year Cycle';
    dayFloat = parseInt(e.target.value, 10);
    applyCalendarDay(dayFloat, true);
  });

  document.querySelectorAll('[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playingYear = false;
      if ($('btnPlayYear')) $('btnPlayYear').textContent = 'Play Year Cycle';
      dayFloat = parseInt(btn.dataset.day, 10);
      applyCalendarDay(dayFloat, true);
    });
  });

  $('btnPlayYear')?.addEventListener('click', () => {
    playingYear = !playingYear;
    if ($('btnPlayYear')) $('btnPlayYear').textContent = playingYear ? 'Pause Year' : 'Play Year Cycle';
    if (playingYear) showToast('Playing 365-day Piedmont seasonal cycle...');
  });

  document.querySelectorAll('[data-sky]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-sky]').forEach((b) => b.classList.toggle('active', b === btn));
      studioScene.skyPreset = btn.dataset.sky;
      if (studioScene.skyPreset === 'golden') {
        studioScene.solarHour = 17.5;
        if ($('sunTimeSlider')) $('sunTimeSlider').value = '17.5';
      } else if (studioScene.skyPreset === 'clear' && studioScene.solarHour > 16.5) {
        studioScene.solarHour = 11.5;
        if ($('sunTimeSlider')) $('sunTimeSlider').value = '11.5';
      }
      applyCalendarDay(studioScene.dayOfYear, false);
    });
  });

  document.querySelectorAll('[data-campus-tiles]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.campusTiles;
      campusTiles.setMode(mode);
      const msgs = {
        photoreal: 'Streaming Google Photorealistic 3D NC A&T Campus surround',
        osm: 'Streaming Cesium OSM 3D Campus architectural massing',
        off: 'Surrounding campus 3D tiles hidden'
      };
      showToast(msgs[mode] || mode);
    });
  });

  $('chkArchPbr')?.addEventListener('change', (e) => {
    studioAssets.setArchitecturalPbrFinish(e.target.checked);
    showToast(e.target.checked ? 'Architectural PBR Mowed Turf & Concrete ON' : 'Raw Pix4D Photo Baking restored');
  });
  $('chkNativePlanting')?.addEventListener('change', (e) => {
    studioAssets.setBedsVisible(e.target.checked);
    inspector.renderDashboardMetrics();
    spectralLab.nativeSwap75 = e.target.checked;
    if ($('chkNativeSwap75')) $('chkNativeSwap75').checked = e.target.checked;
    spectralLab.refresh();
  });
  $('chkContextBuildings')?.addEventListener('change', (e) => studioAssets.setContextVisible(e.target.checked));
  $('chkOrthoApron')?.addEventListener('change', (e) => studioAssets.setOrthoApronVisible(e.target.checked));
  $('chkPlanOverlay')?.addEventListener('change', (e) => {
    studioAssets.setPlanLandcoverOverlay(e.target.checked);
    grass.group.visible = !e.target.checked && grass.enabled;
    showToast(e.target.checked ? 'CAD Landcover Color Overlay ON' : 'Architectural Materials restored');
  });
  $('chkCinemaCamera')?.addEventListener('change', (e) => {
    cinema.setEnabled(e.target.checked);
    showToast(e.target.checked ? 'Cinema Camera ON · HDR bloom, brick bounce, sun shafts & rain puddles' : 'Cinema Camera OFF · Neutral CAD render');
  });
  $('chkAO')?.addEventListener('change', (e) => studioScene.setAmbientOcclusionEnabled(e.target.checked));
  $('chkShadows')?.addEventListener('change', (e) => studioScene.setShadowsEnabled(e.target.checked));

  // ── Living Campus: Weather, Topographic Stormwater Flow & Architectural People ──
  living.onSnowDepthChanged = (depthIn) => {
    const val = Number(depthIn || 0).toFixed(1);
    if ($('snowDepthOut')) $('snowDepthOut').textContent = `${val} in`;
    if ($('snowDepthSlider')) $('snowDepthSlider').value = val;
  };

  $('snowDepthSlider')?.addEventListener('input', (e) => {
    const d = parseFloat(e.target.value) || 0;
    living.setSnowDepth(d, { userManual: true });
  });

  document.querySelectorAll('[data-weather]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-weather]').forEach((b) => b.classList.toggle('active', b === btn));
      const mode = btn.dataset.weather;
      if (mode === 'snow' && studioAssets.dayOfYear > 65 && studioAssets.dayOfYear < 320) {
        // Automatically shift deciduous trees to authentic Greensboro winter (Jan 18) when Snow starts!
        playingYear = false;
        if ($('btnPlayYear')) $('btnPlayYear').textContent = 'Play Year Cycle';
        dayFloat = 18;
        applyCalendarDay(18, true);
      }
      living.setWeather(mode);
      cinema.setWeather(mode);
      grass.setWeatherWind(mode);
      $('snowDepthWrap')?.classList.toggle('hidden', mode !== 'snow');
      const labels = {
        clear: 'Clear Carolina sky & dry paving',
        mist: 'Overcast Piedmont mist',
        rain: 'Light rain · glistening wet paving reflections',
        storm: 'Piedmont 10-Yr Storm · heavy rain & wet reflective paving',
        snow: 'Winter snowfall · powdery snow accumulation (dry sheltered awnings)'
      };
      showToast(labels[mode] || mode);
    });
  });

  $('chkWaterFlow')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    living.setWaterFlowVisible(on);
    $('hydroLegend')?.classList.toggle('hidden', !on);
    showToast(on ? 'Full-Site 32-Path Stormwater Flow: Monroe downspouts (DS2–DS4) to drains (D1–D7)' : 'Stormwater flow overlay hidden');
  });

  const syncContoursToggle = (on) => {
    drafting.setContoursVisible(on);
    if ($('chkContours')) $('chkContours').checked = on;
    if ($('chkContoursScene')) $('chkContoursScene').checked = on;
    showToast(on ? "1-ft Topographic Contours (674'–678' NAVD88) ON in 3D" : '1-ft Contours hidden');
  };
  $('chkContoursScene')?.addEventListener('change', (e) => syncContoursToggle(e.target.checked));

  $('chkCirculation')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    living.setCirculationVisible(on);
    $('circLegend')?.classList.toggle('hidden', !on);
    showToast(on ? 'S23 Student Circulation Tally (10/7/2/1), DL1–DL4 Desire Lines & ADA Pinches ON' : 'Circulation overlay hidden');
  });

  // ── Lawn Finish & 2K Anti-Tiling Material Studio ──
  document.querySelectorAll('[data-lawn-finish]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-lawn-finish]').forEach((b) => b.classList.toggle('active', b === btn));
      const mode = btn.dataset.lawnFinish;
      studioAssets.setLawnFinish(mode);
      const labels = {
        matte: 'Smooth Matte Architectural Lawn active',
        pbr2k: '2K Textured Mowed Fescue Turf active',
        raw: 'Raw Pix4D Ortho Lawn restored'
      };
      showToast(labels[mode] || mode);
    });
  });

  $('chkGrass3D')?.addEventListener('change', (e) => {
    grass.setEnabled(e.target.checked);
    studioAssets.setGrass3dActive(e.target.checked);
    showToast(e.target.checked ? 'Optional 3D Meadow Grass Blades ON' : 'Clean architectural lawn active');
  });

  // ── Wave 1 Design Tab: Live 3D Terrain Sculpting, Grading, Earthwork & ADA Slope Heatmap ──
  const syncGradingUI = (m = grading.getEarthworkSummary()) => {
    const tool = grading.activeTool;
    const active = tool !== null;
    stage.classList.toggle('planting-cursor', active || drafting.isActive() || inspector.plantMode);
    $('sculptModeBanner')?.classList.toggle('hidden', !active);
    if ($('sculptBannerText') && active) {
      const names = { raise: 'Raise Berm (+)', dig: 'Dig Rain Garden (-)', level: 'Level Pad (=)', smooth: 'Smooth Grade (~)' };
      $('sculptBannerText').textContent = `${names[tool] || tool} · Left-drag on lawn to sculpt · Right-drag to orbit`;
    }
    document.querySelectorAll('[data-sculpt-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.sculptTool === tool);
    });
    if ($('btnUndoSculpt')) $('btnUndoSculpt').disabled = !grading.canUndo();
    if ($('kpiCutCY')) $('kpiCutCY').textContent = `${m.cutCY.toFixed(1)} CY`;
    if ($('kpiFillCY')) $('kpiFillCY').textContent = `${m.fillCY.toFixed(1)} CY`;
    if ($('kpiRunoffCap')) $('kpiRunoffCap').textContent = `${m.runoffCapturedPct}% (${m.capturedDownspouts}/${m.totalDownspouts} DS)`;
    if ($('kpiMaxSlope')) $('kpiMaxSlope').textContent = `${m.maxSlopePct.toFixed(1)}%`;
    if ($('earthworkCostBadge')) $('earthworkCostBadge').textContent = `$${(m.earthworkCost || 0).toLocaleString()} Earthwork`;
  };

  grading.onToolChanged = () => {
    if (grading.isActive()) {
      if (inspector.plantMode) { inspector.plantMode = false; syncPlantModeUI(); }
      if (drafting.isActive()) drafting.cancelDraft();
      if (kit.isActive()) kit.cancelModes();
    }
    syncGradingUI();
  };
  grading.onChanged = (m) => {
    syncGradingUI(m);
    inspector.renderDashboardMetrics();
    spectralLab.refresh();
  };
  grading.onAutoEnableContours = () => {
    drafting.setContoursVisible(true);
    if ($('chkContours')) $('chkContours').checked = true;
    if ($('chkContoursScene')) $('chkContoursScene').checked = true;
    if ($('chkDesignHydroSync')) $('chkDesignHydroSync').checked = living.waterFlowVisible && drafting.contoursVisible;
  };

  document.querySelectorAll('[data-sculpt-tool]').forEach((btn) => {
    btn.addEventListener('click', () => grading.setTool(btn.dataset.sculptTool));
  });
  $('btnCancelSculpt')?.addEventListener('click', () => grading.setTool(null));

  $('sculptRadiusSlider')?.addEventListener('input', (e) => {
    const rM = parseFloat(e.target.value);
    grading.setBrushRadius(rM);
    if ($('sculptRadiusOut')) $('sculptRadiusOut').textContent = `${(rM * 3.28084).toFixed(1)} ft (${rM.toFixed(1)} m)`;
  });
  $('sculptStrengthSlider')?.addEventListener('input', (e) => {
    const pct = parseInt(e.target.value, 10);
    grading.setBrushStrength(pct / 100);
    if ($('sculptStrengthOut')) $('sculptStrengthOut').textContent = `${pct}%`;
  });
  $('btnUndoSculpt')?.addEventListener('click', () => grading.undo());
  $('btnResetGrade')?.addEventListener('click', () => grading.resetGrade());

  $('btnDemoSculptBasins')?.addEventListener('click', () => {
    grading.applyMonroeRainGardenPreset();
    // Turn ON both 1-ft Contours & 32-Path Stormwater Flow so the live grading/runoff reaction is unmistakable!
    drafting.setContoursVisible(true);
    living.setWaterFlowVisible(true);
    if ($('chkContours')) $('chkContours').checked = true;
    if ($('chkContoursScene')) $('chkContoursScene').checked = true;
    if ($('chkWaterFlow')) $('chkWaterFlow').checked = true;
    if ($('chkDesignHydroSync')) $('chkDesignHydroSync').checked = true;
    $('hydroLegend')?.classList.remove('hidden');
  });

  $('chkSlopeHeatmap')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    grading.setSlopeHeatmapVisible(on);
    $('slopeLegend')?.classList.toggle('hidden', !on);
    showToast(on ? 'Slope / ADA Engineering Heatmap ON (Green <=5% ADA, Red >15%)' : 'Slope heatmap hidden');
  });

  $('chkDesignHydroSync')?.addEventListener('change', (e) => {
    const on = e.target.checked;
    drafting.setContoursVisible(on);
    living.setWaterFlowVisible(on);
    if ($('chkContours')) $('chkContours').checked = on;
    if ($('chkContoursScene')) $('chkContoursScene').checked = on;
    if ($('chkWaterFlow')) $('chkWaterFlow').checked = on;
    $('hydroLegend')?.classList.toggle('hidden', !on);
    showToast(on ? 'Live 1-ft Contours + Stormwater Flow ON for grading feedback' : 'Contours & Stormwater hidden');
  });
  syncGradingUI();

  // ── Wave 2 Design Tab: Interactive 3D Site Kit-of-Parts, TransformControls & Selective Demo ──
  const syncKitUI = () => {
    const ks = kit.getKitSummary();
    const placing = kit.activePlaceKind;
    const demoing = kit.demolishMode;
    const sel = kit.selectedItem;
    stage.classList.toggle('planting-cursor', Boolean(placing || demoing) || grading.isActive() || drafting.isActive() || inspector.plantMode);

    document.querySelectorAll('[data-kit-kind]').forEach((b) => {
      b.classList.toggle('active', b.dataset.kitKind === placing);
    });
    $('btnToggleDemolish')?.classList.toggle('demo-active', demoing);
    if ($('btnToggleDemolish')) $('btnToggleDemolish').textContent = demoing ? 'Demo Mode ON' : 'Demolish Existing';
    if ($('btnRestoreDemo')) $('btnRestoreDemo').disabled = ks.demoCount === 0;
    if ($('btnClearKit')) $('btnClearKit').disabled = ks.placedCount === 0;

    if ($('kitSummaryBadge')) {
      const seatTxt = ks.totalSeats > 0 ? ` · +${ks.totalSeats} Seats` : '';
      const demoTxt = ks.demoCount > 0 ? ` · ${ks.demoCount} Demo` : '';
      $('kitSummaryBadge').textContent = `${ks.placedCount} Items${seatTxt}${demoTxt}`;
    }

    const banner = $('kitModeBanner');
    if (banner) {
      banner.classList.toggle('hidden', !(placing || demoing));
      if ($('kitBannerText')) {
        if (placing) $('kitBannerText').textContent = `Place ${KIT_CATALOG[placing]?.label} · Click surface to drop · Press R to rotate 15°`;
        else if (demoing) $('kitBannerText').textContent = 'Selective Demolition ON · Click any existing seat wall, walk, light or awning to remove';
      }
    }

    const selBar = $('kitSelectedBar');
    if (selBar) {
      selBar.classList.toggle('hidden', !sel);
      if (sel && $('kitSelectedTitle')) {
        $('kitSelectedTitle').textContent = `${sel.label} ($${sel.unitCost.toLocaleString()})`;
      }
    }
    $('btnKitMove')?.classList.toggle('active', kit.transformMode === 'translate');
    $('btnKitRotate')?.classList.toggle('active', kit.transformMode === 'rotate');
  };

  kit.onModeChanged = () => {
    if (kit.activePlaceKind || kit.demolishMode) {
      if (grading.isActive()) grading.setTool(null);
      if (drafting.isActive()) drafting.cancelDraft();
      if (inspector.plantMode) { inspector.plantMode = false; syncPlantModeUI(); }
    }
    syncKitUI();
  };
  kit.onChanged = () => {
    syncKitUI();
    inspector.renderDashboardMetrics();
  };

  document.querySelectorAll('[data-kit-kind]').forEach((btn) => {
    btn.addEventListener('click', () => kit.setPlaceKind(btn.dataset.kitKind));
  });
  $('btnCancelKitMode')?.addEventListener('click', () => kit.cancelModes());
  $('btnToggleDemolish')?.addEventListener('click', () => kit.setDemolishMode(!kit.demolishMode));
  $('btnRestoreDemo')?.addEventListener('click', () => kit.restoreAllDemolished());
  $('btnClearKit')?.addEventListener('click', () => kit.clearPlacedItems());
  $('btnDemoFurnishKit')?.addEventListener('click', () => kit.applyOutdoorLivingLabPreset());
  $('btnKitMove')?.addEventListener('click', () => kit.setTransformMode('translate'));
  $('btnKitRotate')?.addEventListener('click', () => kit.setTransformMode('rotate'));
  $('btnKitDup')?.addEventListener('click', () => kit.duplicateSelected());
  $('btnKitDelete')?.addEventListener('click', () => kit.deleteSelected());
  syncKitUI();

  // ── Wave 3 Design Tab: 3D Spline Walkways & Zone 7b Native Botanical Paintbrush ──
  const syncPathsPlantUI = () => {
    const pp = pathsPlanting.getSummary();
    const mode = pathsPlanting.activeMode;
    stage.classList.toggle('planting-cursor', Boolean(mode) || kit.isActive() || grading.isActive() || drafting.isActive() || inspector.plantMode);

    if ($('pathsPlantBadge')) {
      const bfTxt = pp.pollinatorCount > 0 ? ` · ${pp.pollinatorCount} Pollinators` : '';
      $('pathsPlantBadge').textContent = `${pp.pathCount} Walk${pp.pathCount === 1 ? '' : 's'} · ${pp.plantCount} Plants${bfTxt}`;
    }
    $('btnDrawSplinePath')?.classList.toggle('active', mode === 'path');
    if ($('btnDrawSplinePath')) $('btnDrawSplinePath').textContent = mode === 'path' ? 'Drawing Path...' : 'Draw 3D Path';
    $('btnPaintGuild')?.classList.toggle('active', mode === 'plant_brush');
    if ($('btnPaintGuild')) $('btnPaintGuild').textContent = mode === 'plant_brush' ? 'Painting Bed...' : 'Paint Native Bed';
    if ($('btnUndoPath')) $('btnUndoPath').disabled = pp.pathCount === 0;
    if ($('btnClearGuilds')) $('btnClearGuilds').disabled = pp.plantCount === 0;

    const banner = $('pathPlantBanner');
    if (banner) {
      banner.classList.toggle('hidden', !mode);
      $('btnBannerFinishPath')?.classList.toggle('hidden', !(mode === 'path' && pathsPlanting._draftPathPts.length >= 2));
      if ($('pathPlantBannerText')) {
        if (mode === 'path') {
          $('pathPlantBannerText').textContent = `Draw ${PATH_MATERIALS[pathsPlanting.pathMaterialKey]?.label} (${pathsPlanting._draftPathPts.length} pts) · Double-click or Finish`;
        } else if (mode === 'plant_brush') {
          $('pathPlantBannerText').textContent = `Paint ${PLANT_GUILDS[pathsPlanting.activeGuildKey]?.label} · Left-drag on any lawn`;
        }
      }
    }
  };

  pathsPlanting.onModeChanged = () => {
    if (pathsPlanting.isActive()) {
      if (grading.isActive()) grading.setTool(null);
      if (kit.isActive()) kit.cancelModes();
      if (drafting.isActive()) drafting.cancelDraft();
      if (inspector.plantMode) { inspector.plantMode = false; syncPlantModeUI(); }
    }
    syncPathsPlantUI();
  };
  pathsPlanting.onChanged = () => {
    syncPathsPlantUI();
    inspector.renderDashboardMetrics();
    spectralLab.refresh();
  };

  document.querySelectorAll('[data-path-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-path-mat]').forEach((b) => b.classList.toggle('active', b === btn));
      pathsPlanting.setPathMaterial(btn.dataset.pathMat);
    });
  });
  document.querySelectorAll('[data-guild-key]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-guild-key]').forEach((b) => b.classList.toggle('active', b === btn));
      pathsPlanting.setGuild(btn.dataset.guildKey);
    });
  });
  $('btnDrawSplinePath')?.addEventListener('click', () => pathsPlanting.setMode('path'));
  $('btnBannerFinishPath')?.addEventListener('click', () => pathsPlanting.finishCurrentPath());
  $('btnCancelPathPlant')?.addEventListener('click', () => pathsPlanting.cancelMode());
  $('btnUndoPath')?.addEventListener('click', () => pathsPlanting.undoLastPath());
  $('btnDemoDL2Path')?.addEventListener('click', () => pathsPlanting.applyDemoDesireLinePath());
  $('btnPaintGuild')?.addEventListener('click', () => pathsPlanting.setMode('plant_brush'));
  $('btnDemoGuilds')?.addEventListener('click', () => pathsPlanting.applyDemoNativePlantingGuilds());
  $('btnClearGuilds')?.addEventListener('click', () => {
    pathsPlanting.clearPlantings();
    showToast('Cleared painted native beds');
  });
  syncPathsPlantUI();

  // ── Wave 4 Design Tab: Gamified Studio Missions & Option A/B Scenario Compare ──
  const syncMissionsUI = () => {
    const res = missions.evaluateMissions();
    if ($('missionScoreBadge')) {
      $('missionScoreBadge').textContent = `${res.completedCount} / ${res.totalCount} · ${res.rankLabel}`;
      $('missionScoreBadge').classList.toggle('green', res.completedCount === res.totalCount);
    }
    const listEl = $('missionsList');
    if (listEl) {
      listEl.innerHTML = res.list.map((m) => `
        <div class="mission-row ${m.done ? 'done' : ''}">
          <div>
            <strong>${m.title}</strong>
            <small>${m.detail}</small>
          </div>
          <span class="mission-check" aria-label="${m.done ? 'Complete' : 'Pending'}">${m.done ? '✓' : '·'}</span>
        </div>
      `).join('');
    }
    document.querySelectorAll('[data-scenario-load]').forEach((b) => {
      b.classList.toggle('active', b.dataset.scenarioLoad === missions.activeScenario);
    });
    const strip = $('scenarioCompareStrip');
    if (strip) {
      const a = missions.scenarios.optionA?.summary;
      const b = missions.scenarios.optionB?.summary;
      if (!a && !b) {
        strip.textContent = 'Save Option A & B to compare SITES score, canopy & budget side-by-side.';
      } else {
        const fmt = (lbl, s) => s ? `<strong>${lbl}:</strong> ${s.sitesEst} SITES · ${s.canopyPct}% canopy · ${s.runoffPct}% runoff · +$${Math.round(s.addedCost / 1000)}K` : `<strong>${lbl}:</strong> <em>empty</em>`;
        strip.innerHTML = `${fmt('Option A', a)}<br/>${fmt('Option B', b)}`;
      }
    }
  };
  missions.onChanged = syncMissionsUI;
  inspector.onMetricsUpdated = syncMissionsUI;

  document.querySelectorAll('[data-scenario-load]').forEach((btn) => {
    btn.addEventListener('click', () => missions.loadScenario(btn.dataset.scenarioLoad));
  });
  $('btnSaveOptA')?.addEventListener('click', () => missions.saveScenario('optionA'));
  $('btnSaveOptB')?.addEventListener('click', () => missions.saveScenario('optionB'));
  $('btnPlatinumDemo')?.addEventListener('click', async () => {
    await missions.applyPlatinumStudioDemo();
    syncPlantModeUI();
  });
  syncMissionsUI();

  $('grassHeightSlider')?.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    grass.setBladeHeightInches(val);
    if ($('grassHeightOut')) $('grassHeightOut').textContent = `${val.toFixed(1)} in`;
  });

  $('grassWildSlider')?.addEventListener('input', (e) => {
    const pct = parseInt(e.target.value, 10);
    grass.setWildness(pct / 100);
    if ($('grassWildOut')) $('grassWildOut').textContent = `${pct}%`;
  });

  document.querySelectorAll('[data-walk-mat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-walk-mat]').forEach((b) => b.classList.toggle('active', b === btn));
      const label = studioAssets.setWalkwayMaterial(btn.dataset.walkMat);
      spectralLab.setWalkMaterial(btn.dataset.walkMat);
      if (label) {
        activeWalkMaterialLabel = label;
        showToast(`Walkway PBR Material: ${label}`);
      }
    });
  });

  $('customTexInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const target = $('customTexTarget')?.value || 'walks';
    const objUrl = URL.createObjectURL(file);
    if (studioAssets.applyCustomTexture(target, objUrl)) {
      const names = { walks: 'Walkways', walls: 'Seat Walls', lawn: 'Lawn Base' };
      showToast(`Applied custom texture "${file.name}" to ${names[target] || target}`);
    }
    e.target.value = '';
  });

  $('peopleSlider')?.addEventListener('input', (e) => {
    const count = parseInt(e.target.value, 10);
    living.setPeopleDensity(count);
    if ($('peopleOut')) $('peopleOut').textContent = count === 0 ? 'Empty' : `${count} Unique`;
  });

  document.querySelectorAll('[data-pstyle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-pstyle]').forEach((b) => b.classList.toggle('active', b === btn));
      living.setPeopleStyle(btn.dataset.pstyle);
    });
  });

  // ── Tab 2: 8 NC Piedmont Tree Species, 4D Growth & Click-to-Plant ──
  $('growthSlider')?.addEventListener('input', (e) => {
    const yr = parseInt(e.target.value, 10);
    studioAssets.setGrowthYear(yr);
    const pct = Math.round(studioAssets._growthMultiplier(yr, false) * 100);
    if ($('growthOut')) $('growthOut').textContent = `${pct}% Scale`;
    if ($('growthYearBadge')) {
      const stage = yr <= 3 ? 'Install' : yr <= 12 ? 'Existing' : 'Mature Shade';
      $('growthYearBadge').textContent = `Yr ${yr} · ${stage}`;
    }
    inspector.renderDashboardMetrics();
  });

  $('selT1')?.addEventListener('change', async (e) => {
    const key = e.target.value;
    await studioAssets.swapExistingTree('T1', key);
    inspector.renderDashboardMetrics();
    showToast(`Swapped T1 to ${TREE_SPECIES_META[key]?.commonName}`);
  });

  $('selT2')?.addEventListener('change', async (e) => {
    const key = e.target.value;
    await studioAssets.swapExistingTree('T2', key);
    inspector.renderDashboardMetrics();
    showToast(`Swapped T2 to ${TREE_SPECIES_META[key]?.commonName}`);
  });

  const syncPlantModeUI = () => {
    const on = inspector.plantMode;
    stage.classList.toggle('planting-cursor', on);
    $('plantModeBanner')?.classList.toggle('hidden', !on);
    $('btnStartPlant')?.classList.toggle('active', on);
    if ($('btnStartPlant')) $('btnStartPlant').textContent = on ? 'Planting Active (Click Bed)' : 'Click-to-Plant Mode';
    const spKey = $('selPlantSpecies')?.value || 'eastern_redbud';
    if ($('plantSpeciesLabel')) $('plantSpeciesLabel').textContent = TREE_SPECIES_META[spKey]?.commonName || spKey;
    const count = studioAssets.plantedTrees.length;
    if ($('plantedCountBadge')) $('plantedCountBadge').textContent = `${count} Added`;
    if ($('btnUndoTree')) $('btnUndoTree').disabled = count === 0;
    if ($('btnClearTrees')) $('btnClearTrees').disabled = count === 0;
  };

  $('selPlantSpecies')?.addEventListener('change', () => syncPlantModeUI());
  $('btnStartPlant')?.addEventListener('click', () => {
    inspector.plantMode = !inspector.plantMode;
    syncPlantModeUI();
  });
  $('btnCancelPlant')?.addEventListener('click', () => {
    inspector.plantMode = false;
    syncPlantModeUI();
  });

  inspector.onPlantClick = async (pt) => {
    const spKey = $('selPlantSpecies')?.value || 'eastern_redbud';
    await studioAssets.plantTreeAt(pt, spKey);
    inspector.renderDashboardMetrics();
    syncPlantModeUI();
    showToast(`Planted ${TREE_SPECIES_META[spKey]?.commonName}`);
  };
  inspector.onPlantMiss = () => showToast('Click inside a green lawn or planting bed to place a tree');

  $('btnUndoTree')?.addEventListener('click', () => {
    studioAssets.undoLastPlantedTree();
    inspector.renderDashboardMetrics();
    syncPlantModeUI();
  });
  $('btnClearTrees')?.addEventListener('click', () => {
    studioAssets.clearPlantedTrees();
    inspector.renderDashboardMetrics();
    syncPlantModeUI();
    showToast('Cleared proposed trees');
  });

  // ── Tab 3: Takeoff CSV ──
  $('btnExportCsv')?.addEventListener('click', () => {
    inspector.exportTakeoffCSV();
    showToast('Exported v13 Semantic Takeoff CSV');
  });

  // ── Tab 4: Phase B DD/CD Contours, 2D Drafting, AutoCAD .DXF & 3-Sheet ARCH D Set ──
  const syncDraftUI = () => {
    const tool = drafting.activeTool;
    const active = tool !== null;
    stage.classList.toggle('planting-cursor', active || inspector.plantMode);
    $('draftModeBanner')?.classList.toggle('hidden', !active);
    if ($('draftBannerText') && active) {
      const label = tool === 'measure' ? 'Tape Measure (ft)' : (ZONE_TYPES[tool]?.label || tool);
      $('draftBannerText').textContent = `${label} · ${drafting._draftPts.length} pts placed · Double-click or click Finish Shape`;
    }
    document.querySelectorAll('[data-draft-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.draftTool === tool);
    });
    const canFinish = tool === 'measure' ? drafting._draftPts.length >= 2 : drafting._draftPts.length >= 3;
    const hasAny = drafting._draftPts.length > 0 || drafting.userZones.length > 0 || drafting.measurements.length > 0;
    if ($('btnFinishDraft')) $('btnFinishDraft').disabled = !canFinish;
    if ($('btnUndoDraft')) $('btnUndoDraft').disabled = !hasAny;
    if ($('btnClearDraft')) $('btnClearDraft').disabled = (drafting.userZones.length + drafting.measurements.length) === 0;
    if ($('draftZoneCountBadge')) {
      $('draftZoneCountBadge').textContent = `${drafting.userZones.length} Zone${drafting.userZones.length === 1 ? '' : 's'}`;
    }

    const list = $('drawnZonesList');
    if (list) {
      if (drafting.userZones.length === 0 && drafting.measurements.length === 0) {
        list.innerHTML = '<div class="zone-empty">No custom zones drafted yet. Select a tool above to trace on the 2D plan.</div>';
      } else {
        const rows = drafting.userZones.map((z) => `
          <div class="zone-row">
            <div class="zone-row-meta">
              <strong><span class="tool-swatch" style="display:inline-block;margin-right:6px;background:${z.cssColor}"></span>${z.id} · ${z.label}</strong>
              <small>${z.areaFt2.toLocaleString()} ft² · ${z.perimFt} LF perimeter</small>
            </div>
            <span class="cat-row-val">${z.estCost > 0 ? '$' + z.estCost.toLocaleString() : 'Boundary'}</span>
          </div>
        `);
        drafting.measurements.forEach((m, i) => {
          rows.push(`
            <div class="zone-row">
              <div class="zone-row-meta">
                <strong><span class="tool-swatch" style="display:inline-block;margin-right:6px;background:#fdb927"></span>DIM-${i + 1} · Distance</strong>
                <small>${m.pointsXZ.length} survey points</small>
              </div>
              <span class="cat-row-val">${m.totalFt} ft</span>
            </div>
          `);
        });
        list.innerHTML = rows.join('');
      }
    }
    syncModeUI();
  };

  drafting.onToolChanged = () => {
    if (drafting.isActive() && inspector.plantMode) {
      inspector.plantMode = false;
      syncPlantModeUI();
    }
    syncDraftUI();
  };
  drafting.onChanged = () => {
    inspector.renderDashboardMetrics();
    syncDraftUI();
  };

  $('chkContours')?.addEventListener('change', (e) => syncContoursToggle(e.target.checked));

  $('btnJumpOrthoDD')?.addEventListener('click', () => {
    studioScene.setProjectionMode('ortho');
    setActivePresetPill('ortho');
    syncModeUI();
    showToast('2D True-Scale Orthographic Plan ready for drafting');
  });

  document.querySelectorAll('[data-draft-tool]').forEach((btn) => {
    btn.addEventListener('click', () => {
      drafting.setTool(btn.dataset.draftTool);
      if (studioScene.mode === 'ortho') setActivePresetPill('ortho');
      syncDraftUI();
    });
  });

  $('btnFinishDraft')?.addEventListener('click', () => drafting.finishCurrentShape());
  $('btnBannerFinishDraft')?.addEventListener('click', () => drafting.finishCurrentShape());
  $('btnBannerCancelDraft')?.addEventListener('click', () => drafting.cancelDraft());
  $('btnUndoDraft')?.addEventListener('click', () => drafting.undoLast());
  $('btnClearDraft')?.addEventListener('click', () => {
    drafting.clearAll();
    showToast('Cleared drafted zones & measurements');
  });

  const triggerDXFExport = () => {
    const bytes = downloadCourtyardDXF({
      cadData: drafting.cadData,
      studioAssets,
      studioDrafting: drafting,
      speciesMeta: TREE_SPECIES_META
    });
    showToast(`Exported AutoCAD .DXF (1:1 US Feet · ${(bytes / 1024).toFixed(1)} KB)`);
  };

  $('btnExportDXF')?.addEventListener('click', triggerDXFExport);
  $('btnModalExportDXF')?.addEventListener('click', triggerDXFExport);
  $('btnOpenSheetSet')?.addEventListener('click', () => sheets.openSheetPreviewModal('L-101'));
  $('btnPrintArchDPDF')?.addEventListener('click', () => sheets.printAllSheetsArchDPDF());
  $('btnExportPlantCsv')?.addEventListener('click', () => sheets.exportPlantScheduleCSV());
  $('btnCloseSheetModal')?.addEventListener('click', () => sheets.closeSheetPreviewModal());
  $('btnModalPrintPDF')?.addEventListener('click', () => sheets.printAllSheetsArchDPDF());
  $('btnModalDownloadSheetPNG')?.addEventListener('click', () => sheets.downloadActiveSheetPNG());
  document.querySelectorAll('.sheet-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => sheets.renderSheetIntoModal(btn.dataset.sheet));
  });

  // ── Tab 5: AVA AI Render Bridge ──
  $('chkRenderAggieLife')?.addEventListener('change', (e) => {
    avaBridge.includeAggieStudents = e.target.checked;
    showToast(e.target.checked
      ? 'AVA Render will populate candid photoreal NC A&T students (architecture stays 1:1 locked)'
      : 'AVA Render locked strictly to visible 3D figures only');
  });

  document.querySelectorAll('.prompt-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if ($('avaRenderPrompt')) $('avaRenderPrompt').value = chip.dataset.prompt || '';
    });
  });

  $('btnRunAvaRender')?.addEventListener('click', () => {
    avaBridge.renderCurrentViewport($('avaRenderPrompt')?.value || '');
  });

  // ── Per-Frame HUD + Smooth Year Cycle Playback ──
  let hudTick = 0;
  let yearTick = 0;
  studioScene.onFrame((dt) => {
    if (playingYear) {
      dayFloat += dt * 22; // Full 365-day year smoothly in ~16.5 seconds
      if (dayFloat > 365) dayFloat -= 365;
      yearTick += dt;
      if (yearTick >= 0.08) {
        yearTick = 0;
        applyCalendarDay(dayFloat, true);
      }
    }

    hudTick += dt;
    if (hudTick < 0.12) return;
    hudTick = 0;

    const heading = studioScene.getCompassHeadingDeg();
    const needle = $('compassNeedle');
    if (needle) needle.style.transform = `rotate(${-heading}deg)`;

    const altEl = $('hudCameraAlt');
    if (altEl) {
      if (studioScene.mode === 'ortho') {
        const sc = studioScene.getOrthoScaleMetrics();
        altEl.textContent = `1:${Math.round((sc.totalFt * 12) / (sc.barPx / 96))} Plan · ${studioScene.fps} FPS`;
        const ticks = document.querySelector('.scale-ticks');
        const labels = document.querySelector('.scale-labels');
        if (ticks) ticks.style.width = `${sc.barPx}px`;
        if (labels) labels.style.width = `${sc.barPx}px`;
        if ($('scaleMidLabel')) $('scaleMidLabel').textContent = `${sc.halfFt} ft`;
        if ($('scaleMaxLabel')) $('scaleMaxLabel').textContent = `${sc.totalFt} ft`;
      } else {
        const elevFt = Math.max(0, Math.round(studioScene.perspCam.position.y * 3.28084));
        altEl.textContent = `Eye ${elevFt} ft · ${studioScene.fps} FPS`;
      }
    }
  });

  // ── Keyboard Shortcuts ──
  const presetOrder = ['hero', 'entry', 'canopy', 'monroe', 'mcnair', 'ortho'];
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.key >= '1' && e.key <= '6') {
      const key = presetOrder[parseInt(e.key, 10) - 1];
      studioScene.setWalkMode(false);
      studioScene.flyToPreset(key);
      cinema.syncEnvironment();
      setActivePresetPill(key);
      syncModeUI();
    } else if (e.key === 'o' || e.key === 'O') {
      const next = studioScene.mode === 'ortho' ? 'perspective' : 'ortho';
      studioScene.setProjectionMode(next);
      setActivePresetPill(next === 'ortho' ? 'ortho' : 'hero');
      syncModeUI();
    } else if (e.key === 'h' || e.key === 'H') {
      const drawer = $('studioDrawer');
      if (drawer) {
        const collapsed = drawer.classList.toggle('collapsed');
        $('btnToggleDrawer')?.setAttribute('aria-expanded', String(!collapsed));
      }
    } else if (e.key === 'Enter' && drafting.isActive()) {
      drafting.finishCurrentShape();
    } else if (e.key === 'Escape') {
      if (inspector.plantMode) {
        inspector.plantMode = false;
        syncPlantModeUI();
      }
      if (drafting.isActive()) {
        drafting.cancelDraft();
      }
      if (grading.isActive()) {
        grading.setTool(null);
      }
      if (kit.isActive() || kit.selectedItem) {
        kit.cancelModes();
      }
      if (pathsPlanting.isActive()) {
        pathsPlanting.cancelMode();
      } else if (interiors.isActive()) {
        interiors.exitInterior({ flyHero: true });
      }
      avaBridge.closeCompareModal();
      sheets.closeSheetPreviewModal();
    }
  });

  // ── Spectral Science, Classroom Lab Puzzles & Tuesday Emlid RTK / GLB Field Scan Controls ──
  $('chkNativeSwap75')?.addEventListener('change', (e) => {
    spectralLab.setNativeSwap75(e.target.checked);
    inspector.renderDashboardMetrics();
  });

  $('spectroCsvInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const loaded = spectralLab.importSpectroCSV(txt, file.name);
      showToast(`Loaded spectroradiometer signature "${loaded.label}" (Albedo ${loaded.albedo})`);
    } catch (err) {
      showToast(`Spectroradiometer CSV error: ${err.message}`);
    }
    e.target.value = '';
  });

  $('btnExportCanvasLab')?.addEventListener('click', () => spectralLab.exportCanvasLabReport());

  const renderEmlidLabStatus = (sum) => {
    const badge = $('studioEmlidBadge');
    const status = $('studioEmlidStatus');
    const clr = $('btnClearStudioEmlid');
    if (!sum) {
      if (badge) { badge.textContent = 'EPSG:6543 · NAVD88'; badge.classList.remove('green'); }
      if (status) status.textContent = 'Ready for Emlid Flow WGS84 CSV/GeoJSON (EPSG:6543 / NAVD88).';
      if (clr) clr.style.display = 'none';
      return;
    }
    if (badge) { badge.textContent = `RMS ±${sum.meanHrmsCm} cm`; badge.classList.add('green'); }
    if (status) {
      status.textContent = `${sum.label}: ${sum.total} shots (${sum.counts.GCP} GCP · ${sum.counts.TREE} Trees · ${sum.counts.WALL} Walls · ${sum.counts.POLE} Poles · ${sum.counts.INLET} Inlets)`;
    }
    if (clr) clr.style.display = '';
  };

  $('btnPreviewEmlidPilot')?.addEventListener('click', () => {
    const sum = fieldScans.loadTuesdayPilotPreview();
    renderEmlidLabStatus(sum);
    showToast(`Dec 22 Emlid Pilot loaded: ${sum.total} RTK shots (±${sum.meanHrmsCm} cm RMS)`);
  });

  $('studioEmlidInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const pts = file.name.toLowerCase().endsWith('.csv')
        ? fieldScans.parseEmlidCSV(txt)
        : fieldScans.parseGeoJSON(txt);
      if (!pts.length) throw new Error('No valid coordinate shots found.');
      const sum = fieldScans.renderEmlidPoints(pts, file.name);
      renderEmlidLabStatus(sum);
      showToast(`Imported ${sum.total} Emlid RTK shots from ${file.name}`);
    } catch (err) {
      showToast(`Emlid import error: ${err.message}`);
    }
    e.target.value = '';
  });

  $('btnClearStudioEmlid')?.addEventListener('click', () => {
    fieldScans.clearEmlid();
    renderEmlidLabStatus(null);
    showToast('Cleared Emlid RTK markers');
  });

  $('studioGlbInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const info = await fieldScans.loadCustomGLBFile(file);
      $('customGlbControls')?.classList.remove('hidden');
      if ($('customGlbName')) $('customGlbName').textContent = `${info.name} (${(info.triangles / 1000).toFixed(1)}K tris)`;
    } catch (err) {
      showToast(`GLB load error: ${err?.message || 'Unsupported mesh format'}`);
    }
    e.target.value = '';
  });

  $('glbOffsetYSlider')?.addEventListener('input', (e) => {
    const v = parseFloat(e.target.value) || 0;
    fieldScans.setCustomMeshOffsetY(v);
    if ($('glbOffsetYOut')) $('glbOffsetYOut').textContent = `${v.toFixed(2)} m`;
  });

  $('btnToggleCustomGlb')?.addEventListener('click', (e) => {
    const next = !fieldScans.customMeshGroup.visible;
    fieldScans.setCustomMeshVisible(next);
    e.currentTarget.textContent = next ? 'Hide Scan' : 'Show Scan';
  });

  $('btnRemoveCustomGlb')?.addEventListener('click', () => {
    fieldScans.clearCustomMesh();
    $('customGlbControls')?.classList.add('hidden');
    showToast('Removed custom .GLB scan');
  });

  $('btnExportCourtyardGLB')?.addEventListener('click', () => fieldScans.exportCourtyardGLB());

  syncModeUI();
  applyCalendarDay(172, true);
  spectralLab.refresh();
}

initStudio();
