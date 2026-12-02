/* twin-layers.js — Multi-Scan 3D Tiles Manager & MQTT-Ready Live IoT Twin Hub
 * Open-Core Reality Capture & Telemetry Orchestrator for AVA V.4
 * Supports unlimited Cesium ion & open HTTPS 3D Tiles (Drone2Map / Pix4D / Emlid),
 * vertical terrain-snap offset, live/demo IoT environmental telemetry with sparklines,
 * and 1-click Campus + Regional (ReThinking The Leaf, VA) fly-to + GIS shortcuts.
 *
 * Think! Design and Planning, LLC · Exposes: window.TWIN_LAYERS
 */

window.TWIN_LAYERS = (() => {
  const STORE_SCANS = 'ava_twin_scans_v1';
  const STORE_IOT_URL = 'ava_twin_iot_endpoint_v1';

  let _panelOpen = false;
  let _activeTab = 'scans'; // 'scans' | 'iot' | 'sites'
  let _iotVisible = false;
  let _iotTimer = null;
  let _selectedStationId = null;
  let _iotEntities = [];
  let _loadedTilesets = new Map(); // scanId -> { tileset, baseCenter }
  let _blendMode = 'cutin'; // 'cutin' (Seamless 3D Cut-In via ClippingPolygonCollection) | 'solo' (Hide Google 3D)

  // Default reality scan registry (persisted & user-extensible via localStorage)
  const DEFAULT_SCANS = [
    {
      id: 'ncat-m4e-mar2026',
      siteId: 'holland-bowl',
      name: 'Holland Bowl & Central Quad (22.5 ac)',
      location: 'Holland Bowl / Carver / Sockwell · NC A&T',
      date: '2026-03-11',
      captureInfo: '694 DJI M4E RTK · Seamless 3D Cut-In (Live)',
      source: 'data/3dtiles/ncat-campus-20260311/tileset.json',
      lat: 36.074836,
      lng: -79.774617,
      heightOffsetM: 0,
      autoLoad: true,
      clipBounds: { s: 36.073881, n: 36.075791, w: -79.775840, e: -79.773394 },
      builtIn: true
    },
    {
      id: 'ic-pix4d-may2026',
      siteId: 'inspiration-courtyard',
      name: 'Inspiration Courtyard (Pix4D)',
      location: 'NC A&T Campus · Greensboro, NC',
      date: '2026-05-30',
      captureInfo: 'Pix4D Textured Mesh (Live)',
      source: '5075914',
      lat: 36.07495,
      lng: -79.77455,
      heightOffsetM: 0,
      autoLoad: false,
      clipBounds: { s: 36.07465, n: 36.07532, w: -79.77500, e: -79.77415 },
      builtIn: true
    },
    {
      id: 'rttl-m4e-apr2026',
      siteId: 'rethinking-the-leaf',
      name: 'ReThinking The Leaf Farm (66 ac)',
      location: '240 Halifax Rd · Lawrenceville, VA',
      date: '2026-04-05',
      captureInfo: '3,023 DJI M4E RTK · Seamless 3D Cut-In (Live)',
      source: 'data/3dtiles/rttl-farm-20260405/tileset.json',
      lat: 36.661952,
      lng: -77.760654,
      heightOffsetM: 0,
      autoLoad: false,
      clipBounds: { s: 36.657545, n: 36.666358, w: -77.764985, e: -77.756323 },
      builtIn: true
    }
  ];

  // Live MQTT-Ready Environmental Sensor Stations (SITES v2 Credit 10.1)
  const IOT_STATIONS = [
    {
      id: 'iot-ic-01',
      name: 'Inspiration Courtyard Living Lab',
      siteId: 'inspiration-courtyard',
      protocol: 'LoRaWAN / MQTT',
      lat: 36.07495,
      lng: -79.77455,
      elevM: 258,
      metrics: [
        { key: 'soilMoisture', label: 'Soil Moisture', unit: '%', value: 34.2, min: 18, max: 52, step: 0.4 },
        { key: 'surfaceTemp',  label: 'Surface Temp',  unit: '°F', value: 68.5, min: 45, max: 96, step: 0.3 },
        { key: 'infiltration', label: 'Infiltration',  unit: 'in/hr', value: 2.4, min: 0.5, max: 5.0, step: 0.08 }
      ],
      history: [32.8, 33.1, 33.5, 33.9, 34.0, 34.4, 34.1, 34.2]
    },
    {
      id: 'iot-hb-03',
      name: 'Holland Bowl Stormwater Node',
      siteId: 'holland-bowl',
      protocol: 'LoRaWAN / MQTT',
      lat: 36.07238,
      lng: -79.77605,
      elevM: 254,
      metrics: [
        { key: 'cisternFill',  label: 'Cistern Level', unit: '%', value: 72.0, min: 10, max: 100, step: 0.5 },
        { key: 'canopyDelta',  label: 'Canopy Cooling',unit: '°F', value: -5.4, min: -12, max: 0, step: 0.2 },
        { key: 'rain24h',      label: '24h Rainfall',  unit: 'in', value: 0.18, min: 0, max: 3.0, step: 0.01 }
      ],
      history: [69.5, 70.1, 70.8, 71.2, 71.5, 71.8, 72.1, 72.0]
    },
    {
      id: 'iot-rttl-04',
      name: 'ReThinking The Leaf — Estate Node (VA)',
      siteId: 'rethinking-the-leaf',
      protocol: 'LoRaWAN / MQTT',
      lat: 36.661694,
      lng: -77.760971,
      elevM: 77,
      metrics: [
        { key: 'lavenderSoil', label: 'Lavender Soil', unit: '%', value: 28.6, min: 15, max: 45, step: 0.3 },
        { key: 'soilPh',       label: 'Soil pH',       unit: 'pH', value: 6.7, min: 5.5, max: 7.8, step: 0.02 },
        { key: 'wetlandStage', label: 'Wetland Stage', unit: 'ft', value: 2.15, min: 0.5, max: 5.0, step: 0.03 }
      ],
      history: [27.9, 28.0, 28.2, 28.5, 28.7, 28.4, 28.5, 28.6]
    }
  ];

  let _scans = _loadStoredScans();
  let _iotEndpoint = _loadStoredIotUrl();
  let _iotMode = _iotEndpoint ? 'live' : 'demo';

  /* ── Persistence Helpers ── */
  function _loadStoredScans() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_SCANS) : null;
      if (raw) {
        const saved = JSON.parse(raw);
        if (Array.isArray(saved) && saved.length) {
          // Ensure built-in default slots exist while preserving user sources & custom scans
          const byId = new Map(saved.map(s => [s.id, s]));
          DEFAULT_SCANS.forEach(def => {
            if (!byId.has(def.id)) {
              byId.set(def.id, { ...def });
            } else {
              const cur = byId.get(def.id);
              cur.name = def.name;
              cur.location = def.location;
              cur.siteId = def.siteId;
              cur.autoLoad = def.autoLoad;
              if (def.clipBounds) cur.clipBounds = def.clipBounds;
              if (def.source && !cur.source) {
                cur.source = def.source;
                cur.captureInfo = def.captureInfo;
              }
            }
          });
          return Array.from(byId.values());
        }
      }
    } catch (_) {}
    return DEFAULT_SCANS.map(s => ({ ...s }));
  }

  function _saveScans() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORE_SCANS, JSON.stringify(_scans));
      }
    } catch (_) {}
  }

  function _loadStoredIotUrl() {
    try {
      return (typeof localStorage !== 'undefined' ? localStorage.getItem(STORE_IOT_URL) : '') || '';
    } catch (_) { return ''; }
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

  /* ── 3D Tiles Reality Scan Management ── */
  function parseTilesetSource(rawSource) {
    const trimmed = String(rawSource || '').trim();
    if (!trimmed) return null;
    if (/^\d{4,12}$/.test(trimmed)) {
      return { kind: 'ion', assetId: parseInt(trimmed, 10) };
    }
    if (/^(https?:\/\/|data\/|\.\/)/i.test(trimmed)) {
      return { kind: 'url', url: trimmed };
    }
    return null;
  }

  function setScanSource(scanId, rawSource) {
    const scan = _scans.find(s => s.id === scanId);
    if (!scan) return false;
    const cleaned = String(rawSource || '').trim();
    if (cleaned && !parseTilesetSource(cleaned)) {
      _toast('Enter a numeric Cesium ion Asset ID or an https:// tileset.json URL', 'warn');
      return false;
    }
    scan.source = cleaned;
    _saveScans();
    if (_loadedTilesets.has(scanId)) {
      unloadScan(scanId);
    }
    _updatePanelUI();
    if (cleaned) {
      _toast(`Attached 3D Tiles source to ${scan.name} — ready to stream!`, 'success');
    }
    return true;
  }

  function addCustomScan({ name, location, date, source, lat, lng }) {
    const parsed = parseTilesetSource(source);
    if (!parsed) {
      _toast('Provide a valid Cesium ion Asset ID or https:// tileset.json URL', 'warn');
      return null;
    }
    const scan = {
      id: 'custom_' + Date.now(),
      name: String(name || 'Custom Drone2Map 3D Scan').trim(),
      location: String(location || 'Custom Location').trim(),
      date: String(date || new Date().toISOString().slice(0, 10)).trim(),
      captureInfo: parsed.kind === 'ion' ? `Cesium ion #${parsed.assetId}` : 'Open 3D Tiles URL',
      source: String(source).trim(),
      lat: Number(lat) || 36.0748,
      lng: Number(lng) || -79.7746,
      heightOffsetM: 0,
      builtIn: false
    };
    _scans.push(scan);
    _saveScans();
    _updatePanelUI();
    _toast(`Added "${scan.name}" to Campus Reality Scans`, 'success');
    return scan;
  }

  function removeCustomScan(scanId) {
    const scan = _scans.find(s => s.id === scanId);
    if (!scan || scan.builtIn) return false;
    unloadScan(scanId);
    _scans = _scans.filter(s => s.id !== scanId);
    _saveScans();
    _updatePanelUI();
    return true;
  }

  function _applyHeightOffset(tileset, heightOffsetM) {
    if (!tileset || typeof Cesium === 'undefined' || !tileset.boundingSphere) return;
    try {
      const center = tileset.boundingSphere.center;
      const carto = Cesium.Cartographic.fromCartesian(center);
      const surface = Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, 0.0);
      const offset = Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, Number(heightOffsetM) || 0);
      const translation = Cesium.Cartesian3.subtract(offset, surface, new Cesium.Cartesian3());
      tileset.modelMatrix = Cesium.Matrix4.fromTranslation(translation);
      const viewer = _getViewer();
      if (viewer) viewer.scene.requestRender();
    } catch (err) {
      console.warn('[TWIN_LAYERS] Height offset adjustment failed:', err.message);
    }
  }

  function setScanHeightOffset(scanId, offsetM) {
    const scan = _scans.find(s => s.id === scanId);
    if (!scan) return;
    scan.heightOffsetM = Math.max(-40, Math.min(40, Number(offsetM) || 0));
    _saveScans();
    const loaded = _loadedTilesets.get(scanId);
    if (loaded?.tileset) _applyHeightOffset(loaded.tileset, scan.heightOffsetM);
    const lbl = document.getElementById(`twinScanH_${scanId}`);
    if (lbl) lbl.textContent = `${scan.heightOffsetM > 0 ? '+' : ''}${scan.heightOffsetM} m`;
  }

  function _getGoogleTileset() {
    return (typeof GEO !== 'undefined' && typeof GEO.getGoogleTileset === 'function') ? GEO.getGoogleTileset() : null;
  }

  function _computeClipBounds(scan, tileset) {
    if (scan?.clipBounds) return scan.clipBounds;
    if (tileset?.boundingSphere && typeof Cesium !== 'undefined') {
      try {
        const c = Cesium.Cartographic.fromCartesian(tileset.boundingSphere.center);
        const lat = Cesium.Math.toDegrees(c.latitude);
        const lng = Cesium.Math.toDegrees(c.longitude);
        const rM = Math.max(20, (tileset.boundingSphere.radius || 80) * 0.62);
        const dLat = rM / 111320;
        const dLng = rM / (111320 * Math.cos(lat * Math.PI / 180));
        return { s: lat - dLat, n: lat + dLat, w: lng - dLng, e: lng + dLng };
      } catch (_) {}
    }
    return null;
  }

  function _makeClipPoly(b) {
    if (!b || typeof Cesium === 'undefined' || typeof Cesium.ClippingPolygon !== 'function') return null;
    return new Cesium.ClippingPolygon({
      positions: Cesium.Cartesian3.fromDegreesArray([b.w, b.s, b.e, b.s, b.e, b.n, b.w, b.n])
    });
  }

  function _syncGoogleTilesVisibility() {
    const gTileset = _getGoogleTileset();
    const viewer = _getViewer();
    const anyActive = _loadedTilesets.size > 0;
    const canClip = typeof Cesium !== 'undefined' && typeof Cesium.ClippingPolygonCollection === 'function' && typeof Cesium.ClippingPolygon === 'function';

    if (_blendMode === 'cutin' && canClip) {
      // Keep Google Photorealistic 3D Tiles ON everywhere around the world,
      // and surgically cut out clean polygon holes ONLY inside active drone scans!
      if (typeof GEO !== 'undefined' && typeof GEO.setGoogle3DVisible === 'function') {
        GEO.setGoogle3DVisible(true);
      }
      const holePolys = [];
      _loadedTilesets.forEach((entry, scanId) => {
        const scan = _scans.find(s => s.id === scanId);
        const bounds = _computeClipBounds(scan, entry.tileset);
        const ownPoly = _makeClipPoly(bounds);
        if (ownPoly) {
          holePolys.push(ownPoly);
          // Trim ragged outer photogrammetry skirt right along the exact same seam!
          entry.tileset.clippingPolygons = new Cesium.ClippingPolygonCollection({
            polygons: [_makeClipPoly(bounds)],
            inverse: true,
            edgeWidth: 0
          });
        }
      });
      if (gTileset) {
        gTileset.clippingPolygons = holePolys.length
          ? new Cesium.ClippingPolygonCollection({ polygons: holePolys, inverse: false, edgeWidth: 0 })
          : undefined;
      }
    } else {
      // Solo Scan mode: remove clip polygons and hide Google 3D while inspecting a raw scan alone
      _loadedTilesets.forEach(entry => {
        if (entry?.tileset) entry.tileset.clippingPolygons = undefined;
      });
      if (gTileset) gTileset.clippingPolygons = undefined;
      if (typeof GEO !== 'undefined' && typeof GEO.setGoogle3DVisible === 'function') {
        GEO.setGoogle3DVisible(!anyActive);
      }
    }
    if (viewer) viewer.scene.requestRender();
  }

  function setBlendMode(mode) {
    _blendMode = (mode === 'solo') ? 'solo' : 'cutin';
    _syncGoogleTilesVisibility();
    _updatePanelUI();
    _toast(_blendMode === 'cutin' ? 'Seamless 3D Cut-In active (Google 3D kept around scan)' : 'Solo Scan mode (surrounding Google 3D hidden)', 'info');
  }

  function toggleHideGoogleBase(flag) {
    setBlendMode(flag ? 'solo' : 'cutin');
  }

  async function onViewerReady() {
    // Seamlessly auto-load default campus cut-in scans in the background without jarring camera jumps
    for (const scan of _scans) {
      if (scan.autoLoad && parseTilesetSource(scan.source)) {
        try {
          await loadScan(scan.id, { silent: true, flyTo: false });
        } catch (err) {
          console.warn('[TWIN_LAYERS] Auto-load scan skipped:', scan.id, err.message);
        }
      }
    }
  }

  function toggleScanForSite(siteId) {
    const match = _scans.find(s => s.siteId === siteId);
    if (!match) return false;
    toggleScan(match.id);
    return _loadedTilesets.has(match.id);
  }

  function ensureSiteScanLoaded(siteId) {
    const match = _scans.find(s => s.siteId === siteId && parseTilesetSource(s.source));
    if (!match || _loadedTilesets.has(match.id)) return;
    loadScan(match.id, { silent: true, flyTo: false });
  }

  async function toggleScan(scanId) {
    if (_loadedTilesets.has(scanId)) {
      unloadScan(scanId);
      return false;
    }
    return await loadScan(scanId, { silent: false, flyTo: true, autoClose: true });
  }

  async function loadScan(scanId, opts = {}) {
    const { silent = false, flyTo = true, autoClose = false } = opts;
    const scan = _scans.find(s => s.id === scanId);
    if (!scan) return false;
    const parsed = parseTilesetSource(scan.source);
    if (!parsed) {
      if (!silent) _toast(`Attach a Cesium ion Asset ID or 3D Tiles URL for "${scan.name}" first`, 'warn');
      return false;
    }
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') {
      if (!silent) _toast('Switch to 3D Cesium view to stream 3D Tiles scans', 'warn');
      return false;
    }
    if (_loadedTilesets.has(scanId)) {
      if (flyTo) flyToScan(scanId);
      return true;
    }

    try {
      if (!silent) _toast(`Streaming 3D Tiles: ${scan.name}...`, 'info');
      const resource = parsed.kind === 'ion'
        ? await Cesium.IonResource.fromAssetId(parsed.assetId)
        : parsed.url;
      const tileset = await Cesium.Cesium3DTileset.fromUrl(resource, {
        maximumScreenSpaceError: 5
      });
      viewer.scene.primitives.add(tileset);
      _loadedTilesets.set(scanId, { tileset });
      if (scan.heightOffsetM) _applyHeightOffset(tileset, scan.heightOffsetM);
      _syncGoogleTilesVisibility();
      if (flyTo) {
        try {
          await viewer.flyTo(tileset, { duration: 1.8 });
        } catch (_) {
          flyToCoords(scan.lat, scan.lng, 220);
        }
      }
      viewer.scene.requestRender();
      _updatePanelUI();
      if (!silent) {
        _toast(`Seamless 3D Cut-In Active: ${scan.name}`, 'success');
        if (autoClose) setTimeout(() => closePanel(), 350);
      }
      return true;
    } catch (err) {
      console.error('[TWIN_LAYERS] Failed to load 3D Tiles:', err);
      if (!silent) _toast(`Could not load "${scan.name}": ${err.message}`, 'error');
      return false;
    }
  }

  function unloadScan(scanId) {
    const entry = _loadedTilesets.get(scanId);
    const viewer = _getViewer();
    if (entry?.tileset && viewer) {
      try { viewer.scene.primitives.remove(entry.tileset); } catch (_) {}
    }
    _loadedTilesets.delete(scanId);
    _syncGoogleTilesVisibility();
    if (viewer) viewer.scene.requestRender();
    _updatePanelUI();
  }

  function flyToScan(scanId) {
    const scan = _scans.find(s => s.id === scanId);
    if (!scan) return;
    const loaded = _loadedTilesets.get(scanId);
    const viewer = _getViewer();
    if (loaded?.tileset && viewer) {
      viewer.flyTo(loaded.tileset, { duration: 1.6 });
      return;
    }
    flyToCoords(scan.lat, scan.lng, scan.id.includes('rttl') ? 320 : 420);
  }

  function flyToCoords(lat, lng, heightM = 350) {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(lng, lat - 0.0022, heightM),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-36), roll: 0 },
      duration: 1.8
    });
  }

  /* ── Live IoT Environmental Telemetry (MQTT / JSON Bridge Ready) ── */
  function toggleIotLayer() {
    _iotVisible = !_iotVisible;
    if (_iotVisible) {
      _renderIotEntities();
      _startIotPolling();
      _toast(`Live IoT Twin enabled (${IOT_STATIONS.length} campus & farm sensor stations)`, 'success');
    } else {
      _clearIotEntities();
      _stopIotPolling();
      _toast('Live IoT sensor overlay hidden', 'info');
    }
    _updatePanelUI();
    return _iotVisible;
  }

  function setIotEndpoint(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (url && !/^https?:\/\/.+/i.test(url)) {
      _toast('Enter a valid https:// JSON/MQTT-bridge telemetry endpoint URL (or leave blank for Demo Stream)', 'warn');
      return false;
    }
    _iotEndpoint = url;
    _iotMode = url ? 'live' : 'demo';
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_IOT_URL, url);
    } catch (_) {}
    _toast(url ? 'Connected Live MQTT/JSON Telemetry Bridge' : 'Switched to Live Campus Demo Telemetry Stream', 'success');
    if (_iotVisible) _tickTelemetry();
    _updatePanelUI();
    return true;
  }

  function _renderIotEntities() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return;
    _clearIotEntities();

    IOT_STATIONS.forEach(st => {
      const mastH = 8;
      const eMast = viewer.entities.add({
        id: `iot_mast_${st.id}`,
        name: st.name,
        properties: { twinIot: true, stationId: st.id },
        position: Cesium.Cartesian3.fromDegrees(st.lng, st.lat, st.elevM + mastH / 2),
        cylinder: {
          length: mastH,
          topRadius: 0.25,
          bottomRadius: 0.4,
          material: Cesium.Color.fromCssColorString('#06B6D4').withAlpha(0.9)
        }
      });
      const m0 = st.metrics[0];
      const eBeacon = viewer.entities.add({
        id: `iot_beacon_${st.id}`,
        name: st.name,
        properties: { twinIot: true, stationId: st.id },
        position: Cesium.Cartesian3.fromDegrees(st.lng, st.lat, st.elevM + mastH + 1.5),
        ellipsoid: {
          radii: new Cesium.Cartesian3(1.6, 1.6, 1.6),
          material: Cesium.Color.fromCssColorString('#22D3EE').withAlpha(0.95),
          outline: true,
          outlineColor: Cesium.Color.fromCssColorString('#FDB927')
        },
        label: {
          text: `${st.name.split('—')[0].trim()}\n${m0.label}: ${m0.value} ${m0.unit}`,
          font: '700 11px Inter, sans-serif',
          fillColor: Cesium.Color.fromCssColorString('#CFFAFE'),
          outlineColor: Cesium.Color.fromCssColorString('#04152D'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          pixelOffset: new Cesium.Cartesian2(0, -14),
          disableDepthTestDistance: Number.POSITIVE_INFINITY
        }
      });
      _iotEntities.push(eMast, eBeacon);
    });
    viewer.scene.requestRender();
  }

  function _clearIotEntities() {
    const viewer = _getViewer();
    if (viewer) {
      _iotEntities.forEach(e => { try { viewer.entities.remove(e); } catch (_) {} });
      viewer.scene.requestRender();
    }
    _iotEntities = [];
  }

  function _startIotPolling() {
    _stopIotPolling();
    _iotTimer = setInterval(() => { _tickTelemetry(); }, 5000);
  }

  function _stopIotPolling() {
    if (_iotTimer) { clearInterval(_iotTimer); _iotTimer = null; }
  }

  async function _tickTelemetry() {
    if (_iotEndpoint) {
      try {
        const resp = await fetch(_iotEndpoint, { signal: AbortSignal.timeout(4500) });
        if (resp.ok) {
          const payload = await resp.json();
          const map = payload.stations || payload;
          IOT_STATIONS.forEach(st => {
            const live = map[st.id];
            if (live && typeof live === 'object') {
              st.metrics.forEach(m => {
                if (typeof live[m.key] === 'number') m.value = Number(live[m.key].toFixed(2));
              });
              st.history.push(st.metrics[0].value);
              if (st.history.length > 10) st.history.shift();
            }
          });
          _iotMode = 'live';
          _refreshIotLabels();
          if (_panelOpen && _activeTab === 'iot') _updatePanelUI();
          return;
        }
      } catch (err) {
        console.warn('[TWIN_LAYERS] Live IoT fetch fallback to demo:', err.message);
      }
    }

    // Realistic bounded environmental drift (Demo Stream)
    IOT_STATIONS.forEach(st => {
      st.metrics.forEach(m => {
        const delta = (Math.random() - 0.5) * 2 * m.step;
        const next = Math.max(m.min, Math.min(m.max, m.value + delta));
        m.value = Number(next.toFixed(m.step < 0.05 ? 2 : 1));
      });
      st.history.push(st.metrics[0].value);
      if (st.history.length > 10) st.history.shift();
    });
    _refreshIotLabels();
    if (_panelOpen && _activeTab === 'iot') _updatePanelUI();
  }

  function _refreshIotLabels() {
    const viewer = _getViewer();
    if (!viewer || !_iotVisible) return;
    IOT_STATIONS.forEach(st => {
      const ent = viewer.entities.getById(`iot_beacon_${st.id}`);
      if (ent?.label) {
        const m0 = st.metrics[0];
        ent.label.text = `${st.name.split('—')[0].trim()}\n${m0.label}: ${m0.value} ${m0.unit}`;
      }
    });
    viewer.scene.requestRender();
  }

  function inspectIotEntity(entity) {
    const sid = entity?.properties?.stationId?.getValue?.() || entity?.properties?.stationId;
    if (!sid) return;
    _selectedStationId = sid;
    _activeTab = 'iot';
    if (!_panelOpen) openPanel();
    else _updatePanelUI();
  }

  function flyToStation(stationId) {
    const st = IOT_STATIONS.find(s => s.id === stationId);
    if (!st) return;
    _selectedStationId = st.id;
    if (!_iotVisible) toggleIotLayer();
    flyToCoords(st.lat, st.lng, st.elevM + 115);
    _updatePanelUI();
  }

  function buildSparklineSVG(values) {
    if (!values || values.length < 2) return '';
    const w = 88, h = 24, pad = 2;
    const min = Math.min(...values), max = Math.max(...values);
    const range = (max - min) || 1;
    const pts = values.map((v, i) => {
      const x = pad + (i / (values.length - 1)) * (w - pad * 2);
      const y = h - pad - ((v - min) / range) * (h - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="twin-spark" aria-hidden="true"><polyline fill="none" stroke="#22D3EE" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
  }

  /* ── Panel Lifecycle & Rendering ── */
  function _ensurePanel() {
    let p = document.getElementById('twinHubPanel');
    if (p) return p;
    const host = document.getElementById('canvasMain') || document.getElementById('three-canvas') || document.body;
    p = document.createElement('aside');
    p.id = 'twinHubPanel';
    p.className = 'twin3d-panel twin-hub-panel';
    p.setAttribute('aria-label', 'Digital Twin Layers, Scans & Live IoT Hub');
    p.style.display = 'none';
    host.appendChild(p);
    return p;
  }

  function openPanel(tab) {
    if (tab) _activeTab = tab;
    // Close Build 3D panel if open on same left edge so they never stack
    if (window.TWIN_3D && typeof window.TWIN_3D.closePanel === 'function') window.TWIN_3D.closePanel();
    _panelOpen = true;
    const p = _ensurePanel();
    p.style.display = 'flex';
    _updatePanelUI();
  }

  function closePanel() {
    _panelOpen = false;
    const p = document.getElementById('twinHubPanel');
    if (p) p.style.display = 'none';
  }

  function togglePanel() {
    if (_panelOpen) closePanel();
    else openPanel();
  }

  function setTab(tab) {
    _activeTab = tab;
    _updatePanelUI();
  }

  function submitScanSlot(scanId) {
    const inp = document.getElementById(`twinSlotInput_${scanId}`);
    if (!inp) return;
    if (setScanSource(scanId, inp.value)) {
      if (inp.value.trim()) loadScan(scanId);
    }
  }

  function submitCustomScanForm() {
    const name = document.getElementById('twinCustomName')?.value || '';
    const src = document.getElementById('twinCustomSource')?.value || '';
    const loc = document.getElementById('twinCustomLoc')?.value || '';
    const scan = addCustomScan({ name, location: loc, source: src });
    if (scan) loadScan(scan.id);
  }

  function submitIotEndpointForm() {
    const inp = document.getElementById('twinIotUrlInput');
    if (inp) setIotEndpoint(inp.value);
  }

  function _renderScansTab() {
    const cards = _scans.map(s => {
      const isLoaded = _loadedTilesets.has(s.id);
      const hasSrc = !!parseTilesetSource(s.source);
      const badgeCls = isLoaded ? 'live' : (hasSrc ? 'ready' : 'slot');
      const badgeTxt = isLoaded ? 'STREAMING' : (hasSrc ? 'READY' : 'DRONE2MAP SLOT');
      return `
        <div class="twin-hub-card">
          <div class="twin-hub-card-top">
            <div>
              <div class="twin-hub-card-title">${_esc(s.name)}</div>
              <div class="twin-hub-card-meta">${_esc(s.location)} · ${_esc(s.date)}</div>
              <div class="twin-hub-card-sub">${_esc(s.captureInfo)}</div>
            </div>
            <span class="twin-status-pill ${badgeCls}">${badgeTxt}</span>
          </div>
          ${hasSrc ? `
            <div class="twin-hub-card-actions">
              <button type="button" class="twin3d-btn-primary" onclick="TWIN_LAYERS.toggleScan('${_esc(s.id)}')">
                <span class="material-symbols-outlined" aria-hidden="true">${isLoaded ? 'visibility_off' : 'layers'}</span>
                ${isLoaded ? 'Hide Scan' : 'Stream 3D Tiles'}
              </button>
              <button type="button" class="twin3d-btn-secondary" onclick="TWIN_LAYERS.flyToScan('${_esc(s.id)}')">
                <span class="material-symbols-outlined" aria-hidden="true">near_me</span> Fly To
              </button>
              ${!s.builtIn ? `<button type="button" class="twin3d-btn-ghost" onclick="TWIN_LAYERS.removeCustomScan('${_esc(s.id)}')" aria-label="Remove scan">&times;</button>` : ''}
            </div>
            ${isLoaded ? `
              <div class="twin-height-row">
                <label for="twinSlider_${_esc(s.id)}">Vertical Terrain Snap</label>
                <input id="twinSlider_${_esc(s.id)}" type="range" min="-30" max="30" step="0.5" value="${s.heightOffsetM || 0}" oninput="TWIN_LAYERS.setScanHeightOffset('${_esc(s.id)}', this.value)">
                <span id="twinScanH_${_esc(s.id)}">${s.heightOffsetM > 0 ? '+' : ''}${s.heightOffsetM || 0} m</span>
              </div>` : ''}
          ` : `
            <div class="twin-slot-form">
              <input id="twinSlotInput_${_esc(s.id)}" class="twin-hub-input" type="text" placeholder="Paste Cesium ion ID or https://.../tileset.json" aria-label="3D Tiles source for ${_esc(s.name)}">
              <button type="button" class="twin3d-btn-gold" onclick="TWIN_LAYERS.submitScanSlot('${_esc(s.id)}')">Attach &amp; Load</button>
            </div>
          `}
        </div>`;
    }).join('');

    return `
      <div class="twin-blend-bar" role="group" aria-label="3D Scan Blend Mode">
        <button type="button" class="twin3d-scale-btn ${_blendMode === 'cutin' ? 'active' : ''}" onclick="TWIN_LAYERS.setBlendMode('cutin')">Seamless 3D Cut-In</button>
        <button type="button" class="twin3d-scale-btn ${_blendMode === 'solo' ? 'active' : ''}" onclick="TWIN_LAYERS.setBlendMode('solo')">Solo Scan Only</button>
      </div>
      <div class="twin-hub-list">${cards}</div>
      <details class="twin-add-details">
        <summary>+ Register Custom Drone2Map / Emlid 3D Tiles Scan</summary>
        <div class="twin-add-grid">
          <input id="twinCustomName" class="twin-hub-input" type="text" placeholder="Scan Name (e.g. Muddy Creek Emlid Scan)">
          <input id="twinCustomLoc" class="twin-hub-input" type="text" placeholder="Location (e.g. NC A&T North Corridor)">
          <input id="twinCustomSource" class="twin-hub-input" type="text" placeholder="Cesium ion Asset ID or https://.../tileset.json">
          <button type="button" class="twin3d-btn-primary" onclick="TWIN_LAYERS.submitCustomScanForm()">Add &amp; Stream 3D Tiles</button>
        </div>
      </details>`;
  }

  function _renderIotTab() {
    const stationsHtml = IOT_STATIONS.map(st => {
      const sel = _selectedStationId === st.id ? 'selected' : '';
      return `
        <div class="twin-hub-card twin-iot-card ${sel}">
          <div class="twin-hub-card-top">
            <div>
              <div class="twin-hub-card-title">${_esc(st.name)}</div>
              <div class="twin-hub-card-meta">${_esc(st.protocol)} · SITES v2 S10.1</div>
            </div>
            ${buildSparklineSVG(st.history)}
          </div>
          <div class="twin-iot-metrics">
            ${st.metrics.map(m => `<div><span>${_esc(m.label)}</span><strong>${m.value} ${_esc(m.unit)}</strong></div>`).join('')}
          </div>
          <div class="twin-hub-card-actions">
            <button type="button" class="twin3d-btn-secondary" onclick="TWIN_LAYERS.flyToStation('${_esc(st.id)}')">
              <span class="material-symbols-outlined" aria-hidden="true">sensors</span> Fly To 3D Node
            </button>
          </div>
        </div>`;
    }).join('');

    return `
      <div class="twin-iot-bar">
        <button type="button" class="${_iotVisible ? 'twin3d-btn-gold' : 'twin3d-btn-primary'}" onclick="TWIN_LAYERS.toggleIotLayer()">
          <span class="material-symbols-outlined" aria-hidden="true">sensors</span>
          ${_iotVisible ? 'Hide 3D IoT Masts' : 'Show Live IoT Masts on 3D Globe'}
        </button>
        <span class="twin-status-pill ${_iotMode === 'live' ? 'live' : 'ready'}">${_iotMode === 'live' ? 'MQTT LIVE' : 'DEMO STREAM'}</span>
      </div>
      <div class="twin-hub-list">${stationsHtml}</div>
      <details class="twin-add-details">
        <summary>Connect Real MQTT / Firebase Telemetry JSON Bridge</summary>
        <div class="twin-add-grid">
          <input id="twinIotUrlInput" class="twin-hub-input" type="url" value="${_esc(_iotEndpoint)}" placeholder="https://your-broker-bridge.netlify.app/telemetry.json">
          <button type="button" class="twin3d-btn-secondary" onclick="TWIN_LAYERS.submitIotEndpointForm()">Save Telemetry Bridge</button>
        </div>
      </details>`;
  }

  function _renderSitesTab() {
    const sites = (typeof SITE_CONFIGS !== 'undefined') ? Object.values(SITE_CONFIGS).filter(s => s.lat && s.lng) : [];
    const siteBtns = sites.map(s => `
      <button type="button" class="twin-site-jump" onclick="GEO.focusSite('${_esc(s.id)}');TWIN_LAYERS.closePanel()">
        <div>
          <strong>${_esc(s.shortName || s.name)}</strong>
          <span>${_esc(s.tagLabel || s.college || '')}</span>
        </div>
        <span class="material-symbols-outlined" aria-hidden="true">flight_takeoff</span>
      </button>`).join('');

    return `
      <div class="twin-gis-shortcuts">
        <div class="twin-section-lbl">Semantic 3D GIS Overlays (NC &amp; VA Open Feeds)</div>
        <div class="twin-gis-grid">
          <button type="button" class="twin3d-btn-secondary" onclick="window.GEO_LAYERS && GEO_LAYERS.toggle('buildings')">
            <span class="material-symbols-outlined" aria-hidden="true">apartment</span> 3D Buildings
          </button>
          <button type="button" class="twin3d-btn-secondary" onclick="window.GEO_LAYERS && GEO_LAYERS.toggle('parcels')">
            <span class="material-symbols-outlined" aria-hidden="true">texture</span> Parcels (NC/VA)
          </button>
          <button type="button" class="twin3d-btn-secondary" onclick="window.GEO_LAYERS && GEO_LAYERS.toggle('contours')">
            <span class="material-symbols-outlined" aria-hidden="true">terrain</span> Contours
          </button>
          <button type="button" class="twin3d-btn-secondary" onclick="window.GEO_LAYERS && GEO_LAYERS.toggle('hydrology')">
            <span class="material-symbols-outlined" aria-hidden="true">waves</span> Streams &amp; Water
          </button>
        </div>
      </div>
      <div class="twin-section-lbl">Campus &amp; Regional Digital Twin Sites</div>
      <div class="twin-hub-list">${siteBtns}</div>`;
  }

  function _updatePanelUI() {
    const p = document.getElementById('twinHubPanel');
    if (!p || !_panelOpen) return;

    const bodyHtml = _activeTab === 'iot'
      ? _renderIotTab()
      : (_activeTab === 'sites' ? _renderSitesTab() : _renderScansTab());

    p.innerHTML = `
      <div class="twin3d-header">
        <div class="twin3d-title-wrap">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
          <div>
            <div class="twin3d-title">Living Digital Twin Hub</div>
            <div class="twin3d-sub">3D Reality Scans · Semantic GIS · Live IoT</div>
          </div>
        </div>
        <button type="button" class="twin3d-close" onclick="TWIN_LAYERS.closePanel()" aria-label="Close Digital Twin Hub">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="twin-hub-tabs" role="tablist" aria-label="Digital Twin Hub Sections">
        <button type="button" role="tab" aria-selected="${_activeTab === 'scans'}" class="twin-hub-tab ${_activeTab === 'scans' ? 'active' : ''}" onclick="TWIN_LAYERS.setTab('scans')">3D Scans (${_scans.length})</button>
        <button type="button" role="tab" aria-selected="${_activeTab === 'iot'}" class="twin-hub-tab ${_activeTab === 'iot' ? 'active' : ''}" onclick="TWIN_LAYERS.setTab('iot')">Live IoT (${IOT_STATIONS.length})</button>
        <button type="button" role="tab" aria-selected="${_activeTab === 'sites'}" class="twin-hub-tab ${_activeTab === 'sites' ? 'active' : ''}" onclick="TWIN_LAYERS.setTab('sites')">Sites &amp; GIS</button>
      </div>
      <div class="twin3d-body">${bodyHtml}</div>
    `;
  }

  return {
    togglePanel, openPanel, closePanel, setTab,
    parseTilesetSource, setScanSource, addCustomScan, removeCustomScan,
    loadScan, unloadScan, toggleScan, flyToScan, setScanHeightOffset,
    setBlendMode, toggleHideGoogleBase, onViewerReady, toggleScanForSite, ensureSiteScanLoaded, submitScanSlot, submitCustomScanForm,
    toggleIotLayer, setIotEndpoint, submitIotEndpointForm,
    inspectIotEntity, flyToStation, buildSparklineSVG,
    get scans() { return _scans; },
    get stations() { return IOT_STATIONS; },
    get iotVisible() { return _iotVisible; },
    get blendMode() { return _blendMode; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = window.TWIN_LAYERS;
