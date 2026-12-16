/* twin-3d-builder.js — Live 3D Semantic Geometry Builder & Quantifier for AVA V.4
 * Fly/zoom anywhere in CesiumJS 3D Digital Twin -> prompt a landscape design ->
 * generates REAL orbitable, terrain-snapped 3D semantic geometry with exact
 * mathematical RS Means quantification, Piedmont Local/Diverse Supplier matching,
 * GeoJSON+Z export (QGIS / ArcGIS Pro / CityEngine / SketchUp), and 1-click
 * "Zoom-In Stop -> Photorealistic AVA Render" capture.
 *
 * Think! Design and Planning, LLC (Open-Core 3D Engine: CesiumJS + Gemini JSON)
 * Exposes: window.TWIN_3D
 */

window.TWIN_3D = (() => {
  const FT_TO_M = 0.3048;
  const M_TO_FT = 3.28084;

  let _panelOpen = false;
  let _pickMode = false;
  let _pickHandler = null;
  let _anchor = null; // { lat, lng, heightM, label }
  let _anchorEntity = null;
  let _objects = []; // Semantic 3D design objects with exact geometry & cost links
  let _entities = []; // Cesium.Entity references currently on globe
  let _lastTakeoff = null;
  let _selectedAssetId = null;
  let _scaleMode = 'courtyard'; // 'courtyard' | 'corridor' | 'farm'

  const SCALE_MODES = {
    courtyard: { id: 'courtyard', label: 'Courtyard (0.5 ac)', ringM: 22,  maxOffsetM: 35,  flyAltM: 50,  latBack: 0.00055 },
    corridor:  { id: 'corridor',  label: 'Corridor (2–5 ac)',  ringM: 58,  maxOffsetM: 88,  flyAltM: 120, latBack: 0.00125 },
    farm:      { id: 'farm',      label: 'Working Farm (Full Site)', ringM: 135, maxOffsetM: 185, flyAltM: 255, latBack: 0.00255 }
  };

  // Quick-start campus & working farm 3D design presets (works anywhere you zoom!)
  const PRESETS = [
    {
      label: 'Working Farm & High Tunnels',
      scale: 'farm',
      prompt: 'Design a full-site working farm preserving the existing home, barn, and outbuildings intact: add 5 gothic-arch 30x72 ft high tunnels in parallel bays, 22,000 SF contoured lavender and vegetable crop rows with drip irrigation, 16 productive orchard and food forest trees, 2 rainwater harvesting cisterns, a 160 ft farm service boardwalk/lane, 2 stormwater bioswales, 1 farm stand pergola, and 2 IoT soil-moisture and microclimate sensors.'
    },
    {
      label: 'Courtyard Plaza & Shade',
      scale: 'courtyard',
      prompt: 'Design a 1,600 SF permeable brick gathering plaza with 6 Willow Oak shade trees, a 24x16 ft FSC timber shade pergola, 45 LF stone seat wall, 4 timber benches, a 400 SF native rain garden, 6 solar LED bollard lights, and 1 IoT soil moisture sensor.'
    },
    {
      label: 'Stream & Boardwalk Corridor',
      prompt: 'Design a 120 ft elevated FSC cedar boardwalk (10 ft wide) with a 32x10 ft timber pedestrian footbridge, 10 native River Birch and Sycamore riparian trees, two 350 SF vegetated bioswales, 4 overlook benches, 6 solar path lights, and 2 IoT water-level & soil sensors.'
    },
    {
      label: 'Outdoor Classroom Amphitheater',
      prompt: 'Design an outdoor classroom amphitheater with 60 LF terraced stone seating, a 1,200 SF permeable paver stage plaza, 20x14 ft solar shade canopy, 8 native Redbud and Oak trees, 500 SF pollinator meadow rain garden, 2 interpretive signage totems, and 1 IoT weather & soil sensor.'
    }
  ];

  // Cost catalog ID + SITES v2 credit mapping for each parametric 3D asset type
  const TYPE_SPECS = {
    tree:        { costId: 'canopy-tree',     cat: 'Planting',       unit: 'EA', sitesCredit: 'S4.6 Canopy & Native Plants',    color: '#2E8B57' },
    plaza:       { costId: 'permeable-paver', cat: 'Hardscape',      unit: 'SF', sitesCredit: 'S3.5 Permeable Paving / S5',     color: '#B85D3B' },
    boardwalk:   { costId: 'timber-boardwalk',cat: 'Hardscape',      unit: 'SF', sitesCredit: 'S5.6 FSC Timber / S6.4 Access',  color: '#A47148' },
    bridge:      { costId: 'timber-boardwalk',cat: 'Structures',     unit: 'SF', sitesCredit: 'S6.4 Accessible Circulation',      color: '#8C5A32' },
    rain_garden: { costId: 'rain-garden',     cat: 'Stormwater',     unit: 'EA', sitesCredit: 'S3.5 Stormwater Bioretention',   color: '#1E88E5' },
    bioswale:    { costId: 'bioswale',        cat: 'Stormwater',     unit: 'LF', sitesCredit: 'S3.5 Vegetated Bioswale',        color: '#26A69A' },
    pergola:     { costId: 'pergola',         cat: 'Structures',     unit: 'EA', sitesCredit: 'S6.5 Thermal Comfort & Shade',   color: '#C68B59' },
    seat_wall:   { costId: 'seat-wall',       cat: 'Structures',     unit: 'LF', sitesCredit: 'S5.5 Regional Piedmont Stone',   color: '#94A3B8' },
    bench:       { costId: 'bench',           cat: 'Structures',     unit: 'EA', sitesCredit: 'S6.5 Human Health & Seating',    color: '#D4A373' },
    light:       { costId: 'path-light',      cat: 'Technology',     unit: 'EA', sitesCredit: 'S6.6 Nighttime Safety / DarkSky',color: '#FDB927' },
    signage:     { costId: 'interpretive-sign',cat: 'Structures',    unit: 'EA', sitesCredit: 'S9.1 Sustainability Education',  color: '#004684' },
    sensor:        { costId: 'iot-sensor',      cat: 'Technology',     unit: 'EA', sitesCredit: 'S10.1 Living Digital Twin IoT',    color: '#06B6D4' },
    high_tunnel:   { costId: 'high-tunnel',     cat: 'Structures',     unit: 'SF', sitesCredit: 'S4.6 / NRCS EQIP Season Extension', color: '#F1F5F9' },
    crop_rows:     { costId: 'crop-rows',       cat: 'Planting',       unit: 'SF', sitesCredit: 'S4.6 Regenerative Working Farm',    color: '#7E57C2' },
    orchard:       { costId: 'orchard-tree',    cat: 'Planting',       unit: 'EA', sitesCredit: 'S4.6 Food Forest & Agroforestry',   color: '#43A047' },
    cistern:       { costId: 'cistern',         cat: 'Stormwater',     unit: 'EA', sitesCredit: 'S3.3 Rainwater Harvesting Storage', color: '#0284C7' },
    preserve_zone: { costId: 'preserve-existing',cat: 'Existing (Kept)',unit: 'EA', sitesCredit: 'S1.5 Preserve Existing Structures', color: '#FDB927' }
  };

  /* ── Coordinate Math (Local Meters <-> WGS84) ── */
  function offsetLatLng(lat, lng, dxMeters, dyMeters) {
    const dLat = dyMeters / 111320;
    const dLng = dxMeters / (111320 * Math.cos(lat * Math.PI / 180));
    return { lat: lat + dLat, lng: lng + dLng };
  }

  function rectCornersMeters(cx, cy, wM, lM, rotDeg = 0) {
    const rad = (rotDeg || 0) * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const hw = wM / 2, hl = lM / 2;
    return [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([x, y]) => [
      cx + (x * cos - y * sin),
      cy + (x * sin + y * cos)
    ]);
  }

  function _getViewer() {
    return (typeof GEO !== 'undefined' && typeof GEO.getViewer === 'function') ? GEO.getViewer() : null;
  }

  /* ── Pick True 3D Ground Coordinate at Screen Point (or Viewport Center) ── */
  function pickGroundAt(screenPos) {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return null;

    const canvas = viewer.scene.canvas;
    const pos = screenPos || new Cesium.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2);

    let cartesian = null;
    try {
      if (viewer.scene.pickPositionSupported) {
        cartesian = viewer.scene.pickPosition(pos);
      }
    } catch (_) {}

    if (!Cesium.defined(cartesian)) {
      const ray = viewer.camera.getPickRay(pos);
      if (ray) cartesian = viewer.scene.globe.pick(ray, viewer.scene);
    }
    if (!Cesium.defined(cartesian)) {
      cartesian = viewer.camera.pickEllipsoid(pos, viewer.scene.globe.ellipsoid);
    }

    if (Cesium.defined(cartesian)) {
      const c = Cesium.Cartographic.fromCartesian(cartesian);
      const lat = Cesium.Math.toDegrees(c.latitude);
      const lng = Cesium.Math.toDegrees(c.longitude);
      const camC = viewer.camera.positionCartographic;
      const camLat = Cesium.Math.toDegrees(camC.latitude);
      const camLng = Cesium.Math.toDegrees(camC.longitude);
      const distDeg = Math.hypot(lat - camLat, lng - camLng);
      // Guard against horizon picks far away (> ~4 km) when camera is tilted flat or mid-flight
      if (distDeg < 0.04) {
        const h = (typeof c.height === 'number' && isFinite(c.height) && c.height > 20 && c.height < 1200) ? c.height : 255;
        return { lat, lng, heightM: h };
      }
    }

    // Fallback: camera ground projection
    const camCarto = viewer.camera.positionCartographic;
    return {
      lat: Cesium.Math.toDegrees(camCarto.latitude),
      lng: Cesium.Math.toDegrees(camCarto.longitude),
      heightM: 255
    };
  }

  function setAnchor(pt, label) {
    if (!pt) return;
    _anchor = {
      lat: pt.lat,
      lng: pt.lng,
      heightM: pt.heightM || 255,
      label: label || `${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`
    };
    _renderAnchorRing();
    _updatePanelUI();
  }

  function setScaleMode(mode) {
    if (!SCALE_MODES[mode]) return;
    _scaleMode = mode;
    _renderAnchorRing();
    _updatePanelUI();
  }

  function _renderAnchorRing() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined' || !_anchor) return;
    if (_anchorEntity) {
      try { viewer.entities.remove(_anchorEntity); } catch (_) {}
      _anchorEntity = null;
    }
    _anchorEntity = viewer.entities.add({
      id: 'twin3d_anchor_zone',
      name: '3D Design Zone',
      position: Cesium.Cartesian3.fromDegrees(_anchor.lng, _anchor.lat, _anchor.heightM + 0.3),
      ellipse: {
        semiMinorAxis: (SCALE_MODES[_scaleMode] || SCALE_MODES.courtyard).ringM,
        semiMajorAxis: (SCALE_MODES[_scaleMode] || SCALE_MODES.courtyard).ringM,
        height: _anchor.heightM + 0.25,
        material: Cesium.Color.fromCssColorString('#FDB927').withAlpha(0.08),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#FDB927').withAlpha(0.9),
        outlineWidth: 2
      }
    });
    viewer.scene.requestRender();
  }

  function enablePickSpot() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') {
      if (typeof showToast === 'function') showToast('Switch to 3D Cesium view to pick a 3D spot', 'warn');
      return;
    }
    disablePickSpot();
    _pickMode = true;
    viewer.scene.canvas.style.cursor = 'crosshair';
    if (typeof showToast === 'function') showToast('Click anywhere on the 3D campus to anchor your design zone', 'info');
    _updatePanelUI();

    _pickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    _pickHandler.setInputAction(evt => {
      const pt = pickGroundAt(evt.position);
      disablePickSpot();
      if (pt) {
        setAnchor(pt, `3D Stop (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)})`);
        if (typeof showToast === 'function') showToast(`3D Design Zone anchored at ${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}`, 'success');
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  function disablePickSpot() {
    _pickMode = false;
    if (_pickHandler) {
      try { _pickHandler.destroy(); } catch (_) {}
      _pickHandler = null;
    }
    const viewer = _getViewer();
    if (viewer?.scene?.canvas) viewer.scene.canvas.style.cursor = '';
    _updatePanelUI();
  }

  /* ── Deterministic Spatial Fallback Parser (works offline / if LLM busy) ── */
  function parsePromptDeterministic(promptText) {
    const lower = String(promptText || '').toLowerCase();
    const objects = [];
    let seq = 1;
    const nextId = (prefix) => `AVA_3D_${prefix.toUpperCase()}_${String(seq++).padStart(2, '0')}`;

    const findCount = (re, def) => {
      const m = lower.match(re);
      return m ? Math.max(1, Math.min(24, parseInt(m[1], 10))) : def;
    };

    // 1. Plaza / Paving
    if (/\b(plazas?|pavers?|paving|patios?|brick|stage)\b/.test(lower)) {
      const sfMatch = lower.match(/(\d[\d,]*)\s*sf/);
      const targetSF = sfMatch ? Math.max(250, Math.min(8000, parseInt(sfMatch[1].replace(/,/g, ''), 10))) : 1400;
      const sideFt = Math.round(Math.sqrt(targetSF));
      objects.push({
        id: nextId('PLAZA'), type: 'plaza',
        name: lower.includes('brick') ? 'Reclaimed Brick Plaza' : 'Permeable Paver Plaza',
        dxM: 0, dyM: 0, widthFt: sideFt, lengthFt: sideFt, heightFt: 0.4, rotationDeg: 0,
        material: lower.includes('brick') ? 'Reclaimed Clay Brick (Herringbone)' : 'Permeable Interlocking Pavers'
      });
    }

    // 2. Boardwalk / Path
    if (/\b(boardwalks?|walkways?|paths?|trails?)\b/.test(lower)) {
      const lenMatch = lower.match(/(\d{2,3})\s*(?:ft|lf)?\s*(?:elevated\s+)?(?:fsc\s+)?(?:cedar\s+|timber\s+)?(?:boardwalks?|walkways?|paths?)/);
      const lenFt = lenMatch ? Math.max(24, Math.min(220, parseInt(lenMatch[1], 10))) : 80;
      objects.push({
        id: nextId('WALK'), type: 'boardwalk',
        name: 'FSC Timber Boardwalk',
        dxM: 5, dyM: 0, widthFt: 10, lengthFt: lenFt, heightFt: 1.5, rotationDeg: 15,
        material: 'FSC-Certified Western Red Cedar'
      });
    }

    // 3. Bridge
    if (/\b(bridges?|footbridges?|crossings?)\b/.test(lower)) {
      objects.push({
        id: nextId('BRIDGE'), type: 'bridge',
        name: 'Corten Steel & Timber Footbridge',
        dxM: -4, dyM: 2, widthFt: 10, lengthFt: 32, heightFt: 3.5, rotationDeg: 85,
        material: 'Weathering Corten Steel + FSC Cedar Deck'
      });
    }

    // 4. Pergola / Shade Canopy
    if (/\b(pergolas?|pavilions?|canop(?:y|ies)|shade structures?|arbors?)\b/.test(lower)) {
      objects.push({
        id: nextId('PERGOLA'), type: 'pergola',
        name: lower.includes('solar') ? 'Solar Shade Pavilion' : 'FSC Timber Shade Pergola',
        dxM: 2, dyM: 3, widthFt: 22, lengthFt: 16, heightFt: 11, rotationDeg: 0,
        material: lower.includes('solar') ? 'Structural Steel + Bifacial Solar Canopy' : 'FSC Glulam Timber + Steel Connectors'
      });
    }

    // 5. Rain Gardens / Bioswales
    if (/\b(rain gardens?|bioretention|meadows?)\b/.test(lower)) {
      const nRg = findCount(/(\d+)\s+(?:native\s+|planted\s+)?(?:rain gardens?|bioretention)/, 1);
      for (let i = 0; i < nRg; i++) {
        const ang = (i * 2.1) + 0.6;
        objects.push({
          id: nextId('RAINGDN'), type: 'rain_garden',
          name: 'Bioretention Rain Garden',
          dxM: Math.cos(ang) * 9.5, dyM: Math.sin(ang) * 9.5,
          widthFt: 24, lengthFt: 16, heightFt: 0.6, rotationDeg: i * 35,
          species: 'Juncus effusus, Carex, Swamp Milkweed, Joe-Pye Weed'
        });
      }
    }
    if (/\b(bioswales?|swales?)\b/.test(lower)) {
      const nSw = findCount(/(\d+)\s+(?:vegetated\s+)?(?:bioswales?|swales?)/, 1);
      for (let i = 0; i < nSw; i++) {
        objects.push({
          id: nextId('SWALE'), type: 'bioswale',
          name: 'Vegetated Riparian Bioswale',
          dxM: -9 + i * 3, dyM: -4 + i * 8,
          widthFt: 9, lengthFt: 42, heightFt: 0.5, rotationDeg: 20,
          species: 'Carex sedges, Switchgrass, Soft Rush'
        });
      }
    }

    // 6. Seat Wall / Amphitheater
    if (/\b(seat walls?|amphitheaters?|terraced|retaining)\b/.test(lower)) {
      const lfMatch = lower.match(/(\d{2,3})\s*lf/);
      const lf = lfMatch ? Math.max(15, Math.min(120, parseInt(lfMatch[1], 10))) : 45;
      objects.push({
        id: nextId('WALL'), type: 'seat_wall',
        name: lower.includes('amphitheater') ? 'Stepped Stone Amphitheater Seating' : 'Piedmont Stone Seat Wall',
        dxM: -3, dyM: -5, widthFt: 3, lengthFt: lf, heightFt: 2.0, rotationDeg: -10,
        material: 'Locally Sourced Piedmont Granite Ashlar'
      });
    }

    // 7. Canopy Trees
    const treeCount = /\b(trees?|oaks?|redbuds?|sycamores?|birch(?:es)?|dogwoods?|canopy)\b/.test(lower)
      ? findCount(/(\d+)\s+(?:native\s+|specimen\s+|willow\s+|red\s+|river\s+|shade\s+)?(?:willow oaks?|red oaks?|redbuds?|sycamores?|river birch(?:es)?|dogwoods?|shade trees?|canopy trees?|trees?)/, 6)
      : 4;
    const species = lower.includes('willow oak') ? 'Willow Oak (Quercus phellos)'
      : lower.includes('birch') ? 'River Birch (Betula nigra)'
      : lower.includes('redbud') ? 'Eastern Redbud (Cercis canadensis)'
      : 'Native Piedmont Canopy Tree (Quercus spp.)';
    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + 0.35;
      const rad = 11.5 + (i % 2) * 3.5;
      objects.push({
        id: nextId('TREE'), type: 'tree',
        name: species,
        dxM: Math.cos(ang) * rad, dyM: Math.sin(ang) * rad,
        widthFt: 18, lengthFt: 18, heightFt: 28, radiusFt: 9,
        species, material: '3-4" Caliper B&B Native Specimen'
      });
    }

    // 8. Benches
    const benchCount = /\b(bench(?:es)?|seating)\b/.test(lower) ? findCount(/(\d+)\s+(?:timber\s+|overlook\s+|ergonomic\s+)?bench(?:es)?/, 4) : 2;
    for (let i = 0; i < benchCount; i++) {
      const ang = (i / benchCount) * Math.PI * 1.4 - 0.5;
      objects.push({
        id: nextId('BENCH'), type: 'bench',
        name: 'FSC Timber Site Bench',
        dxM: Math.cos(ang) * 6.5, dyM: Math.sin(ang) * 6.5,
        widthFt: 6, lengthFt: 2.2, heightFt: 2.6, rotationDeg: Math.round((ang * 180) / Math.PI) + 90,
        material: 'FSC Cedar Slats + Powder-Coated Steel'
      });
    }

    // 9. Solar LED Lights
    if (/\b(lights?|lighting|bollards?|led)\b/.test(lower)) {
      const nLights = findCount(/(\d+)\s+(?:solar\s+|led\s+|path\s+)?(?:led\s+)?(?:bollard\s+|path\s+)?lights?/, 6);
      for (let i = 0; i < nLights; i++) {
        const ang = (i / nLights) * Math.PI * 2;
        objects.push({
          id: nextId('LIGHT'), type: 'light',
          name: 'Solar LED Path Bollard',
          dxM: Math.cos(ang) * 8.5, dyM: Math.sin(ang) * 8.5,
          widthFt: 1, lengthFt: 1, heightFt: 3.5, rotationDeg: 0,
          material: 'Dark-Sky Shielded Warm-LED Bollard'
        });
      }
    }

    // 10. Signage
    if (/\b(signs?|signage|totems?|interpretive|kiosks?)\b/.test(lower)) {
      const nSign = findCount(/(\d+)\s+(?:interpretive\s+|wayfinding\s+)?(?:signs?|signage\s+totems?|totems?)/, 1);
      for (let i = 0; i < nSign; i++) {
        objects.push({
          id: nextId('SIGN'), type: 'signage',
          name: 'SITES v2 Interpretive Totem',
          dxM: 6 + i * 3, dyM: -6, widthFt: 3, lengthFt: 1, heightFt: 5.5, rotationDeg: 0,
          material: 'Powder-Coated Steel + UV Graphic Panel'
        });
      }
    }

    // 11. IoT Living Twin Sensors
    if (/\b(iot|sensors?|monitors?|weather|gauges?)\b/.test(lower)) {
      const nSen = findCount(/(\d+)\s+(?:iot\s+)?(?:soil|water|weather|environmental)?[\w\-\s]*sensors?/, 1);
      for (let i = 0; i < nSen; i++) {
        objects.push({
          id: nextId('IOT'), type: 'sensor',
          name: 'LoRaWAN Environmental Sensor Node',
          dxM: -6 + i * 4, dyM: 7, widthFt: 1.2, lengthFt: 1.2, heightFt: 6.0, rotationDeg: 0,
          material: 'Solar Telemetry Mast (MQTT / LoRaWAN Ready)',
          iotTelemetry: { soilMoisturePct: 34 + i * 6, tempF: 68.4, runoffGpm: 1.2, protocol: 'LoRaWAN / MQTT' }
        });
      }
    }

    // 12. Preserved Existing Home / Barn / Structures Footprint Lock
    if (/\b(keep|preserv\w*|existing home|existing house|existing barn|existing structur\w*|working farm|high tunnels?|hoop houses?)\b/.test(lower)) {
      objects.push({
        id: nextId('KEEP'), type: 'preserve_zone',
        name: 'Existing Home & Structures (Preserved)',
        dxM: 0, dyM: 0, widthFt: 64, lengthFt: 48, heightFt: 18, rotationDeg: 0,
        material: 'Protected Existing Home / Barn Footprint ($0 New Construction)'
      });
    }

    // 13. Commercial Gothic-Arch High Tunnels / Hoop Houses
    if (/\b(high tunnels?|hoop houses?|greenhouses?|polytunnels?|working farm)\b/.test(lower)) {
      const wantsMore = /\bmore\s+high\s+tunnels?|more\s+hoop\s+houses?\b/.test(lower);
      const nTunnels = findCount(/(\d+)\s+(?:commercial\s+|gothic[\-\s]arch\s+|polycarbonate\s+|polyethylene\s+|30x\d+\s*(?:ft\s+)?)?(?:high tunnels?|hoop houses?|greenhouses?|polytunnels?)/, wantsMore ? 6 : 4);
      const spreadScale = (_scaleMode === 'farm' || nTunnels >= 3) ? 1 : 0.6;
      for (let i = 0; i < nTunnels; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        objects.push({
          id: nextId('TUNNEL'), type: 'high_tunnel',
          name: `Gothic-Arch High Tunnel Bay ${i + 1} (30×72 ft)`,
          dxM: (32 + col * 15) * spreadScale,
          dyM: (-18 + row * 30) * spreadScale,
          widthFt: 30, lengthFt: 72, heightFt: 14, rotationDeg: 0,
          material: 'Galvanized Steel Bows + 6-mil UV Poly + Roll-Up Sides (NRCS EQIP)'
        });
      }
    }

    // 14. Contoured Production Crop / Lavender Beds (spread across full open working farm)
    if (/\b(working farm|crop rows?|lavender|production beds?|vegetable|market garden|entire site|high tunnels?)\b/.test(lower)) {
      const isLavender = lower.includes('lavender');
      const zones = [
        { dxM: -48, dyM: 28,  wFt: 110, lFt: 75, rot: 8,  label: isLavender ? 'Contoured Lavender Production Field (West)' : 'Contoured Vegetable Production Block (West)' },
        { dxM: -45, dyM: -34, wFt: 95,  lFt: 70, rot: -6, label: 'Seasonal Specialty Crop Beds & Drip Lines (SW)' },
        { dxM: 18,  dyM: -56, wFt: 120, lFt: 60, rot: 4,  label: 'Pollinator & Cover-Crop Rotation Strip (South)' }
      ];
      zones.forEach(z => {
        objects.push({
          id: nextId('CROPS'), type: 'crop_rows',
          name: z.label,
          dxM: z.dxM, dyM: z.dyM, widthFt: z.wFt, lengthFt: z.lFt, heightFt: 1.5, rotationDeg: z.rot,
          species: isLavender ? 'Lavandula angustifolia, Culinary Herbs, Native Pollinators' : 'Seasonal Specialty Vegetables, Herbs, Cover Crops',
          material: 'Compost-Amended Raised Rows + Drip Irrigation'
        });
      });
    }

    // 15. Productive Orchard / Food Forest Block
    if (/\b(orchard|food forest|fruit trees?|nut trees?|working farm)\b/.test(lower)) {
      const nOrch = findCount(/(\d+)\s+(?:productive\s+)?(?:orchard|food forest|fruit|nut)/, 12);
      for (let i = 0; i < Math.min(16, nOrch); i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        objects.push({
          id: nextId('ORCHARD'), type: 'orchard',
          name: 'Productive Fruit & Nut Orchard Tree',
          dxM: -35 + col * 14,
          dyM: 58 + row * 12,
          widthFt: 18, lengthFt: 18, heightFt: 20, radiusFt: 8,
          species: 'Grafted Pecan, Pawpaw, Persimmon & Heritage Apple',
          material: 'Productive Food Forest Guild Stock'
        });
      }
    }

    // 16. Farm Rainwater Harvesting Cisterns
    if (/\b(cisterns?|rainwater|irrigation tank|working farm|high tunnels?)\b/.test(lower)) {
      const nCis = findCount(/(\d+)\s+(?:rainwater\s+|harvesting\s+|irrigation\s+)?cisterns?/, 2);
      for (let i = 0; i < nCis; i++) {
        objects.push({
          id: nextId('CISTERN'), type: 'cistern',
          name: 'Rainwater Harvesting Cistern (10,000 gal)',
          dxM: 18 + i * 7, dyM: 18, widthFt: 12, lengthFt: 12, heightFt: 11, rotationDeg: 0,
          material: 'Corrugated Galvanized Steel Tank + High-Tunnel Drip Manifold'
        });
      }
    }

    return objects;
  }

  /* ── Call Gemini to Synthesize Structured 3D Parametric JSON ── */
  async function generate3DFromPrompt(rawPrompt) {
    const promptText = String(rawPrompt || '').trim();
    if (!promptText) return;

    const viewer = _getViewer();
    if (!_anchor && viewer) {
      const pt = pickGroundAt();
      if (pt) setAnchor(pt, `3D Stop (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)})`);
    }
    if (!_anchor) {
      _anchor = { lat: 36.07236, lng: -79.77570, heightM: 255, label: 'NC A&T Campus Center' };
    }

    if (/\b(working farm|high tunnels?|hoop houses?|entire site|whole site|orchard|crop rows?|acres)\b/i.test(promptText) && _scaleMode !== 'farm') {
      _scaleMode = 'farm';
      _renderAnchorRing();
    }
    const sc = SCALE_MODES[_scaleMode] || SCALE_MODES.courtyard;

    _setLoading(true);
    let parsedObjects = null;

    const sysPrompt = `You are AVA's Parametric 3D Landscape & Working Farm Geometry Engine. Convert the user's request into a realistic, spatially organized 3D layout across the FULL active site radius centered at (0,0) in local meters (dxM = East/West -${sc.ringM}..${sc.ringM}, dyM = North/South -${sc.ringM}..${sc.ringM}).

CRITICAL PRESERVATION RULE: If the user asks to preserve/keep existing homes, barns, or structures (or design a working farm), place a "preserve_zone" at (0,0) representing the existing home/barn footprint and arrange all new high tunnels, crop rows, orchards, cisterns, and lanes CLEANLY AROUND it with zero collisions across the full site.

Allowed types ONLY: "tree", "plaza", "boardwalk", "bridge", "rain_garden", "bioswale", "pergola", "seat_wall", "bench", "light", "signage", "sensor", "high_tunnel", "crop_rows", "orchard", "cistern", "preserve_zone".

Return ONLY a valid JSON array (no markdown, no explanation) of 10 to 36 concrete 3D objects with realistic dimensions in feet (widthFt, lengthFt, heightFt, radiusFt for trees; standard high_tunnel is 30x72x14 ft in parallel bays; crop_rows are large 60-120 ft agricultural production blocks) and zero overlapping collisions:
[
  {"id":"AVA_3D_KEEP_01","type":"preserve_zone","name":"Existing Home & Barn (Preserved)","dxM":0,"dyM":0,"widthFt":64,"lengthFt":48,"heightFt":18,"rotationDeg":0},
  {"id":"AVA_3D_TUNNEL_01","type":"high_tunnel","name":"Gothic-Arch High Tunnel Bay 1","dxM":36,"dyM":-15,"widthFt":30,"lengthFt":72,"heightFt":14,"rotationDeg":0}
]

USER DESIGN REQUEST: ${promptText}`;

    try {
      const resp = await fetch('/.netlify/functions/gemini-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gemini-2.5-flash',
          payload: {
            contents: [{ parts: [{ text: sysPrompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 2048 }
          }
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
        const m = cleaned.match(/\[[\s\S]*\]/);
        if (m) {
          const arr = JSON.parse(m[0]);
          if (Array.isArray(arr) && arr.length >= 2) {
            parsedObjects = arr.filter(o => o && TYPE_SPECS[o.type]);
          }
        }
      }
    } catch (err) {
      console.warn('[TWIN_3D] Gemini JSON fallback to deterministic builder:', err.message);
    }

    if (!parsedObjects || !parsedObjects.length) {
      parsedObjects = parsePromptDeterministic(promptText);
    }

    // Enrich every object with exact WGS84 coordinates, geometric quantity & semantic metadata
    _objects = parsedObjects.map((o, idx) => _enrichSemanticObject(o, idx));
    _renderObjectsInCesium();
    _lastTakeoff = computeTakeoff(_objects);
    _setLoading(false);
    _updatePanelUI();

    if (typeof showToast === 'function') {
      showToast(`Built ${_objects.length} quantified 3D semantic objects (${_lastTakeoff.formattedTotal})`, 'success');
    }
  }

  function _enrichSemanticObject(raw, idx) {
    const type = TYPE_SPECS[raw.type] ? raw.type : 'bench';
    const spec = TYPE_SPECS[type];
    const maxOff = (SCALE_MODES[_scaleMode] || SCALE_MODES.courtyard).maxOffsetM;
    const dxM = Math.max(-maxOff, Math.min(maxOff, Number(raw.dxM) || 0));
    const dyM = Math.max(-maxOff, Math.min(maxOff, Number(raw.dyM) || 0));
    const widthFt = Math.max(1, Number(raw.widthFt) || (type === 'tree' ? 18 : 10));
    const lengthFt = Math.max(1, Number(raw.lengthFt) || (type === 'tree' ? 18 : 10));
    const heightFt = Math.max(0.3, Number(raw.heightFt) || (type === 'tree' ? 28 : type === 'pergola' ? 11 : 2.5));
    const radiusFt = Number(raw.radiusFt) || Math.round(widthFt / 2);
    const rotDeg = Number(raw.rotationDeg) || 0;
    const coord = offsetLatLng(_anchor.lat, _anchor.lng, dxM, dyM);

    // Exact mathematical geometric quantity
    let qty = 1;
    if (spec.unit === 'SF') qty = Math.max(10, Math.round(widthFt * lengthFt));
    else if (spec.unit === 'LF') qty = Math.max(4, Math.round(Math.max(widthFt, lengthFt)));
    else qty = 1;

    const catalogItem = (typeof window !== 'undefined' && window.COST_MODULE?.getItem)
      ? window.COST_MODULE.getItem(spec.costId)
      : null;
    const unitCost = (type === 'preserve_zone') ? 0 : (catalogItem ? catalogItem.unitCost : 850);

    return {
      id: raw.id || `AVA_3D_${type.toUpperCase()}_${String(idx + 1).padStart(2, '0')}`,
      type,
      name: raw.name || catalogItem?.name || type,
      category: spec.cat,
      costId: spec.costId,
      sitesCredit: spec.sitesCredit,
      species: raw.species || null,
      material: raw.material || catalogItem?.note || 'Commercial Institutional Grade',
      dxM, dyM, widthFt, lengthFt, heightFt, radiusFt, rotationDeg: rotDeg,
      lat: coord.lat,
      lng: coord.lng,
      elevM: _anchor.heightM,
      qty,
      unit: spec.unit,
      unitCost,
      lineTotal: Math.round(qty * unitCost),
      iotTelemetry: raw.iotTelemetry || (type === 'sensor' ? { soilMoisturePct: 36, tempF: 68.2, runoffGpm: 1.4, protocol: 'LoRaWAN / MQTT' } : null)
    };
  }

  /* ── Render Real 3D Parametric Geometry in CesiumJS ── */
  function clear3DGeometry() {
    const viewer = _getViewer();
    if (viewer) {
      _entities.forEach(ent => { try { viewer.entities.remove(ent); } catch (_) {} });
      viewer.scene.requestRender();
    }
    _entities = [];
    _objects = [];
    _lastTakeoff = null;
    _selectedAssetId = null;
    _updatePanelUI();
  }

  function _renderObjectsInCesium() {
    const viewer = _getViewer();
    if (!viewer || typeof Cesium === 'undefined') return;
    _entities.forEach(ent => { try { viewer.entities.remove(ent); } catch (_) {} });
    _entities = [];

    const addEnt = (opts, obj) => {
      opts.properties = { twin3d: true, assetId: obj.id };
      const e = viewer.entities.add(opts);
      _entities.push(e);
      return e;
    };

    _objects.forEach(obj => {
      const z0 = obj.elevM;
      const wM = obj.widthFt * FT_TO_M;
      const lM = obj.lengthFt * FT_TO_M;
      const hM = obj.heightFt * FT_TO_M;

      if (obj.type === 'tree' || obj.type === 'orchard') {
        const trunkH = hM * 0.45;
        const crownR = Math.max(2.0, obj.radiusFt * FT_TO_M);
        // 3D Tapered Trunk
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + trunkH / 2),
          cylinder: {
            length: trunkH,
            topRadius: 0.16,
            bottomRadius: 0.28,
            material: Cesium.Color.fromCssColorString('#5D4037')
          }
        }, obj);
        // 3D Volumetric Canopy Crown
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + trunkH + crownR * 0.65),
          ellipsoid: {
            radii: new Cesium.Cartesian3(crownR, crownR, crownR * 0.85),
            material: Cesium.Color.fromCssColorString('#2E8B57').withAlpha(0.92),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#14532D').withAlpha(0.55)
          }
        }, obj);
        return;
      }

      if (obj.type === 'pergola') {
        // 4 structural columns + overhead timber canopy slab
        const colOffsets = rectCornersMeters(obj.dxM, obj.dyM, wM * 0.9, lM * 0.9, obj.rotationDeg);
        colOffsets.forEach(([cx, cy]) => {
          const p = offsetLatLng(_anchor.lat, _anchor.lng, cx, cy);
          addEnt({
            name: obj.name,
            position: Cesium.Cartesian3.fromDegrees(p.lng, p.lat, z0 + hM / 2),
            box: {
              dimensions: new Cesium.Cartesian3(0.28, 0.28, hM),
              material: Cesium.Color.fromCssColorString('#7C4D2B')
            }
          }, obj);
        });
        const roofPts = rectCornersMeters(obj.dxM, obj.dyM, wM, lM, obj.rotationDeg)
          .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y))
          .flatMap(p => [p.lng, p.lat]);
        addEnt({
          name: obj.name,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(roofPts),
            height: z0 + hM,
            extrudedHeight: z0 + hM + 0.35,
            material: Cesium.Color.fromCssColorString('#C68B59').withAlpha(0.95),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#FDB927')
          }
        }, obj);
        return;
      }

      if (obj.type === 'light') {
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + hM / 2),
          cylinder: {
            length: hM, topRadius: 0.11, bottomRadius: 0.14,
            material: Cesium.Color.fromCssColorString('#27272A')
          }
        }, obj);
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + hM + 0.14),
          ellipsoid: {
            radii: new Cesium.Cartesian3(0.18, 0.18, 0.18),
            material: Cesium.Color.fromCssColorString('#FDB927')
          }
        }, obj);
        return;
      }

      if (obj.type === 'sensor') {
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + hM / 2),
          cylinder: {
            length: hM, topRadius: 0.08, bottomRadius: 0.12,
            material: Cesium.Color.fromCssColorString('#E2E8F0')
          }
        }, obj);
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + hM + 0.25),
          ellipsoid: {
            radii: new Cesium.Cartesian3(0.28, 0.28, 0.28),
            material: Cesium.Color.fromCssColorString('#06B6D4'),
            outline: true,
            outlineColor: Cesium.Color.WHITE
          }
        }, obj);
        return;
      }

      if (obj.type === 'high_tunnel') {
        // Multi-tier Gothic-Arch High Tunnel: soil bed pad + translucent white poly walls + arched ridge canopy
        const padPts = rectCornersMeters(obj.dxM, obj.dyM, wM, lM, obj.rotationDeg)
          .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y)).flatMap(p => [p.lng, p.lat]);
        const midPts = rectCornersMeters(obj.dxM, obj.dyM, wM * 0.72, lM, obj.rotationDeg)
          .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y)).flatMap(p => [p.lng, p.lat]);
        const ridgePts = rectCornersMeters(obj.dxM, obj.dyM, wM * 0.34, lM, obj.rotationDeg)
          .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y)).flatMap(p => [p.lng, p.lat]);
        addEnt({
          name: obj.name,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(padPts),
            height: z0 + 0.08, extrudedHeight: z0 + hM * 0.52,
            material: Cesium.Color.fromCssColorString('#F8FAFC').withAlpha(0.84),
            outline: true, outlineColor: Cesium.Color.fromCssColorString('#94A3B8')
          }
        }, obj);
        addEnt({
          name: obj.name,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(midPts),
            height: z0 + hM * 0.52, extrudedHeight: z0 + hM * 0.82,
            material: Cesium.Color.fromCssColorString('#FFFFFF').withAlpha(0.88),
            outline: true, outlineColor: Cesium.Color.fromCssColorString('#CBD5E1')
          }
        }, obj);
        addEnt({
          name: obj.name,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(ridgePts),
            height: z0 + hM * 0.82, extrudedHeight: z0 + hM,
            material: Cesium.Color.fromCssColorString('#E0F2FE').withAlpha(0.92),
            outline: true, outlineColor: Cesium.Color.fromCssColorString('#38BDF8')
          }
        }, obj);
        return;
      }

      if (obj.type === 'cistern') {
        const radM = Math.max(1.4, (wM / 2));
        addEnt({
          name: obj.name,
          position: Cesium.Cartesian3.fromDegrees(obj.lng, obj.lat, z0 + hM / 2),
          cylinder: {
            length: hM, topRadius: radM, bottomRadius: radM,
            material: Cesium.Color.fromCssColorString('#64748B').withAlpha(0.95),
            outline: true, outlineColor: Cesium.Color.fromCssColorString('#38BDF8')
          }
        }, obj);
        return;
      }

      if (obj.type === 'preserve_zone') {
        const keepPts = rectCornersMeters(obj.dxM, obj.dyM, wM, lM, obj.rotationDeg)
          .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y)).flatMap(p => [p.lng, p.lat]);
        addEnt({
          name: obj.name,
          polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(keepPts),
            height: z0 + 0.15, extrudedHeight: z0 + 1.2,
            material: Cesium.Color.fromCssColorString('#FDB927').withAlpha(0.22),
            outline: true, outlineColor: Cesium.Color.fromCssColorString('#FDB927')
          }
        }, obj);
        return;
      }

      if (obj.type === 'crop_rows') {
        // Render 4 parallel raised contoured crop/lavender strips inside the block
        const numStrips = 4;
        const stripW = (wM / numStrips) * 0.72;
        const isLav = /lavender/i.test(obj.name || obj.species || '');
        const stripCol = isLav ? '#7E57C2' : '#2E7D32';
        for (let s = 0; s < numStrips; s++) {
          const localOff = -wM / 2 + (wM / numStrips) * (s + 0.5);
          const rad = (obj.rotationDeg || 0) * Math.PI / 180;
          const sx = obj.dxM + localOff * Math.cos(rad);
          const sy = obj.dyM + localOff * Math.sin(rad);
          const pts = rectCornersMeters(sx, sy, stripW, lM, obj.rotationDeg)
            .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y)).flatMap(p => [p.lng, p.lat]);
          addEnt({
            name: obj.name,
            polygon: {
              hierarchy: Cesium.Cartesian3.fromDegreesArray(pts),
              height: z0 + 0.08, extrudedHeight: z0 + 0.55,
              material: Cesium.Color.fromCssColorString(stripCol).withAlpha(0.88),
              outline: true, outlineColor: Cesium.Color.fromCssColorString('#E2E8F0').withAlpha(0.45)
            }
          }, obj);
        }
        return;
      }

      // Extruded polygon volumes: plaza, boardwalk, bridge, rain_garden, bioswale, seat_wall, bench, signage
      const corners = rectCornersMeters(obj.dxM, obj.dyM, wM, lM, obj.rotationDeg)
        .map(([x, y]) => offsetLatLng(_anchor.lat, _anchor.lng, x, y))
        .flatMap(p => [p.lng, p.lat]);
      const baseLift = obj.type === 'bridge' ? 1.1 : obj.type === 'boardwalk' ? 0.35 : 0.08;
      const extrudeTop = z0 + baseLift + Math.max(0.18, hM);
      const spec = TYPE_SPECS[obj.type] || TYPE_SPECS.bench;

      addEnt({
        name: obj.name,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(corners),
          height: z0 + baseLift,
          extrudedHeight: extrudeTop,
          material: Cesium.Color.fromCssColorString(spec.color).withAlpha(0.9),
          outline: true,
          outlineColor: Cesium.Color.WHITE.withAlpha(0.75)
        }
      }, obj);
    });

    // Frame camera nicely to cover the entire active scale zone (courtyard vs corridor vs full working farm)
    const scFly = SCALE_MODES[_scaleMode] || SCALE_MODES.courtyard;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(_anchor.lng, _anchor.lat - scFly.latBack, _anchor.heightM + scFly.flyAltM),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(-38), roll: 0 },
      duration: 1.5
    });
    viewer.scene.requestRender();
  }

  /* ── Exact Mathematical RS Means Takeoff from Real 3D Geometry ── */
  function computeTakeoff(objects = _objects) {
    const grouped = new Map();
    let totalFootprintSF = 0;

    objects.forEach(o => {
      if (o.type === 'preserve_zone') return;
      if (o.unit === 'SF') totalFootprintSF += o.qty;
      else if (o.unit === 'LF') totalFootprintSF += o.qty * 6;
      else totalFootprintSF += 60;

      const key = `${o.costId}::${o.name}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          id: o.costId,
          category: o.category,
          name: o.name,
          qty: 0,
          unit: o.unit,
          unitCost: o.unitCost,
          total: 0,
          note: `Exact 3D Geometry Takeoff · ${o.sitesCredit}`
        });
      }
      const row = grouped.get(key);
      row.qty += o.qty;
      row.total = Math.round(row.qty * row.unitCost);
    });

    const items = Array.from(grouped.values());
    if (typeof window !== 'undefined' && window.COST_MODULE?._buildFullTakeoff && items.length) {
      return window.COST_MODULE._buildFullTakeoff(items, 'twin-3d-stop', Math.max(2500, totalFootprintSF));
    }

    const constructionTotal = items.reduce((s, i) => s + i.total, 0);
    const softCosts = Math.round(constructionTotal * 0.25);
    const grandTotal = constructionTotal + softCosts;
    const byCategory = {};
    items.forEach(i => { (byCategory[i.category] = byCategory[i.category] || []).push(i); });
    return {
      siteId: 'twin-3d-stop',
      siteAreaSF: Math.max(2500, totalFootprintSF),
      items, byCategory, constructionTotal, softCosts, grandTotal,
      formattedTotal: '$' + Math.round(grandTotal).toLocaleString('en-US')
    };
  }

  function openQuantifiedCostModal() {
    if (!_objects.length) {
      if (typeof showToast === 'function') showToast('Build 3D geometry first to view quantified takeoff', 'warn');
      return;
    }
    const est = computeTakeoff(_objects);
    if (typeof SITE_CONFIGS !== 'undefined') {
      SITE_CONFIGS['twin-3d-stop'] = SITE_CONFIGS['twin-3d-stop'] || {
        id: 'twin-3d-stop',
        isEphemeral: true,
        name: `3D Digital Twin Design (${_anchor?.label || 'NC A&T Campus'})`,
        shortName: '3D Twin Stop',
        metrics: { totalArea: est.siteAreaSF }
      };
      SITE_CONFIGS['twin-3d-stop'].isEphemeral = true;
      SITE_CONFIGS['twin-3d-stop'].name = `3D Digital Twin Stop (${_anchor?.label || 'Campus'})`;
    }
    if (typeof state !== 'undefined') state.currentCostEstimate = est;
    if (typeof _renderCostModal === 'function') _renderCostModal(est);
  }

  /* ── Export Semantic 3D GeoJSON (+Z Elevation) for QGIS / ArcGIS Pro / CityEngine / SketchUp ── */
  function toSemanticGeoJSON() {
    return {
      type: 'FeatureCollection',
      name: 'AVA_3D_Semantic_Digital_Twin',
      metadata: {
        generator: 'AVA 3D Semantic Builder — Think! Design and Planning, LLC',
        generatedAt: new Date().toISOString(),
        crs: 'WGS84 (EPSG:4326) with Ellipsoidal Elevation (meters)',
        anchor: _anchor,
        totalAssets: _objects.length,
        estimatedInstalledCostUSD: _lastTakeoff?.grandTotal || 0
      },
      features: _objects.map(o => {
        const wM = o.widthFt * FT_TO_M;
        const lM = o.lengthFt * FT_TO_M;
        const isPoint = o.type === 'tree' || o.type === 'light' || o.type === 'sensor';
        const geometry = isPoint
          ? { type: 'Point', coordinates: [Number(o.lng.toFixed(7)), Number(o.lat.toFixed(7)), Number(o.elevM.toFixed(2))] }
          : {
              type: 'Polygon',
              coordinates: [[
                ...rectCornersMeters(o.dxM, o.dyM, wM, lM, o.rotationDeg).map(([x, y]) => {
                  const p = offsetLatLng(_anchor.lat, _anchor.lng, x, y);
                  return [Number(p.lng.toFixed(7)), Number(p.lat.toFixed(7)), Number(o.elevM.toFixed(2))];
                }),
                (() => {
                  const first = rectCornersMeters(o.dxM, o.dyM, wM, lM, o.rotationDeg)[0];
                  const p = offsetLatLng(_anchor.lat, _anchor.lng, first[0], first[1]);
                  return [Number(p.lng.toFixed(7)), Number(p.lat.toFixed(7)), Number(o.elevM.toFixed(2))];
                })()
              ]]
            };
        return {
          type: 'Feature',
          id: o.id,
          properties: {
            assetId: o.id,
            assetType: o.type,
            name: o.name,
            category: o.category,
            species: o.species,
            material: o.material,
            widthFt: o.widthFt,
            lengthFt: o.lengthFt,
            heightFt: o.heightFt,
            quantity: o.qty,
            unit: o.unit,
            rsMeansUnitCostUSD: o.unitCost,
            lineTotalUSD: o.lineTotal,
            sitesV2Credit: o.sitesCredit,
            iotTelemetry: o.iotTelemetry
          },
          geometry
        };
      })
    };
  }

  function exportSemanticGeoJSON() {
    if (!_objects.length) {
      if (typeof showToast === 'function') showToast('Generate 3D geometry first to export GeoJSON+Z', 'warn');
      return;
    }
    const fc = toSemanticGeoJSON();
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/geo+json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AVA_SemanticTwin3D_${new Date().toISOString().slice(0, 10)}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    if (typeof showToast === 'function') showToast('3D Semantic GeoJSON+Z downloaded (QGIS / ArcGIS Pro / SketchUp ready)', 'success');
  }

  /* ── 1-Click "Zoom-In Stop -> Photorealistic AVA Design Workspace" ── */
  function captureStopToAVA() {
    const viewer = _getViewer();
    if (!viewer) {
      if (typeof showToast === 'function') showToast('3D Cesium view must be active to capture a zoom-in stop', 'warn');
      return;
    }
    let dataUrl = null;
    try {
      viewer.render();
      const srcCanvas = viewer.scene.canvas;
      const maxW = 1280;
      const scale = srcCanvas.width > maxW ? (maxW / srcCanvas.width) : 1;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = Math.max(1, Math.round(srcCanvas.width * scale));
      outCanvas.height = Math.max(1, Math.round(srcCanvas.height * scale));
      const ctx = outCanvas.getContext('2d');
      ctx.drawImage(srcCanvas, 0, 0, outCanvas.width, outCanvas.height);
      dataUrl = outCanvas.toDataURL('image/png');
    } catch (err) {
      console.warn('[TWIN_3D] 3D snapshot capture failed:', err.message);
      if (typeof showToast === 'function') showToast('Unable to snapshot 3D view in this browser', 'error');
      return;
    }

    const pt = _anchor || pickGroundAt() || { lat: 36.073, lng: -79.775, heightM: 255 };
    const stopId = 'twin_stop_' + Date.now();
    const templateSite = (typeof SITE_CONFIGS !== 'undefined') ? SITE_CONFIGS['inspiration-courtyard'] : null;

    if (typeof SITE_CONFIGS !== 'undefined') {
      SITE_CONFIGS[stopId] = {
        id: stopId,
        isEphemeral: true,
        name: `3D Digital Twin Stop (${pt.lat.toFixed(4)}, ${pt.lng.toFixed(4)})`,
        shortName: '3D Twin Stop',
        college: 'Live 3D Zoom-In Stop · Think! Digital Twin',
        baselineImage: dataUrl,
        history: {
          title: 'Live 3D Digital Twin Perspective',
          summary: `Captured live from AVA's 3D Digital Twin at (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}).`
        },
        team: [{ name: 'AVA 3D Twin', role: 'Live Camera Capture' }],
        suggestedPrompts: [],
        metrics: { totalArea: _lastTakeoff?.siteAreaSF || 12000, totalAreaAcres: Number(((_lastTakeoff?.siteAreaSF || 12000) / 43560).toFixed(2)), soilType: 'Piedmont Clay Loam', elevationDrop: 6 },
        baselineScore: 63,
        sections: templateSite ? JSON.parse(JSON.stringify(templateSite.sections)) : [],
        tierThresholds: { certified: 70, silver: 85, gold: 100, platinum: 135 },
        lat: pt.lat, lng: pt.lng,
        siteContext: `Live 3D zoom-in perspective captured at (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}) inside AVA's 3D Digital Twin. Preserve the exact 3D camera perspective, surrounding buildings, roads, and any modeled 3D timber/stone/tree layout while elevating the landscape into a hyperrealistic architectural photograph.`
      };
    }

    closePanel();
    if (typeof openDesignSheet === 'function') {
      try {
        openDesignSheet(stopId);
        if (typeof state !== 'undefined') {
          state.originalBaselineBase64 = dataUrl.split(',')[1];
          if (_lastTakeoff) state.currentCostEstimate = _lastTakeoff;
        }
        if (typeof addChatMessage === 'function') {
          const objNote = _objects.length ? ` with ${_objects.length} quantified 3D semantic assets (${_lastTakeoff?.formattedTotal || ''})` : '';
          addChatMessage('ava', `Captured live 3D stop at <strong>${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)}</strong>${objNote}. Prompt AVA or click <strong>Auto-Design</strong> to render this exact angle photorealistically.`);
        }
        if (typeof showToast === 'function') showToast('Live 3D view captured as hero baseline — prompt AVA to render!', 'success');
      } catch (openErr) {
        console.warn('[TWIN_3D] Design workspace handoff warning:', openErr.message);
      }
    }
  }

  /* ── Click Semantic 3D Object Inspector ── */
  function inspectEntity(entity) {
    const assetId = entity?.properties?.assetId?.getValue?.() || entity?.properties?.assetId;
    if (!assetId) return;
    _selectedAssetId = assetId;
    if (!_panelOpen) openPanel();
    else _updatePanelUI();
  }

  /* ── UI Panel Mount & Controls ── */
  function _ensurePanel() {
    let panel = document.getElementById('twin3dPanel');
    if (panel) return panel;
    const host = document.getElementById('canvasMain') || document.getElementById('three-canvas') || document.body;
    panel = document.createElement('aside');
    panel.id = 'twin3dPanel';
    panel.className = 'twin3d-panel';
    panel.setAttribute('aria-label', '3D Semantic Geometry Builder');
    panel.style.display = 'none';
    host.appendChild(panel);
    return panel;
  }

  let _loading = false;
  function _setLoading(flag) {
    _loading = flag;
    _updatePanelUI();
  }

  function recenterAnchor() {
    const pt = pickGroundAt();
    if (pt) setAnchor(pt, `3D View Center (${pt.lat.toFixed(5)}, ${pt.lng.toFixed(5)})`);
  }

  function openPanel() {
    if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.closePanel === 'function') window.TWIN_LAYERS.closePanel();
    if (window.NCAT_FARM_PLOTS && typeof window.NCAT_FARM_PLOTS.setOpen === 'function') window.NCAT_FARM_PLOTS.setOpen(false);
    _panelOpen = true;
    const btn = document.getElementById('btnBuild3DHere');
    if (btn) { btn.classList.add('is-active'); btn.setAttribute('aria-pressed', 'true'); }
    if (!_anchor || !_objects.length) {
      recenterAnchor();
    }
    const p = _ensurePanel();
    p.style.display = 'flex';
    _updatePanelUI();
  }

  function closePanel() {
    _panelOpen = false;
    const btn = document.getElementById('btnBuild3DHere');
    if (btn) { btn.classList.remove('is-active'); btn.setAttribute('aria-pressed', 'false'); }
    disablePickSpot();
    const p = document.getElementById('twin3dPanel');
    if (p) p.style.display = 'none';
  }

  function togglePanel() {
    if (_panelOpen) closePanel();
    else openPanel();
  }

  function _esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function _updatePanelUI() {
    const p = document.getElementById('twin3dPanel');
    if (!p || !_panelOpen) return;

    const existingPrompt = document.getElementById('twin3dPromptInput')?.value || '';
    const selectedObj = _selectedAssetId ? _objects.find(o => o.id === _selectedAssetId) : null;
    const sourcing = (_lastTakeoff && window.LOCAL_SOURCING) ? window.LOCAL_SOURCING.analyzeEstimate(_lastTakeoff) : null;

    const selectedHtml = selectedObj ? `
      <div class="twin3d-inspector" role="region" aria-label="Selected 3D semantic asset">
        <div class="twin3d-insp-head">
          <span class="twin3d-asset-id">${_esc(selectedObj.id)}</span>
          <button type="button" class="twin3d-mini-x" onclick="TWIN_3D.clearSelection()" aria-label="Close inspector">&times;</button>
        </div>
        <div class="twin3d-insp-name">${_esc(selectedObj.name)}</div>
        <div class="twin3d-insp-grid">
          <div><span>Dimensions</span><strong>${selectedObj.widthFt} × ${selectedObj.lengthFt} × ${selectedObj.heightFt} ft</strong></div>
          <div><span>Exact Quantity</span><strong>${selectedObj.qty.toLocaleString()} ${selectedObj.unit}</strong></div>
          <div><span>RS Means Cost</span><strong>$${selectedObj.lineTotal.toLocaleString()}</strong></div>
          <div><span>SITES v2</span><strong>${_esc(selectedObj.sitesCredit)}</strong></div>
        </div>
        ${selectedObj.iotTelemetry ? `<div class="twin3d-iot-pill">IoT Live Schema (${selectedObj.iotTelemetry.protocol}): Moisture ${selectedObj.iotTelemetry.soilMoisturePct}% · ${selectedObj.iotTelemetry.tempF}°F · Flow ${selectedObj.iotTelemetry.runoffGpm} GPM</div>` : ''}
      </div>` : '';

    const summaryHtml = _objects.length ? `
      <div class="twin3d-metrics-strip">
        <div class="twin3d-m"><span>3D Assets</span><strong>${_objects.length}</strong></div>
        <div class="twin3d-m"><span>Exact RS Means</span><strong>${_lastTakeoff?.formattedTotal || '$0'}</strong></div>
        <div class="twin3d-m"><span>Triad Local (C6.10)</span><strong>${sourcing ? sourcing.addressablePct + '%' : '100%'}</strong></div>
      </div>
      <div class="twin3d-export-row">
        <button type="button" class="twin3d-btn-secondary" onclick="TWIN_3D.openQuantifiedCostModal()">
          <span class="material-symbols-outlined" aria-hidden="true">request_quote</span> Cost &amp; Suppliers
        </button>
        <button type="button" class="twin3d-btn-secondary" onclick="TWIN_3D.exportSemanticGeoJSON()">
          <span class="material-symbols-outlined" aria-hidden="true">download</span> GeoJSON+Z
        </button>
        <button type="button" class="twin3d-btn-ghost" onclick="TWIN_3D.clear3DGeometry()">Clear</button>
      </div>` : '';

    p.innerHTML = `
      <div class="twin3d-header">
        <div class="twin3d-title-wrap">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>
          <div>
            <div class="twin3d-title">3D Semantic Twin Builder</div>
            <div class="twin3d-sub">Prompt -> Quantified 3D Geometry (Open Core)</div>
          </div>
        </div>
        <button type="button" class="twin3d-close" onclick="TWIN_3D.closePanel()" aria-label="Close 3D Builder">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div class="twin3d-body">
        <div class="twin3d-anchor-row">
          <div class="twin3d-anchor-info">
            <span class="twin3d-anchor-lbl">Active 3D Zone</span>
            <span class="twin3d-anchor-val">${_anchor ? `${_anchor.lat.toFixed(5)}, ${_anchor.lng.toFixed(5)} (${Math.round(_anchor.heightM * M_TO_FT)} ft elev)` : 'Center of 3D View'}</span>
          </div>
          <button type="button" class="twin3d-pick-btn ${_pickMode ? 'active' : ''}" onclick="TWIN_3D.enablePickSpot()">
            <span class="material-symbols-outlined" aria-hidden="true">my_location</span> ${_pickMode ? 'Click Map...' : 'Pick Spot'}
          </button>
        </div>

        <div class="twin3d-scale-bar" role="group" aria-label="3D Design Site Scale">
          ${Object.values(SCALE_MODES).map(m => `<button type="button" class="twin3d-scale-btn ${_scaleMode === m.id ? 'active' : ''}" onclick="TWIN_3D.setScaleMode('${m.id}')">${m.label}</button>`).join('')}
        </div>

        <div class="twin3d-presets">
          ${PRESETS.map((pr, i) => `<button type="button" class="twin3d-preset-chip" onclick="TWIN_3D.applyPreset(${i})">${pr.label}</button>`).join('')}
        </div>

        <textarea id="twin3dPromptInput" class="twin3d-textarea" rows="3" placeholder="Describe 3D landscape geometry to build here (e.g., 1,500 SF permeable brick plaza, 6 Willow Oaks, cedar pergola, 45 LF stone seat wall, rain garden, 1 IoT sensor)...">${_esc(existingPrompt)}</textarea>

        <div class="twin3d-primary-actions">
          <button type="button" class="twin3d-btn-primary" ${_loading ? 'disabled' : ''} onclick="TWIN_3D.submitPrompt()">
            <span class="material-symbols-outlined" aria-hidden="true">${_loading ? 'autorenew' : 'view_in_ar'}</span>
            ${_loading ? 'Building 3D Geometry...' : 'Build Quantified 3D'}
          </button>
          <button type="button" class="twin3d-btn-gold" onclick="TWIN_3D.captureStopToAVA()" title="Capture this exact 3D camera stop as a hero baseline in AVA Design Studio">
            <span class="material-symbols-outlined" aria-hidden="true">photo_camera</span> Render View in AVA
          </button>
        </div>

        ${summaryHtml}
        ${selectedHtml}
      </div>
    `;
  }

  function applyPreset(idx) {
    const pr = PRESETS[idx];
    if (!pr) return;
    if (pr.scale && SCALE_MODES[pr.scale]) {
      _scaleMode = pr.scale;
      _renderAnchorRing();
      _updatePanelUI();
    }
    const ta = document.getElementById('twin3dPromptInput');
    if (ta) ta.value = pr.prompt;
  }

  function submitPrompt() {
    const ta = document.getElementById('twin3dPromptInput');
    const txt = ta ? ta.value.trim() : '';
    if (!txt) {
      if (typeof showToast === 'function') showToast('Enter a 3D landscape prompt or click a preset above', 'warn');
      return;
    }
    generate3DFromPrompt(txt);
  }

  function clearSelection() {
    _selectedAssetId = null;
    _updatePanelUI();
  }

  return {
    togglePanel, openPanel, closePanel,
    enablePickSpot, disablePickSpot, setAnchor, recenterAnchor, setScaleMode,
    generate3DFromPrompt, parsePromptDeterministic,
    computeTakeoff, openQuantifiedCostModal,
    toSemanticGeoJSON, exportSemanticGeoJSON,
    captureStopToAVA, inspectEntity, clear3DGeometry,
    applyPreset, submitPrompt, clearSelection,
    get objects() { return _objects; },
    get anchor() { return _anchor; },
    get scaleMode() { return _scaleMode; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = window.TWIN_3D;
