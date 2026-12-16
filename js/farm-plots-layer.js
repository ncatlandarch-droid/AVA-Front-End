/* js/farm-plots-layer.js
 * NC A&T University Research Farm Plot & Shared Equipment Hub for Aggie Vision (Powered by AVA).
 * Directly addresses cross-college research visibility, plot allocation, PI collaboration,
 * and shared campus equipment discovery across CAES, NRED, Built Environment & SFRIC.
 * Exposes: window.NCAT_FARM_PLOTS
 */

window.NCAT_FARM_PLOTS = (() => {
  'use strict';

  const FARM_CENTER = { lat: 36.0694, lng: -79.7346 };

  const FARM_PLOTS = [
    {
      id: 'plot-a1-woodland',
      code: 'PLOT A-1',
      name: 'Woodland Garden & Ginger Terracing',
      status: 'Active Trial',
      available: false,
      acres: 0.50,
      pi: 'Dr. Jun Yang',
      dept: 'CAES / NRED · Woodland Research Lab',
      email: 'jyang@ncat.edu',
      crop: 'Tissue-Culture Ginger, Black Cohosh (est. 2014), Spring Ephemerals',
      sensors: '5-Layer Passive Rainfall Terracing · Organic Compost Plots',
      colorHex: '#22c55e',
      siteConfigId: 'woodland-garden',
      lat: 36.06975,
      lng: -79.73421,
      polygon: [
        [-79.73465, 36.07002], [-79.73378, 36.07002],
        [-79.73378, 36.06948], [-79.73465, 36.06948],
      ],
    },
    {
      id: 'plot-b2-spectral',
      code: 'PLOT B-2',
      name: 'Intelligent Agro Systems Spectral & Sensing Trial',
      status: 'Active Trial',
      available: false,
      acres: 1.40,
      pi: 'Dr. Momtanu Chakraborty',
      dept: 'Biological Engineering · Intelligent Agro Systems Lab (NRED)',
      email: 'mchakraborty@ncat.edu',
      crop: 'Multi-Species Canopy & Soil Spectral Calibration Plots',
      sensors: 'Spectroradiometer (VIS-NIR) · Emlid RTK · Drone Thermal',
      colorHex: '#38bdf8',
      lat: 36.06995,
      lng: -79.73560,
      polygon: [
        [-79.73620, 36.07035], [-79.73500, 36.07035],
        [-79.73500, 36.06955], [-79.73620, 36.06955],
      ],
    },
    {
      id: 'plot-c1-hydrology',
      code: 'PLOT C-1',
      name: 'Watershed & Cover-Crop Hydrology Block',
      status: 'Active Trial',
      available: false,
      acres: 2.10,
      pi: 'Dr. Niroj Aryal',
      dept: 'Biological Engineering · NRED / CAES',
      email: 'naryal@ncat.edu',
      crop: 'Winter Cover Crops, Conservation Tillage & Buffer Strips',
      sensors: 'Automated Runoff Samplers · Soil Moisture Probes',
      colorHex: '#60a5fa',
      lat: 36.06865,
      lng: -79.73550,
      polygon: [
        [-79.73625, 36.06918], [-79.73480, 36.06918],
        [-79.73480, 36.06812], [-79.73625, 36.06812],
      ],
    },
    {
      id: 'plot-d1-mycology',
      code: 'PLOT D-1',
      name: 'Specialty Mycology & Bio-Substrates Lab',
      status: 'Active Trial',
      available: false,
      acres: 0.85,
      pi: 'Dr. Omoanghe S. Isikhuemhen',
      dept: 'NRED / CAES · Mushroom Biology & Fungal Biotech',
      email: 'oisikhuemhen@ncat.edu',
      crop: 'Specialty Mushrooms, Hardwood Substrates & Soil Mycology',
      sensors: 'Microclimate Humidity & Substrate Thermistors',
      colorHex: '#a78bfa',
      lat: 36.06875,
      lng: -79.73405,
      polygon: [
        [-79.73455, 36.06915], [-79.73355, 36.06915],
        [-79.73355, 36.06835], [-79.73455, 36.06835],
      ],
    },
    {
      id: 'plot-e1-piedmont',
      code: 'PLOT E-1',
      name: 'Piedmont Pollinator & Landscape Twin Testbed',
      status: 'Active Trial',
      available: false,
      acres: 1.25,
      pi: 'W. Chris Harrison, MLA, ASLA',
      dept: 'Landscape Architecture · NRED / CAES',
      email: 'wcharris@ncat.edu',
      crop: 'Native Piedmont Matrix Perennials, Warm-Season Grasses & Shade Trials',
      sensors: 'Leaf-Off LiDAR Tree Skeletons · Phenology Archive',
      colorHex: '#fdb927',
      lat: 36.07068,
      lng: -79.73475,
      polygon: [
        [-79.73545, 36.07105], [-79.73405, 36.07105],
        [-79.73405, 36.07032], [-79.73545, 36.07032],
      ],
    },
    {
      id: 'plot-f1-open',
      code: 'PLOT F-1',
      name: 'Available Research Allocation Block (East Field)',
      status: 'Open / Available',
      available: true,
      acres: 1.85,
      pi: 'Open for Spring / Summer 2027 Allocation',
      dept: 'NC A&T University Farm · CAES / SFRIC',
      email: 'chopper@ncat.edu',
      crop: 'Unallocated — Ready for Grant Trials, Crop Sensing or Joint Proposals',
      sensors: 'Power & Irrigation Access · Clear Drone Corridor',
      colorHex: '#34d399',
      lat: 36.06935,
      lng: -79.73275,
      polygon: [
        [-79.73340, 36.06988], [-79.73210, 36.06988],
        [-79.73210, 36.06882], [-79.73340, 36.06882],
      ],
    },
  ];

  const SHARED_EQUIPMENT = [
    {
      id: 'eq-emlid',
      name: 'Emlid RTK Scanning Kit + Pix4Dcatch',
      custodian: 'Dr. Momtanu Chakraborty',
      location: 'Carver Hall · Intelligent Agro Systems Lab (NRED)',
      email: 'mchakraborty@ncat.edu',
      status: 'Active · Evans-Allen Y3',
      specs: 'Centimeter RTK GNSS + iPhone Pro LiDAR ground mesh & point clouds (EPSG:6543 / NAVD88).',
    },
    {
      id: 'eq-spectro',
      name: 'Field Spectroradiometer (VIS–NIR)',
      custodian: 'Dr. Momtanu Chakraborty',
      location: 'Carver Hall · Intelligent Agro Systems Lab (NRED)',
      email: 'mchakraborty@ncat.edu',
      status: 'Available for Joint Trials',
      specs: 'Captures spectral reflectance signatures for campus trees, crops, soils, brick & paving.',
    },
    {
      id: 'eq-vr',
      name: 'Meta Quest VR Walkthrough Pipeline',
      custodian: 'Maria Fernanda Landivar Olmos',
      location: 'Carver Hall · NRED / Unity + CloudCompare',
      email: 'wcharris@ncat.edu',
      status: 'In Development · Demos',
      specs: 'Immersive courtyard & site walkthroughs for students and stakeholders.',
    },
    {
      id: 'eq-revit',
      name: 'Campus Building LiDAR & Revit Scan Archive',
      custodian: 'Dr. Leila Hashemi Beni',
      location: 'Dept. of Built Environment · Geomatics Lab',
      email: 'lhashemibeni@ncat.edu',
      status: 'Collaborator Asset',
      specs: 'Interior/exterior architectural scans & high-precision campus geospatial datasets.',
    },
    {
      id: 'eq-sfric',
      name: 'SFRIC Field Survey Hub & CRE ERP Database',
      custodian: 'Charles Hopper',
      location: 'CH Moore Ag Research Station · 421 Beech St',
      email: 'chopper@ncat.edu',
      status: 'Active · SFRIC',
      specs: 'Shared farm project registry, drone/robotics coordination & Open Future Coalition CRE.',
    },
  ];

  let _panel = null;
  let _open = false;
  let _activeTab = 'plots'; // 'plots' | 'open' | 'equipment'
  let _cesiumEntities = [];
  let _stylesInjected = false;

  function _injectStyles() {
    if (_stylesInjected) return;
    _stylesInjected = true;
    const style = document.createElement('style');
    style.id = 'farmPlotsStyles';
    style.textContent = `
      .farm-hub-panel {
        position: absolute; top: 14px; left: 144px; width: 372px; max-width: calc(100% - 160px); max-height: calc(100% - 72px);
        background: rgba(7, 17, 36, 0.95); backdrop-filter: blur(18px);
        border: 1px solid rgba(52, 211, 153, 0.45); border-radius: 16px;
        box-shadow: 0 22px 54px rgba(0, 0, 0, 0.55); color: #f8fafc;
        z-index: 55; display: flex; flex-direction: column; overflow: hidden;
        font-family: 'Inter', system-ui, sans-serif;
      }
      @media (max-width: 900px) {
        .farm-hub-panel { top: 98px; left: 10px; max-width: calc(100% - 20px); max-height: calc(100% - 150px); }
      }
      .farm-hub-panel.hidden { display: none; }
      .farm-hub-head {
        display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;
        padding: 13px 15px 10px; border-bottom: 1px solid rgba(148, 163, 184, 0.18);
        background: linear-gradient(135deg, rgba(0, 56, 108, 0.85), rgba(10, 62, 48, 0.72));
      }
      .farm-hub-head h3 { margin: 0; font-size: 0.95rem; font-weight: 800; color: #fff; }
      .farm-hub-head p { margin: 3px 0 0; font-size: 0.72rem; color: #cbd5e1; line-height: 1.35; }
      .farm-hub-close {
        background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
        color: #fff; border-radius: 8px; width: 28px; height: 28px; cursor: pointer;
        display: inline-flex; align-items: center; justify-content: center; font-size: 16px;
      }
      .farm-hub-tabs {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 9px 12px;
        background: rgba(15, 23, 42, 0.7); border-bottom: 1px solid rgba(148, 163, 184, 0.14);
      }
      .farm-tab-btn {
        background: rgba(30, 41, 59, 0.85); color: #cbd5e1; border: 1px solid rgba(148, 163, 184, 0.22);
        border-radius: 8px; padding: 6px 6px; font-size: 0.72rem; font-weight: 700; cursor: pointer;
      }
      .farm-tab-btn.active {
        background: #fdb927; color: #06142c; border-color: #fdb927;
      }
      .farm-hub-body {
        padding: 10px 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 9px;
      }
      .farm-card {
        background: rgba(15, 27, 50, 0.86); border: 1px solid rgba(148, 163, 184, 0.2);
        border-left: 4px solid #34d399; border-radius: 10px; padding: 10px 11px;
        transition: border-color .15s, background .15s;
      }
      .farm-card:hover { background: rgba(20, 38, 68, 0.94); border-color: rgba(253, 185, 39, 0.55); }
      .farm-card-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px; }
      .farm-code { font-size: 0.67rem; font-weight: 800; letter-spacing: 0.05em; color: #fdb927; }
      .farm-pill {
        font-size: 0.64rem; font-weight: 700; padding: 2px 7px; border-radius: 999px;
        background: rgba(52, 211, 153, 0.16); color: #6ee7b7; border: 1px solid rgba(52, 211, 153, 0.35);
      }
      .farm-pill.open { background: rgba(253, 185, 39, 0.2); color: #fde68a; border-color: rgba(253, 185, 39, 0.55); }
      .farm-card h4 { margin: 0 0 4px; font-size: 0.84rem; font-weight: 700; color: #f8fafc; }
      .farm-meta { font-size: 0.72rem; color: #cbd5e1; line-height: 1.4; margin-bottom: 7px; }
      .farm-meta strong { color: #e2e8f0; }
      .farm-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .farm-act-btn {
        background: rgba(0, 70, 132, 0.9); color: #fff; border: 1px solid rgba(147, 197, 253, 0.4);
        border-radius: 7px; padding: 5px 9px; font-size: 0.7rem; font-weight: 700; cursor: pointer;
      }
      .farm-act-btn.gold { background: #fdb927; color: #06142c; border-color: #fdb927; }
      .farm-act-btn:hover { filter: brightness(1.09); }
    `;
    document.head.appendChild(style);
  }

  function _clearCesiumOverlays() {
    const viewer = window.GEO?.getViewer?.();
    if (!viewer) return;
    while (_cesiumEntities.length) {
      try { viewer.entities.remove(_cesiumEntities.pop()); } catch (_) {}
    }
    try { viewer.scene.requestRender(); } catch (_) {}
  }

  function _drawCesiumFarmPlots() {
    const viewer = window.GEO?.getViewer?.();
    if (!viewer || typeof Cesium === 'undefined') return;
    _clearCesiumOverlays();

    for (const p of FARM_PLOTS) {
      const flatCoords = [];
      p.polygon.forEach(([lng, lat]) => { flatCoords.push(lng, lat); });
      const col = Cesium.Color.fromCssColorString(p.colorHex);

      const polyEnt = viewer.entities.add({
        id: `farm_poly_${p.id}`,
        name: `${p.code}: ${p.name}`,
        polygon: {
          hierarchy: Cesium.Cartesian3.fromDegreesArray(flatCoords),
          material: col.withAlpha(p.available ? 0.34 : 0.24),
          outline: true,
          outlineColor: col.withAlpha(0.95),
          outlineWidth: 2,
          classificationType: Cesium.ClassificationType.BOTH,
        },
        position: Cesium.Cartesian3.fromDegrees(p.lng, p.lat, 286),
        label: {
          text: `${p.code} · ${p.acres} ac\n${p.pi}`,
          font: '700 12px Inter, sans-serif',
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.fromCssColorString('#06142c'),
          outlineWidth: 3,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          showBackground: true,
          backgroundColor: Cesium.Color.fromCssColorString('#06142c').withAlpha(0.82),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance: new Cesium.NearFarScalar(180, 1.0, 2600, 0.45),
        },
      });
      _cesiumEntities.push(polyEnt);
    }
    try { viewer.scene.requestRender(); } catch (_) {}
  }

  function flyToFarm(lat = FARM_CENTER.lat, lng = FARM_CENTER.lng, heightM = 620) {
    const viewer = window.GEO?.getViewer?.();
    if (viewer && typeof Cesium !== 'undefined') {
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(lng, lat - 0.0022, heightM),
        orientation: {
          heading: Cesium.Math.toRadians(8),
          pitch: Cesium.Math.toRadians(-46),
          roll: 0,
        },
        duration: 1.6,
      });
    } else if (window.GEO?.focusSite) {
      window.GEO.focusSite('woodland-garden');
    }
  }

  function _draftCollaborate(itemName, personName, email) {
    const subj = encodeURIComponent(`NC A&T Aggie Vision Collaboration — ${itemName}`);
    const body = encodeURIComponent(
      `Hi ${personName},\n\nI saw "${itemName}" listed on the NC A&T Aggie Vision Research Farm & Equipment Hub and would love to explore a potential collaboration or shared access.\n\nBest regards,`
    );
    const mailto = `mailto:${email}?subject=${subj}&body=${body}`;
    window.open(mailto, '_blank');
    if (typeof showToast === 'function') {
      showToast(`Drafted intro email to ${personName} (${email})`, 'success');
    }
  }

  function _renderPanelBody() {
    if (!_panel) return;
    const body = _panel.querySelector('#farmHubBody');
    if (!body) return;

    _panel.querySelectorAll('.farm-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.farmTab === _activeTab);
    });

    if (_activeTab === 'equipment') {
      body.innerHTML = SHARED_EQUIPMENT.map((eq) => `
        <div class="farm-card" style="border-left-color:#38bdf8;">
          <div class="farm-card-top">
            <span class="farm-code">SHARED RESEARCH ASSET</span>
            <span class="farm-pill">${eq.status}</span>
          </div>
          <h4>${eq.name}</h4>
          <div class="farm-meta">
            <strong>Custodian:</strong> ${eq.custodian}<br>
            <strong>Location:</strong> ${eq.location}<br>
            ${eq.specs}
          </div>
          <div class="farm-actions">
            <button type="button" class="farm-act-btn gold" data-collab-name="${eq.name}" data-collab-pi="${eq.custodian}" data-collab-email="${eq.email}">Request / Collaborate</button>
          </div>
        </div>
      `).join('');
    } else {
      const list = _activeTab === 'open' ? FARM_PLOTS.filter((p) => p.available) : FARM_PLOTS;
      body.innerHTML = list.map((p) => `
        <div class="farm-card" style="border-left-color:${p.colorHex};">
          <div class="farm-card-top">
            <span class="farm-code">${p.code} · ${p.acres.toFixed(2)} AC</span>
            <span class="farm-pill ${p.available ? 'open' : ''}">${p.status}</span>
          </div>
          <h4>${p.name}</h4>
          <div class="farm-meta">
            <strong>PI / Lead:</strong> ${p.pi} (${p.dept})<br>
            <strong>Focus:</strong> ${p.crop}<br>
            <strong>Sensors:</strong> ${p.sensors}
          </div>
          <div class="farm-actions">
            <button type="button" class="farm-act-btn" data-fly-lat="${p.lat}" data-fly-lng="${p.lng}">Fly to Plot</button>
            <button type="button" class="farm-act-btn gold" data-collab-name="${p.code} — ${p.name}" data-collab-pi="${p.pi}" data-collab-email="${p.email}">${p.available ? 'Request Plot' : 'Collaborate'}</button>
            ${p.siteConfigId ? `<button type="button" class="farm-act-btn" data-open-design="${p.siteConfigId}">Design in AVA</button>` : ''}
          </div>
        </div>
      `).join('');
    }

    body.querySelectorAll('[data-fly-lat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        flyToFarm(parseFloat(btn.dataset.flyLat), parseFloat(btn.dataset.flyLng), 430);
      });
    });
    body.querySelectorAll('[data-collab-email]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _draftCollaborate(btn.dataset.collabName, btn.dataset.collabPi, btn.dataset.collabEmail);
      });
    });
    body.querySelectorAll('[data-open-design]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof window.openDesignSheet === 'function') window.openDesignSheet(btn.dataset.openDesign);
      });
    });
  }

  function _ensurePanel() {
    if (_panel) return _panel;
    _injectStyles();
    const host = document.getElementById('canvasMain') || document.body;
    _panel = document.createElement('section');
    _panel.id = 'farmPlotsHubPanel';
    _panel.className = 'farm-hub-panel hidden';
    _panel.setAttribute('aria-label', 'NC A&T Research Farm Plots and Shared Equipment');
    _panel.innerHTML = `
      <div class="farm-hub-head">
        <div>
          <h3>NC A&amp;T Research Farm &amp; Shared Equipment</h3>
          <p>Aggie Vision · Live Plot Allocation, PI Directory &amp; Shared CAES/NRED Lab Assets</p>
        </div>
        <button type="button" class="farm-hub-close" id="btnCloseFarmHub" aria-label="Close Farm Plots Hub">&times;</button>
      </div>
      <div class="farm-hub-tabs" role="tablist">
        <button type="button" class="farm-tab-btn active" data-farm-tab="plots">All Plots (${FARM_PLOTS.length})</button>
        <button type="button" class="farm-tab-btn" data-farm-tab="open">Open Plots (1)</button>
        <button type="button" class="farm-tab-btn" data-farm-tab="equipment">Lab Equip (${SHARED_EQUIPMENT.length})</button>
      </div>
      <div class="farm-hub-body" id="farmHubBody"></div>
    `;
    host.appendChild(_panel);

    _panel.querySelector('#btnCloseFarmHub')?.addEventListener('click', () => setOpen(false));
    _panel.querySelectorAll('.farm-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeTab = btn.dataset.farmTab;
        _renderPanelBody();
      });
    });
    _renderPanelBody();
    return _panel;
  }

  function setOpen(open) {
    _ensurePanel();
    _open = Boolean(open);
    if (_open) {
      if (window.TWIN_3D && typeof window.TWIN_3D.closePanel === 'function') window.TWIN_3D.closePanel();
      if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.closePanel === 'function') window.TWIN_LAYERS.closePanel();
    }
    _panel.classList.toggle('hidden', !_open);
    const btn = document.getElementById('btnFarmPlotsHub');
    if (btn) {
      btn.classList.toggle('is-active', _open);
      btn.setAttribute('aria-pressed', String(_open));
    }
    if (_open) {
      _drawCesiumFarmPlots();
      flyToFarm(FARM_CENTER.lat, FARM_CENTER.lng, 680);
    } else {
      _clearCesiumOverlays();
    }
  }

  function togglePanel() {
    setOpen(!_open);
  }

  return {
    togglePanel,
    setOpen,
    flyToFarm,
    FARM_PLOTS,
    SHARED_EQUIPMENT,
  };
})();
