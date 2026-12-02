/* ic-hybrid-twin.js — Inspiration Courtyard Architectural PBR Hybrid Twin (v13)
 * Streams the PBR-skinned v13 SketchUp courtyard core (.glb) dead-flush inside
 * real Pix4D Monroe/McNair + Google 3D campus surroundings, swaps proxy blobs for
 * realistic multi-branch 3D botanical tree models (Trident Maple, Linden, Eastern Redbud,
 * Willow Oak) with live species swap & 4D growth, provides click-to-inspect semantic
 * takeoffs across all 70 parts, real-time sun/shadow scrubbing, and 1-click AVA rendering.
 *
 * Think! Design and Planning, LLC · Exposes: window.IC_HYBRID_TWIN
 */

window.IC_HYBRID_TWIN = (() => {
  const MANIFEST_URL = 'data/models/ic-v13-manifest.json?v=20261202i';
  const ASSET_VER = '20261202i';
  const STORE_KEY = 'ava_ic_hybrid_v3';

  let _manifest = null;
  let _active = false;
  let _loading = false;
  let _coreModel = null;
  let _treeModels = new Map(); // treeId -> { model, treeCfg }
  let _treeOverrides = {};     // treeId -> { speciesKey, removed }
  let _heightOffsetM = 0.0;
  let _userHeightOverride = false;
  let _growthYears = 10;       // 0..30 (10 = existing mature baseline = 1.0x)
  let _sunHourEDT = 12.25;     // 8.0..18.0 EDT (12:15 PM midday warm sun illuminating full courtyard)
  let _shadowsEnabled = true;
  let _prevViewerShadows = false;
  let _selectedPart = null;
  let _selectedTreeId = null;
  let _snapping = false;

  _loadPrefs();

  function _loadPrefs() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (typeof d.heightOffsetM === 'number' && Number.isFinite(d.heightOffsetM)) {
        _heightOffsetM = d.heightOffsetM;
        _userHeightOverride = !!d.userHeightOverride;
      }
      if (d.treeOverrides && typeof d.treeOverrides === 'object') _treeOverrides = d.treeOverrides;
      if (typeof d.growthYears === 'number') _growthYears = Math.max(0, Math.min(30, d.growthYears));
      if (typeof d.sunHourEDT === 'number') _sunHourEDT = Math.max(8, Math.min(18, d.sunHourEDT));
    } catch (_) {}
  }

  function _savePrefs() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORE_KEY, JSON.stringify({
        heightOffsetM: _heightOffsetM,
        userHeightOverride: _userHeightOverride,
        treeOverrides: _treeOverrides,
        growthYears: _growthYears,
        sunHourEDT: _sunHourEDT
      }));
    } catch (_) {}
  }

  function _getViewer() {
    return (typeof GEO !== 'undefined' && typeof GEO.getViewer === 'function') ? GEO.getViewer() : null;
  }

  function _esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _toast(msg, type = 'info') {
    if (typeof showToast === 'function') showToast(msg, type);
  }

  function _notifyHub() {
    if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.refreshUI === 'function') {
      window.TWIN_LAYERS.refreshUI();
    }
  }

  function _growthScale() {
    // 10 yrs = existing baseline (1.0x), 0 yrs = newly planted (0.52x), 30 yrs = mature +30% (1.32x)
    if (_growthYears <= 10) return 0.52 + (_growthYears / 10) * 0.48;
    return 1.0 + ((_growthYears - 10) / 20) * 0.32;
  }

  async function ensureManifest() {
    if (_manifest) return _manifest;
    const resp = await fetch(MANIFEST_URL);
    if (!resp.ok) throw new Error(`Manifest HTTP ${resp.status}`);
    _manifest = await resp.json();
    return _manifest;
  }

  function _originMatrix(elevOffsetM = 0) {
    const o = _manifest.origin;
    const elev = (Number(o.defaultElevM) || 205.0) + (Number(_heightOffsetM) || 0) + elevOffsetM;
    const pos = Cesium.Cartesian3.fromDegrees(o.lng, o.lat, elev);
    return Cesium.Transforms.eastNorthUpToFixedFrame(pos);
  }

  function _treeMatrix(tree, libEntry) {
    const o = _manifest.origin;
    const baseElev = (Number(o.defaultElevM) || 205.0) + (Number(_heightOffsetM) || 0) + (tree.localXYZM?.[2] || 0.65);
    const pos = Cesium.Cartesian3.fromDegrees(tree.lng, tree.lat, baseElev);
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(pos);
    const scaleH = ((tree.heightM || 10.5) / (libEntry.defaultHeightM || 11.0)) * _growthScale();
    const scaleR = ((tree.crownDiamM || 8.5) / (libEntry.defaultCrownDiamM || 8.5)) * _growthScale();
    // glTF Y-up -> Cesium ENU (X=East, Y=North, Z=Up): scale X/Y by crown ratio, Z by height ratio
    const scaleMat = Cesium.Matrix4.fromScale(new Cesium.Cartesian3(scaleR, scaleR, scaleH));
    return Cesium.Matrix4.multiply(enu, scaleMat, new Cesium.Matrix4());
  }

  function _applySunTime() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined' || viewer.isDestroyed()) return;
    // June 15, 2026 in Greensboro NC (EDT = UTC-4) -> vibrant summer sun & clean shadows
    const utcHour = _sunHourEDT + 4;
    const hh = Math.floor(utcHour);
    const mm = Math.round((utcHour - hh) * 60);
    const iso = `2026-06-15T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`;
    try {
      viewer.clock.currentTime = Cesium.JulianDate.fromIso8601(iso);
      viewer.shadows = !!_shadowsEnabled;
      if (viewer.shadowMap) {
        viewer.shadowMap.softShadows = true;
        viewer.shadowMap.darkness = 0.28;
      }
      viewer.scene.requestRender();
    } catch (_) {}
  }

  async function _spawnSingleTree(tree) {
    const viewer = _getViewer();
    if (!viewer || !_manifest) return;

    // Remove previous instance if present
    const prev = _treeModels.get(tree.id);
    if (prev?.model) {
      try { viewer.scene.primitives.remove(prev.model); } catch (_) {}
      _treeModels.delete(tree.id);
    }

    const ov = _treeOverrides[tree.id] || {};
    if (ov.removed) return;

    const speciesKey = ov.speciesKey || tree.speciesKey || 'trident_maple';
    const libEntry = (_manifest.treeLibrary || []).find(t => t.key === speciesKey) || _manifest.treeLibrary?.[0];
    if (!libEntry) return;

    try {
      const ibl = typeof Cesium.ImageBasedLighting === 'function'
        ? new Cesium.ImageBasedLighting({ imageBasedLightingFactor: new Cesium.Cartesian2(1.35, 1.15) })
        : undefined;
      const m = await Cesium.Model.fromGltfAsync({
        url: `${libEntry.url}?v=${ASSET_VER}`,
        modelMatrix: _treeMatrix(tree, libEntry),
        shadows: Cesium.ShadowMode.ENABLED,
        imageBasedLighting: ibl
      });
      if (!_active || viewer.isDestroyed()) {
        try { m.destroy(); } catch (_) {}
        return;
      }
      m._icHybridTreeId = tree.id;
      viewer.scene.primitives.add(m);
      _treeModels.set(tree.id, { model: m, tree, libEntry });
      viewer.scene.requestRender();
    } catch (err) {
      console.warn('[IC_HYBRID_TWIN] Failed to load botanical tree:', tree.id, err.message);
    }
  }

  async function _spawnAllTrees() {
    if (!_manifest?.trees) return;
    await Promise.all(_manifest.trees.map(t => _spawnSingleTree(t)));
  }

  function _clearTrees() {
    const viewer = _getViewer();
    _treeModels.forEach(entry => {
      if (entry?.model && viewer && !viewer.isDestroyed()) {
        try { viewer.scene.primitives.remove(entry.model); } catch (_) {}
      }
    });
    _treeModels.clear();
  }

  function _updateAllTransforms() {
    if (!_manifest) return;
    const viewer = _getViewer();
    if (_coreModel && (!(_coreModel.isDestroyed && _coreModel.isDestroyed()))) {
      _coreModel.modelMatrix = _originMatrix(0);
    }
    _treeModels.forEach(entry => {
      if (entry?.model && !(entry.model.isDestroyed && entry.model.isDestroyed())) {
        entry.model.modelMatrix = _treeMatrix(entry.tree, entry.libEntry);
      }
    });
    if (viewer && !viewer.isDestroyed()) viewer.scene.requestRender();
  }

  async function load(opts = {}) {
    const { flyTo = true, silent = false } = opts;
    if (_loading) return false;
    if (_active) {
      if (flyTo) flyInside();
      return true;
    }
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') {
      if (!silent) _toast('Switch to 3D Cesium view to load the Architectural PBR Twin', 'warn');
      return false;
    }

    _loading = true;
    _notifyHub();

    try {
      if (!silent) _toast('Loading Inspiration Courtyard PBR Twin (v13 · 70 semantic parts)...', 'info');
      await ensureManifest();

      const ibl = typeof Cesium.ImageBasedLighting === 'function'
        ? new Cesium.ImageBasedLighting({ imageBasedLightingFactor: new Cesium.Cartesian2(1.45, 1.2) })
        : undefined;
      const model = await Cesium.Model.fromGltfAsync({
        url: `${_manifest.glbUrl}?v=${ASSET_VER}`,
        modelMatrix: _originMatrix(0),
        upAxis: Cesium.Axis.Y,
        forwardAxis: Cesium.Axis.X,
        shadows: Cesium.ShadowMode.ENABLED,
        imageBasedLighting: ibl
      });
      if (viewer.isDestroyed()) return false;

      model._icHybridCore = true;
      _prevViewerShadows = !!viewer.shadows;
      viewer.scene.primitives.add(model);
      _coreModel = model;
      _active = true;

      // Sync surgical 12-vertex courtyard cut-in inside Pix4D + Google 3D Tiles
      if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.syncClipping === 'function') {
        window.TWIN_LAYERS.syncClipping();
      }

      await _spawnAllTrees();
      _applySunTime();

      if (flyTo) flyInside();
      viewer.scene.requestRender();

      if (!silent) {
        _toast('Inspiration Courtyard PBR Hybrid Twin Active — click any element or tree to inspect!', 'success');
      }
      return true;
    } catch (err) {
      console.error('[IC_HYBRID_TWIN] Load failed:', err);
      _active = false;
      if (!silent) _toast(`Could not load PBR Twin: ${err.message}`, 'error');
      return false;
    } finally {
      _loading = false;
      _notifyHub();
    }
  }

  function unload(opts = {}) {
    const { silent = false } = opts;
    const viewer = _getViewer();
    if (_coreModel && viewer && !viewer.isDestroyed()) {
      try { viewer.scene.primitives.remove(_coreModel); } catch (_) {}
    }
    _coreModel = null;
    _clearTrees();
    _active = false;
    _selectedPart = null;
    _selectedTreeId = null;

    if (viewer && !viewer.isDestroyed()) {
      viewer.shadows = _prevViewerShadows;
    }
    if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.syncClipping === 'function') {
      window.TWIN_LAYERS.syncClipping();
    }
    if (viewer && !viewer.isDestroyed()) viewer.scene.requestRender();
    _notifyHub();
    if (!silent) _toast('Architectural PBR Twin hidden — Pix4D drone scan restored', 'info');
  }

  function toggle() {
    if (_active) { unload(); return false; }
    return load({ flyTo: true, silent: false });
  }

  function flyInside() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return;
    const o = _manifest?.origin || { lat: 36.0722884, lng: -79.7756451, defaultElevM: 205.0 };
    const elev = (Number(o.defaultElevM) || 205.0) + (Number(_heightOffsetM) || 0);
    // Magazine-cover architectural perspective from South-Southeast looking NNW straight into the courtyard
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(o.lng + 0.00024, o.lat - 0.00036, elev + 22),
      orientation: {
        heading: Cesium.Math.toRadians(334),
        pitch: Cesium.Math.toRadians(-28),
        roll: 0
      },
      duration: 1.8
    });
  }

  function flyEyeLevel() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return;
    const o = _manifest?.origin || { lat: 36.0722884, lng: -79.7756451, defaultElevM: 205.0 };
    const elev = (Number(o.defaultElevM) || 205.0) + (Number(_heightOffsetM) || 0);
    // Human eye-level walkthrough right underneath T1 Trident Maple canopy looking toward blue awnings & Monroe Hall
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(o.lng + 0.00014, o.lat - 0.00008, elev + 2.4),
      orientation: {
        heading: Cesium.Math.toRadians(295),
        pitch: Cesium.Math.toRadians(-4),
        roll: 0
      },
      duration: 1.5
    });
  }

  function setHeightOffset(val, isUser = true) {
    const clamped = Math.max(-20, Math.min(20, Math.round((Number(val) || 0) * 10) / 10));
    _heightOffsetM = clamped;
    if (isUser) _userHeightOverride = true;
    _savePrefs();
    _updateAllTransforms();
    const s = document.getElementById('icHybridHSlider');
    if (s) s.value = String(_heightOffsetM);
    const l = document.getElementById('icHybridHLabel');
    if (l) l.textContent = `${_heightOffsetM > 0 ? '+' : ''}${_heightOffsetM.toFixed(1)} m`;
  }

  async function autoSnap(opts = {}) {
    const { silent = false } = opts;
    const viewer = _getViewer();
    if (!_active || !_manifest || !viewer || typeof viewer.scene?.sampleHeightMostDetailed !== 'function' || _snapping) return null;
    _snapping = true;
    try {
      const ring = _manifest.clipPolygon || [];
      if (ring.length < 4) return null;
      const o = _manifest.origin;
      const cosLat = Math.max(0.1, Math.cos(o.lat * Math.PI / 180));
      const outsideCartos = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const mLng = (a[0] + b[0]) * 0.5;
        const mLat = (a[1] + b[1]) * 0.5;
        const dxM = (mLng - o.lng) * 111320 * cosLat;
        const dyM = (mLat - o.lat) * 111320;
        const len = Math.hypot(dxM, dyM) || 1;
        const outLng = mLng + ((dxM / len) * 2.5) / (111320 * cosLat);
        const outLat = mLat + ((dyM / len) * 2.5) / 111320;
        outsideCartos.push(Cesium.Cartographic.fromDegrees(outLng, outLat));
      }

      const exclude = [_coreModel, ...Array.from(_treeModels.values()).map(e => e.model)].filter(Boolean);
      const sampled = await viewer.scene.sampleHeightMostDetailed(outsideCartos, exclude);
      if (!_active || viewer.isDestroyed()) return null;

      // Ground walk elevation inside v13 sits ~0.62 m above originZ (205.0 m)
      const validHeights = sampled
        .map(p => p?.height)
        .filter(h => typeof h === 'number' && Number.isFinite(h) && h > 150 && h < 270)
        .sort((a, b) => a - b);

      if (validHeights.length < 4) {
        if (!silent) _toast('Zoom closer to Inspiration Courtyard then tap Auto-Snap', 'info');
        return null;
      }

      // Take lower-quartile (25th percentile) around perimeter to target open walks/curbs (rejecting Monroe/McNair walls!)
      const curbH = validHeights[Math.floor(validHeights.length * 0.25)];
      const desiredOffset = Math.max(-20, Math.min(20, Math.round((curbH - (o.defaultElevM + 0.62)) * 10) / 10));
      setHeightOffset(desiredOffset, !silent);
      console.log(`[IC_HYBRID_TWIN] Auto-snapped v13 PBR model to ${desiredOffset >= 0 ? '+' : ''}${desiredOffset.toFixed(1)} m (perimeter curb ${curbH.toFixed(2)} m)`);
      if (!silent) _toast(`Snapped Architectural PBR Twin flush (${desiredOffset >= 0 ? '+' : ''}${desiredOffset.toFixed(1)} m)`, 'success');
      return desiredOffset;
    } catch (err) {
      console.warn('[IC_HYBRID_TWIN] Auto-snap skipped:', err.message);
      return null;
    } finally {
      _snapping = false;
    }
  }

  async function setTreeSpecies(treeId, val) {
    if (!_manifest) return;
    const tree = (_manifest.trees || []).find(t => t.id === treeId);
    if (!tree) return;
    if (val === '__remove__') {
      _treeOverrides[treeId] = { removed: true };
    } else {
      _treeOverrides[treeId] = { speciesKey: val, removed: false };
    }
    _savePrefs();
    await _spawnSingleTree(tree);
    _notifyHub();
    const lib = (_manifest.treeLibrary || []).find(t => t.key === val);
    _toast(val === '__remove__' ? `${treeId} marked for removal — canopy updated` : `${treeId} updated to ${lib?.commonName || val}`, 'success');
  }

  function setGrowthYears(yrs) {
    _growthYears = Math.max(0, Math.min(30, parseInt(yrs, 10) || 0));
    _savePrefs();
    _updateAllTransforms();
    const lbl = document.getElementById('icHybridGrowthLbl');
    if (lbl) lbl.textContent = _growthYears === 10 ? 'Existing (Yr 10)' : `Year ${_growthYears} (${Math.round(_growthScale() * 100)}%)`;
    const cLbl = document.getElementById('icHybridCanopyPct');
    if (cLbl) cLbl.textContent = `${getCanopyStats().canopyPct.toFixed(1)}%`;
  }

  function setSunHour(hr) {
    _sunHourEDT = Math.max(8, Math.min(18, Number(hr) || 14.5));
    _savePrefs();
    _applySunTime();
    const lbl = document.getElementById('icHybridSunLbl');
    if (lbl) lbl.textContent = _formatHour(_sunHourEDT);
  }

  function _formatHour(h) {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    const ampm = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
  }

  function getCanopyStats() {
    if (!_manifest?.trees) return { activeTrees: 0, totalCanopySF: 0, canopyPct: 0 };
    const sc = _growthScale();
    let activeTrees = 0, totalSF = 0;
    _manifest.trees.forEach(t => {
      const ov = _treeOverrides[t.id] || {};
      if (ov.removed) return;
      activeTrees++;
      const lib = (_manifest.treeLibrary || []).find(l => l.key === (ov.speciesKey || t.speciesKey));
      const baseSF = t.canopyAreaSF || (Math.PI * Math.pow((lib?.defaultCrownDiamM || 8) * 0.5, 2) * 10.7639);
      totalSF += baseSF * sc * sc;
    });
    const denom = 14844.8;
    return { activeTrees, totalCanopySF: Math.round(totalSF), canopyPct: Math.min(95, (totalSF / denom) * 100) };
  }

  function handleScenePick(picked, screenPos) {
    if (!_active || !_manifest || !picked) return false;
    const prim = picked.primitive;
    if (!prim) return false;

    // 1. Check if user clicked one of the 3D botanical tree models
    if (prim._icHybridTreeId) {
      _selectedTreeId = prim._icHybridTreeId;
      _selectedPart = null;
      const t = (_manifest.trees || []).find(x => x.id === _selectedTreeId);
      if (t) {
        if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.openPanel === 'function') {
          window.TWIN_LAYERS.openPanel('scans');
        }
        _notifyHub();
        _toast(`Selected ${t.id} (${t.commonName}) — swap species or adjust 4D canopy in Twin Hub`, 'info');
      }
      return true;
    }

    // 2. Check if user clicked a semantic part of ic-v13-pbr.glb
    if (prim._icHybridCore || prim === _coreModel) {
      let part = null;
      const rawNodeName = picked.detail?.node?._node?.name || picked.detail?.node?.name || picked.id?.name || '';
      if (rawNodeName) {
        const cleanId = String(rawNodeName).replace(/_m\d+$/, '');
        part = (_manifest.parts || []).find(p => p.nodeId === cleanId);
      }
      // Spatial nearest-part fallback using pickPosition
      if (!part && screenPos) {
        const viewer = _getViewer();
        try {
          const cart = viewer?.scene?.pickPosition(screenPos);
          if (cart) {
            const c = Cesium.Cartographic.fromCartesian(cart);
            const lat = Cesium.Math.toDegrees(c.latitude);
            const lng = Cesium.Math.toDegrees(c.longitude);
            let bestD = Infinity;
            (_manifest.parts || []).forEach(p => {
              const d = Math.hypot((p.lat - lat) * 111320, (p.lng - lng) * 90000);
              if (d < bestD) { bestD = d; part = p; }
            });
          }
        } catch (_) {}
      }
      if (part) {
        _selectedPart = part;
        _selectedTreeId = null;
        if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.openPanel === 'function') {
          window.TWIN_LAYERS.openPanel('scans');
        }
        _notifyHub();
        return true;
      }
    }
    return false;
  }

  function renderViewInAVA() {
    const viewer = _getViewer();
    if (!viewer) return;
    try {
      viewer.render();
      const dataUrl = viewer.scene.canvas.toDataURL('image/png');
      if (typeof SITE_CONFIGS !== 'undefined' && SITE_CONFIGS['inspiration-courtyard']) {
        const site = SITE_CONFIGS['inspiration-courtyard'];
        site.baselineImage = dataUrl;
        if (typeof openDesignSheet === 'function') {
          openDesignSheet('inspiration-courtyard');
          _toast('Captured PBR Courtyard Hybrid view into AVA Design Studio!', 'success');
          return;
        }
      }
      _toast('Captured PBR view — open Inspiration Courtyard design sheet to render', 'info');
    } catch (err) {
      _toast(`Could not capture 3D view: ${err.message}`, 'warn');
    }
  }

  function renderHubCardHTML() {
    const statusCls = _active ? 'live' : (_loading ? 'ready' : 'ready');
    const statusTxt = _loading ? 'LOADING...' : (_active ? 'PBR HYBRID LIVE' : 'SKETCHUP v13');
    const canopy = getCanopyStats();

    let detailHTML = '';
    if (_active && _manifest) {
      const cats = (_manifest.summary?.categories || []).filter(c => ['lawn', 'walks', 'covered', 'seating', 'stairs', 'awnings'].includes(c.category));
      const selHtml = _selectedPart ? `
        <div class="ic-hybrid-inspector">
          <div class="ic-hybrid-insp-kicker">CLICKED 3D ELEMENT · ${_esc(_selectedPart.label)}</div>
          <div class="ic-hybrid-insp-title">${_esc(_selectedPart.name)}</div>
          <div class="ic-hybrid-insp-grid">
            <div><span>Measured Area</span><strong>${_selectedPart.area_ft2.toLocaleString()} ft²</strong></div>
            <div><span>Metric Area</span><strong>${_selectedPart.area_m2} m²</strong></div>
            <div><span>Est. RS Means</span><strong>${_selectedPart.estCost > 0 ? '$' + _selectedPart.estCost.toLocaleString() : 'Existing Lock'}</strong></div>
          </div>
          <div class="ic-hybrid-insp-sites">${_esc(_selectedPart.sitesCredit)}</div>
        </div>` : '';

      const treeRows = (_manifest.trees || []).map(t => {
        const ov = _treeOverrides[t.id] || {};
        const curVal = ov.removed ? '__remove__' : (ov.speciesKey || t.speciesKey);
        const opts = (_manifest.treeLibrary || []).map(lib =>
          `<option value="${_esc(lib.key)}" ${curVal === lib.key ? 'selected' : ''}>${_esc(lib.commonName)}</option>`
        ).join('') + `<option value="__remove__" ${curVal === '__remove__' ? 'selected' : ''}>Remove Tree (Design Test)</option>`;
        return `
          <div class="ic-hybrid-tree-row ${_selectedTreeId === t.id ? 'selected' : ''}">
            <div class="ic-hybrid-tree-meta">
              <strong>${_esc(t.id)}</strong> · H ${Math.round(t.heightM * 3.281)} ft · DBH ${t.dbhCmPlanning} cm
            </div>
            <select aria-label="Species for ${_esc(t.id)}" onchange="IC_HYBRID_TWIN.setTreeSpecies('${_esc(t.id)}', this.value)">${opts}</select>
          </div>`;
      }).join('');

      const takeoffRows = cats.map(c =>
        `<div class="ic-hybrid-tk-row"><span>${_esc(c.label)}</span><strong>${Math.round(c.area_ft2).toLocaleString()} ft²</strong></div>`
      ).join('');

      detailHTML = `
        ${selHtml}
        <div class="twin-height-row">
          <label for="icHybridHSlider">Vertical Snap</label>
          <input id="icHybridHSlider" type="range" min="-20" max="20" step="0.1" value="${_heightOffsetM}" oninput="IC_HYBRID_TWIN.setHeightOffset(this.value, true)">
          <span id="icHybridHLabel">${_heightOffsetM > 0 ? '+' : ''}${_heightOffsetM.toFixed(1)} m</span>
          <button type="button" class="twin-snap-btn" onclick="IC_HYBRID_TWIN.autoSnap()">Auto-Snap</button>
        </div>
        <div class="twin-height-row">
          <label for="icHybridSunSlider">Sun &amp; Shade</label>
          <input id="icHybridSunSlider" type="range" min="8" max="18" step="0.25" value="${_sunHourEDT}" oninput="IC_HYBRID_TWIN.setSunHour(this.value)">
          <span id="icHybridSunLbl">${_formatHour(_sunHourEDT)}</span>
        </div>
        <div class="twin-height-row">
          <label for="icHybridGrowthSlider">4D Canopy</label>
          <input id="icHybridGrowthSlider" type="range" min="0" max="30" step="1" value="${_growthYears}" oninput="IC_HYBRID_TWIN.setGrowthYears(this.value)">
          <span id="icHybridGrowthLbl">${_growthYears === 10 ? 'Existing (Yr 10)' : 'Year ' + _growthYears}</span>
        </div>
        <div class="ic-hybrid-section">
          <div class="ic-hybrid-sec-head">
            <span>3D Botanical Tree Proxies (${canopy.activeTrees} active)</span>
            <strong id="icHybridCanopyPct">${canopy.canopyPct.toFixed(1)}% canopy</strong>
          </div>
          ${treeRows}
        </div>
        <details class="ic-hybrid-takeoff" open>
          <summary>Exact v13 Semantic Takeoff (${Math.round(_manifest.summary?.totalSurfaceSF || 14845).toLocaleString()} ft² · ${_manifest.summary?.totalPartCount || 70} clickable parts)</summary>
          <div class="ic-hybrid-tk-grid">${takeoffRows}</div>
        </details>
        <div class="twin-hub-card-actions" style="margin-top:4px;">
          <button type="button" class="twin3d-btn-secondary" onclick="IC_HYBRID_TWIN.flyEyeLevel()">
            <span class="material-symbols-outlined" aria-hidden="true">directions_walk</span> Under Canopy
          </button>
          <button type="button" class="twin3d-btn-gold" onclick="IC_HYBRID_TWIN.renderViewInAVA()">
            <span class="material-symbols-outlined" aria-hidden="true">auto_awesome</span> Render in AVA
          </button>
        </div>`;
    }

    return `
      <div class="twin-hub-card ic-hybrid-card">
        <div class="twin-hub-card-top">
          <div>
            <div class="twin-hub-card-title">Inspiration Courtyard · PBR Architectural Twin (v13)</div>
            <div class="twin-hub-card-meta">SketchUp v13 PBR Mesh · 70 Clickable Parts · 3D Trees</div>
            <div class="twin-hub-card-sub">Replaces melted drone courtyard blobs with crisp PBR architecture &amp; walkable botanical trees inside real Pix4D Monroe/McNair</div>
          </div>
          <span class="twin-status-pill ${statusCls}">${statusTxt}</span>
        </div>
        <div class="twin-hub-card-actions">
          <button type="button" class="${_active ? 'twin3d-btn-gold' : 'twin3d-btn-primary'}" onclick="IC_HYBRID_TWIN.toggle()" ${_loading ? 'disabled' : ''}>
            <span class="material-symbols-outlined" aria-hidden="true">${_active ? 'visibility_off' : 'architecture'}</span>
            ${_active ? 'Hide PBR Twin' : 'Load PBR Twin'}
          </button>
          <button type="button" class="twin3d-btn-secondary" onclick="IC_HYBRID_TWIN.flyInside()">
            <span class="material-symbols-outlined" aria-hidden="true">near_me</span> Fly Inside
          </button>
        </div>
        ${detailHTML}
      </div>`;
  }

  return {
    load, unload, toggle, flyInside, flyEyeLevel,
    setHeightOffset, autoSnap, setTreeSpecies, setGrowthYears, setSunHour,
    handleScenePick, renderViewInAVA, renderHubCardHTML, ensureManifest, getCanopyStats,
    isActive: () => _active,
    getClipPolygon: () => (_active && _manifest?.clipPolygon) ? _manifest.clipPolygon : null,
    getManifest: () => _manifest
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = window.IC_HYBRID_TWIN;
