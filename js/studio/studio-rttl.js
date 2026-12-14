// js/studio/studio-rttl.js
// Main orchestrator for ReThinking The Leaf — 66.1-Acre 3D Estate Studio.
// Powers Orbit 3D, True-Scale 2D Ortho Master Plan, First-Person Walk,
// 4 co-registered GIS drapes, live parcel/constraint checks, 1-click presets,
// and secure 1-click 3D Viewport -> AVA Gemini AI Architectural Renderer.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RttlTerrainSystem } from './studio-rttl-terrain.js';
import { RTTL_CATALOG, RttlEstateKit } from './studio-rttl-kit.js';

const IMAGE_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3-pro-image',
  'gemini-2.5-flash-image'
];

class RttlStudioApp {
  constructor() {
    this.canvas = document.getElementById('studioCanvas');
    this.mode = '3d'; // '3d' | 'ortho' | 'walk'
    this.activeTool = null; // null = Select/Orbit, else typeId from RTTL_CATALOG
    this.placementRotDeg = 0;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fc4e6);
    this.scene.fog = new THREE.FogExp2(0xc9dff2, 0.00042);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const aspect = Math.max(1, this.canvas.clientWidth) / Math.max(1, this.canvas.clientHeight);
    this.perspCamera = new THREE.PerspectiveCamera(46, aspect, 1.0, 5500);
    this.orthoFrustum = 1040;
    this.orthoCamera = new THREE.OrthographicCamera(
      (-this.orthoFrustum * aspect) / 2, (this.orthoFrustum * aspect) / 2,
      this.orthoFrustum / 2, -this.orthoFrustum / 2,
      1, 4000
    );
    this.orthoCamera.position.set(0, 1200, 0);
    this.orthoCamera.up.set(0, 0, -1);
    this.orthoCamera.lookAt(0, 0, 0);
    this.activeCamera = this.perspCamera;

    this.controls = new OrbitControls(this.perspCamera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 1750;

    this._setupLights();

    this.terrain = new RttlTerrainSystem(this.scene);
    this.kit = new RttlEstateKit(this.scene, this.terrain, (rec, action) => this._onKitChanged(rec, action));

    this.raycaster = new THREE.Raycaster();
    this.pointerDownPos = { x: 0, y: 0 };
    this.walkKeys = {};
    this.walkYaw = 0;
    this.walkPitch = -0.08;
    this.walkDragging = false;
    this.walkLastPtr = { x: 0, y: 0 };

    this.lastBeforeUrl = null;
    this.lastAfterUrl = null;
    this.isRendering = false;
    this._lastTime = performance.now();
  }

  _setupLights() {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b4d2e, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 1.95);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 2200;
    const d = 620;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.setSunHour(15.2);
  }

  setSunHour(hour) {
    const h = Math.max(6.5, Math.min(19.0, Number(hour) || 15.2));
    // Solar arc from East (+X) through South (+Z) to West (-X)
    const frac = (h - 6.0) / 13.0;
    const elev = Math.sin(frac * Math.PI) * 1.12 + 0.14;
    const az = (frac - 0.5) * Math.PI * 1.15;
    const dist = 760;
    this.sunLight.position.set(
      -Math.sin(az) * Math.cos(elev) * dist,
      Math.sin(elev) * dist,
      Math.cos(az) * Math.cos(elev) * dist
    );
    const warm = 1 - Math.sin(frac * Math.PI);
    this.sunLight.color.setHSL(0.10 - warm * 0.04, 0.25 + warm * 0.45, 0.94 - warm * 0.12);
    this.sunLight.intensity = 1.2 + Math.sin(frac * Math.PI) * 0.9;
    this.scene.background.setHSL(0.58 - warm * 0.06, 0.52, 0.74 - warm * 0.18);
    this.scene.fog.color.copy(this.scene.background);

    const hh = Math.floor(h);
    const mm = String(Math.round((h - hh) * 60)).padStart(2, '0');
    const ampm = hh >= 12 ? 'PM' : 'AM';
    const h12 = ((hh + 11) % 12) + 1;
    const lbl = document.getElementById('sunTimeLabel');
    if (lbl) lbl.textContent = `${h12}:${mm} ${ampm}`;
  }

  async init() {
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._bindUI();

    try {
      await this.terrain.load((pct, msg) => this._setLoading(pct, msg));
      this.landmarks = this.terrain.getLandmarks();
      this.kit.loadPreset('full-masterplan');
      this.goToCamera('whole-estate');
      this._updateHudMetrics();

      this._setLoading(100, '66.1-Acre ReThinking The Leaf Estate Twin Ready');
      setTimeout(() => {
        document.getElementById('loadingOverlay')?.classList.add('hidden');
      }, 220);
    } catch (err) {
      console.error('[RTTL Studio] Load error:', err);
      this._setLoading(100, `Error: ${err.message}`);
    }

    this._animate();
  }

  _setLoading(pct, msg) {
    const bar = document.getElementById('loadingBar');
    const pctEl = document.getElementById('loadingPct');
    const sub = document.getElementById('loadingSub');
    if (bar) bar.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
    if (sub && msg) sub.textContent = msg;
  }

  _resize() {
    const wrap = document.getElementById('studioCanvasWrap');
    if (!wrap) return;
    const w = Math.max(1, wrap.clientWidth);
    const h = Math.max(1, wrap.clientHeight);
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();
    this.orthoCamera.left = (-this.orthoFrustum * aspect) / 2;
    this.orthoCamera.right = (this.orthoFrustum * aspect) / 2;
    this.orthoCamera.top = this.orthoFrustum / 2;
    this.orthoCamera.bottom = -this.orthoFrustum / 2;
    this.orthoCamera.updateProjectionMatrix();
  }

  setMode(newMode) {
    this.mode = newMode;
    const btn3d = document.getElementById('btnMode3D');
    const btnOrtho = document.getElementById('btnModeOrtho');
    const btnWalk = document.getElementById('btnWalkMode');
    [btn3d, btnOrtho, btnWalk].forEach(b => { b?.classList.remove('active'); b?.setAttribute('aria-pressed', 'false'); });

    if (newMode === 'ortho') {
      btnOrtho?.classList.add('active');
      btnOrtho?.setAttribute('aria-pressed', 'true');
      this.activeCamera = this.orthoCamera;
      this.controls.object = this.orthoCamera;
      this.controls.enableRotate = false;
      this.controls.target.set(0, 0, 0);
      this.orthoCamera.position.set(0, 1200, 0);
      this.orthoCamera.up.set(0, 0, -1);
      this.orthoCamera.zoom = 1.0;
      this.orthoCamera.updateProjectionMatrix();
      this.controls.update();
      this.showToast('2D True-Scale Orthographic Master Plan (North Up)', 'info');
    } else if (newMode === 'walk') {
      btnWalk?.classList.add('active');
      btnWalk?.setAttribute('aria-pressed', 'true');
      this.activeCamera = this.perspCamera;
      this.controls.enabled = false;
      const b = this.landmarks?.barn || new THREE.Vector3(60, 20, 60);
      this.perspCamera.position.set(b.x - 28, this.terrain.sampleWorldY(b.x - 28, b.z + 24) + 2.2, b.z + 24);
      this.walkYaw = -0.65;
      this.walkPitch = -0.05;
      this.showToast('Walk Mode: WASD / Arrows to move, drag to look across the 66 acres', 'info');
    } else {
      btn3d?.classList.add('active');
      btn3d?.setAttribute('aria-pressed', 'true');
      this.activeCamera = this.perspCamera;
      this.controls.enabled = true;
      this.controls.object = this.perspCamera;
      this.controls.enableRotate = true;
      this.controls.update();
    }
  }

  goToCamera(preset) {
    if (!this.landmarks) return;
    if (preset === 'ortho-plan') {
      this.setMode('ortho');
      return;
    }
    this.setMode('3d');
    const L = this.landmarks;
    if (preset === 'whole-estate') {
      this.perspCamera.position.set(440, 420, 560);
      this.controls.target.copy(L.estateCenter);
    } else if (preset === 'halifax-arrival') {
      this.perspCamera.position.set(L.halifaxEntry.x + 210, L.halifaxEntry.y + 95, L.halifaxEntry.z - 120);
      this.controls.target.set(L.barn.x - 40, L.barn.y + 8, L.barn.z - 60);
    } else if (preset === 'barn-hub') {
      this.perspCamera.position.set(L.barn.x + 115, L.barn.y + 72, L.barn.z + 125);
      this.controls.target.set(L.barn.x - 25, L.barn.y + 4, L.barn.z + 10);
    } else if (preset === 'north-ridge') {
      this.perspCamera.position.set(L.northRidge.x + 170, L.northRidge.y + 95, L.northRidge.z + 190);
      this.controls.target.copy(L.northRidge);
    } else if (preset === 'south-wetland') {
      this.perspCamera.position.set(L.southWetland.x + 140, L.southWetland.y + 70, L.southWetland.z + 150);
      this.controls.target.copy(L.southWetland);
    }
    this.controls.update();
  }

  _bindUI() {
    // Projection switcher
    document.getElementById('btnMode3D')?.addEventListener('click', () => this.setMode('3d'));
    document.getElementById('btnModeOrtho')?.addEventListener('click', () => this.setMode('ortho'));
    document.getElementById('btnWalkMode')?.addEventListener('click', () => this.setMode('walk'));

    // Drawer toggle
    document.getElementById('btnToggleDrawer')?.addEventListener('click', () => {
      const dr = document.getElementById('studioDrawer');
      const open = !dr?.classList.contains('collapsed');
      dr?.classList.toggle('collapsed', open);
      document.getElementById('btnToggleDrawer')?.setAttribute('aria-expanded', String(!open));
      setTimeout(() => this._resize(), 220);
    });

    // Camera preset buttons
    document.querySelectorAll('[data-cam]').forEach(btn => {
      btn.addEventListener('click', () => this.goToCamera(btn.dataset.cam));
    });

    // GIS Drape Switcher
    document.querySelectorAll('[data-drape]').forEach(btn => {
      btn.addEventListener('click', async () => {
        document.querySelectorAll('[data-drape]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        await this.terrain.setDrapeMode(btn.dataset.drape);
        this.showToast(`Drape switched to ${btn.textContent.trim()}`, 'info');
      });
    });

    // 3D Layer toggles
    const layerMap = {
      chkLayerParcel: 'parcel',
      chkLayerContours: 'contours',
      chkLayerDrainage: 'drainage',
      chkLayerConstraints: 'constraints',
      chkLayerSuitability: 'suitability',
      chkLayerExisting: 'existing',
      chkLayerForest: 'forest'
    };
    Object.entries(layerMap).forEach(([elId, layerKey]) => {
      document.getElementById(elId)?.addEventListener('change', (e) => {
        this.terrain.setLayerVisible(layerKey, e.target.checked);
      });
    });

    // Relief exaggeration & sun sliders
    document.getElementById('reliefSlider')?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      const lbl = document.getElementById('reliefLabel');
      if (lbl) lbl.textContent = `${val.toFixed(1)}x`;
      this.terrain.setReliefExaggeration(val);
      this.kit.regroundAll();
    });
    document.getElementById('sunSlider')?.addEventListener('input', (e) => this.setSunHour(e.target.value));

    // Build Estate Kit buttons
    const kitGrid = document.getElementById('rttlKitGrid');
    if (kitGrid) {
      kitGrid.innerHTML = RTTL_CATALOG.map(item => `
        <button type="button" class="rttl-kit-btn" data-kit="${item.id}" title="${item.desc} ($${item.cost.toLocaleString()})">
          <span class="rttl-kit-name">${item.shortLabel}</span>
          <span class="rttl-kit-meta">$${Math.round(item.cost / 1000)}K · +${item.sitesPts} pts</span>
        </button>
      `).join('');
      kitGrid.querySelectorAll('[data-kit]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.kit;
          this.activeTool = (this.activeTool === id) ? null : id;
          kitGrid.querySelectorAll('[data-kit]').forEach(b => b.classList.toggle('active', b.dataset.kit === this.activeTool));
          const hint = document.getElementById('kitPlacementHint');
          if (hint) {
            hint.textContent = this.activeTool
              ? `Click anywhere on the 66.1-acre terrain to place ${this.kit.getSpec(this.activeTool)?.label}. Press Q/E to rotate, Esc to exit.`
              : 'Click an element below, then click the 3D terrain to place it inside the 66.1-acre parcel.';
          }
          this.canvas.style.cursor = this.activeTool ? 'crosshair' : 'grab';
        });
      });
    }

    // 1-click 66-acre master plan presets
    document.querySelectorAll('[data-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.kit.loadPreset(btn.dataset.preset);
        this.showToast(`Loaded 66.1-acre preset: ${btn.textContent.trim()}`, 'success');
      });
    });

    document.getElementById('btnRotateLeft')?.addEventListener('click', () => this.kit.rotateSelected(-15));
    document.getElementById('btnRotateRight')?.addEventListener('click', () => this.kit.rotateSelected(15));
    document.getElementById('btnDeleteSelected')?.addEventListener('click', () => {
      if (this.kit.deleteSelected()) this.showToast('Removed selected element', 'info');
    });
    document.getElementById('btnClearEstate')?.addEventListener('click', () => {
      this.kit.clearAll();
      this.showToast('Cleared placed estate program (existing barn & forest preserved)', 'info');
    });

    // Snapshot & AVA AI Render
    document.getElementById('btnSnapshot')?.addEventListener('click', () => this.downloadSnapshot());
    document.getElementById('btnRenderAVA')?.addEventListener('click', () => this.renderInAva());
    document.getElementById('btnRunAvaRender')?.addEventListener('click', () => this.renderInAva());

    // Compare Modal bindings
    const slider = document.getElementById('compareSlider');
    slider?.addEventListener('input', () => {
      const pct = Number(slider.value);
      const clip = document.getElementById('compareBeforeClip');
      const div = document.getElementById('compareDivider');
      if (clip) clip.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
      if (div) div.style.left = `${pct}%`;
    });
    document.getElementById('btnCloseCompare')?.addEventListener('click', () => {
      document.getElementById('avaCompareModal')?.classList.add('hidden');
    });
    document.getElementById('btnOpenCompare')?.addEventListener('click', () => {
      if (this.lastAfterUrl) document.getElementById('avaCompareModal')?.classList.remove('hidden');
    });
    document.getElementById('btnModalDownload')?.addEventListener('click', () => this.downloadAvaRender());
    document.getElementById('btnDownloadRender')?.addEventListener('click', () => this.downloadAvaRender());

    // Canvas pointer interaction (place/select + walk look)
    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.mode === 'walk') {
        this.walkDragging = true;
        this.walkLastPtr = { x: e.clientX, y: e.clientY };
      }
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'walk' && this.walkDragging) {
        this.walkYaw -= (e.clientX - this.walkLastPtr.x) * 0.004;
        this.walkPitch = Math.max(-0.65, Math.min(0.65, this.walkPitch - (e.clientY - this.walkLastPtr.y) * 0.003));
        this.walkLastPtr = { x: e.clientX, y: e.clientY };
      }
    });
    window.addEventListener('pointerup', () => { this.walkDragging = false; });

    this.canvas.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 6) return;
      if (this.mode === 'walk') return;
      this._handleCanvasClick(e);
    });

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      this.walkKeys[e.code] = true;
      if (e.key === 'Escape') {
        this.activeTool = null;
        document.querySelectorAll('[data-kit]').forEach(b => b.classList.remove('active'));
        this.canvas.style.cursor = 'grab';
      } else if (e.key.toLowerCase() === 'q') {
        this.kit.rotateSelected(-15);
      } else if (e.key.toLowerCase() === 'e') {
        this.kit.rotateSelected(15);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        this.kit.deleteSelected();
      }
    });
    window.addEventListener('keyup', (e) => { this.walkKeys[e.code] = false; });
  }

  _handleCanvasClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.activeCamera);

    if (this.activeTool && this.terrain.terrainMesh) {
      const hits = this.raycaster.intersectObject(this.terrain.terrainMesh, false);
      if (hits.length) {
        const pt = hits[0].point;
        const rec = this.kit.placeAtWorld(this.activeTool, pt.x, pt.z, (this.placementRotDeg * Math.PI) / 180);
        if (rec) {
          if (rec.validation.warnings.length) {
            this.showToast(`${rec.spec.shortLabel} placed (Elev ${rec.validation.elevFt} ft) — GIS Note: ${rec.validation.warnings[0]}`, 'warn');
          } else {
            this.showToast(`Placed ${rec.spec.shortLabel} inside 66.1-acre parcel (Elev ${rec.validation.elevFt} ft)`, 'success');
          }
        }
      }
      return;
    }

    // Select placed item
    const kitHits = this.raycaster.intersectObjects(this.kit.group.children, true);
    if (kitHits.length) {
      const uid = kitHits[0].object.userData?.rttlUid;
      if (uid) {
        const rec = this.kit.select(uid);
        this._renderSelectionCard(rec);
        return;
      }
    }
    this.kit.select(null);
    this._renderSelectionCard(null);
  }

  _onKitChanged(rec) {
    this._updateHudMetrics();
    this._renderSelectionCard(this.kit.placed.find(p => p.uid === this.kit.selectedUid) || rec);
  }

  _updateHudMetrics() {
    const m = this.kit.getMetrics();
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('hudPlacedCount', `${m.count} items · ${m.activeAcres} ac`);
    set('hudSitesEst', `${m.sitesScore} / 200 (${m.tier})`);
    set('hudCostEst', m.grandTotal > 0 ? `$${m.grandTotal.toLocaleString()}` : '$0');
    set('hudGisFlags', m.warningsCount === 0 ? 'All Clear' : `${m.warningsCount} GIS Check${m.warningsCount > 1 ? 's' : ''}`);
  }

  _renderSelectionCard(rec) {
    const box = document.getElementById('selectionInfo');
    if (!box) return;
    if (!rec) {
      box.innerHTML = '<div class="sel-empty">Click any placed estate structure to inspect its elevation, GIS suitability &amp; cost, or select a kit element to place.</div>';
      return;
    }
    const v = rec.validation;
    const badgeColor = v.status === 'error' ? '#ef4444' : v.status === 'warn' ? '#f59e0b' : '#22c55e';
    const badgeTxt = v.status === 'error' ? 'OUTSIDE PARCEL' : v.status === 'warn' ? 'GIS CAUTION' : 'SUITABLE ZONE';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="font-size:13px;color:#fff;">${rec.spec.label}</strong>
        <span style="font-size:10px;padding:2px 7px;border-radius:999px;background:${badgeColor}28;border:1px solid ${badgeColor};color:${badgeColor};font-weight:700;">${badgeTxt}</span>
      </div>
      <div style="font-size:11.5px;color:#cbd5e1;margin-top:4px;">Elev: <strong>${v.elevFt} ft</strong> · Est. $${rec.spec.cost.toLocaleString()} · +${rec.spec.sitesPts} SITES pts</div>
      ${v.warnings.length ? `<div style="font-size:11px;color:#fde68a;margin-top:4px;">${v.warnings.join(' · ')}</div>` : '<div style="font-size:11px;color:#86efac;margin-top:4px;">Cleanly sited inside Parcel 84-33 suitability zone.</div>'}
    `;
  }

  captureCleanFrame(maxW = 1280) {
    // Temporarily hide GIS constraint/suitability carpets & selection ring for pure architectural AI rendering
    const prevConstraints = this.terrain.layers.constraints.visible;
    const prevSuit = this.terrain.layers.suitability.visible;
    const prevContours = this.terrain.layers.contours.visible;
    const prevRing = this.kit._ringMesh?.visible;
    this.terrain.setLayerVisible('constraints', false);
    this.terrain.setLayerVisible('suitability', false);
    this.terrain.setLayerVisible('contours', false);
    if (this.kit._ringMesh) this.kit._ringMesh.visible = false;

    this.renderer.render(this.scene, this.activeCamera);

    const w = this.canvas.width;
    const h = this.canvas.height;
    const scale = Math.min(1, maxW / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(this.canvas, 0, 0, c.width, c.height);
    const dataUrl = c.toDataURL('image/jpeg', 0.90);

    this.terrain.setLayerVisible('constraints', prevConstraints);
    this.terrain.setLayerVisible('suitability', prevSuit);
    this.terrain.setLayerVisible('contours', prevContours);
    if (this.kit._ringMesh && prevRing !== undefined) this.kit._ringMesh.visible = prevRing;

    return { dataUrl, width: c.width, height: c.height };
  }

  downloadSnapshot() {
    this.renderer.render(this.scene, this.activeCamera);
    const url = this.canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `AVA-RTTL-66ac-3D-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    this.showToast('Saved 66.1-acre 3D viewport snapshot', 'success');
  }

  async renderInAva() {
    if (this.isRendering) return;
    this.isRendering = true;
    const promptInput = document.getElementById('avaPromptInput');
    const userPrompt = (promptInput?.value || '').trim();
    const statusBox = document.getElementById('avaRenderStatus');
    const statusText = document.getElementById('avaRenderStatusText');
    const runBtn = document.getElementById('btnRunAvaRender');
    if (statusBox) statusBox.classList.remove('hidden');
    if (statusText) statusText.textContent = 'Capturing clean 66.1-acre 3D view...';
    if (runBtn) runBtn.disabled = true;

    try {
      const snap = this.captureCleanFrame(1280);
      this.lastBeforeUrl = snap.dataUrl;
      const base64Jpeg = snap.dataUrl.split(',')[1];
      const isOrtho = this.mode === 'ortho';
      const summary = this.kit.getSceneSummary();

      const fullPrompt = isOrtho
        ? `You are AVA (Adaptive Visualization Assistant) by Think! Design and Planning, LLC.
TASK: Render this true-scale 2D top-down ORTHOGRAPHIC master plan of ReThinking The Leaf (66.1-acre agrotherapy, lavender & agritourism estate at 240 Halifax Road, Lawrenceville, VA — Parcel 84-33) into a crisp, photorealistic drone orthophoto master plan.
MODELED SCENE: ${summary}
CRITICAL LOCK: Keep the EXACT top-down orthographic projection, 66.1-acre parcel boundary shape, Halifax Road to the north/east, southern bottomland creek, mature pine & hardwood forest stands, and the exact positions & scales of every modeled high tunnel, purple lavender block, farm store barn, orchard, A-frame cabin, and wetland boardwalk. Remove any synthetic 3D curtain lines and replace them with subtle crisp natural property boundaries and lush Piedmont Virginia botanical realism. Zero floating text labels or callouts.
${userPrompt ? `ADDITIONAL USER DIRECTION: ${userPrompt}` : ''}`
        : `You are AVA (Adaptive Visualization Assistant), an architectural landscape visualization engine by Think! Design and Planning, LLC.
TASK: Transform this exact 3D aerial/perspective viewport of ReThinking The Leaf — a 66.1-acre regenerative agrotherapy, lavender & agritourism estate in Brunswick County, Virginia (USDA Zone 7b Piedmont) — into a breathtaking, hyperrealistic DSLR / Lumion-grade architectural photograph.
MODELED 66.1-ACRE ESTATE PROGRAM: ${summary}
STRICT 1:1 CAMERA & MASSING LOCK:
- Maintain the EXACT camera angle, horizon, rolling Piedmont topography, mature pine & hardwood forest stands, Halifax Road, existing weathered red-roof barn, and the exact positions/shapes of every modeled gothic-arch high tunnel, blooming purple lavender field, FSC timber A-frame cabin, farm store pavilion, pecan/pawpaw orchard, rainwater cisterns, and elevated cedar wetland boardwalk shown in the 3D frame.
- Replace the translucent 3D boundary curtain and GIS linework with realistic Virginia Piedmont meadows, gravel farm roads, natural woodland edges, warm late-afternoon golden sunlight, atmospheric depth, and authentic real-world botanical & timber textures.
- Do NOT invent huge skyscrapers, urban streets, or oversized figures. Pure unannotated photograph — zero text overlays or labels.
${userPrompt ? `ADDITIONAL USER DIRECTION: ${userPrompt}` : ''}`;

      const payload = {
        contents: [{
          parts: [
            { text: fullPrompt },
            { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } }
          ]
        }],
        generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
      };

      let imgData = null;
      let imgMime = 'image/png';
      let lastErr = null;
      for (const model of IMAGE_MODELS) {
        if (statusText) statusText.textContent = `Rendering 66.1-acre estate via AVA AI (${model})...`;
        try {
          const resp = await fetch('/.netlify/functions/gemini-image-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, payload })
          });
          const rawText = (await resp.text()).trim();
          const parsed = rawText ? JSON.parse(rawText) : {};
          if (!resp.ok || parsed.ok === false) throw new Error(parsed.error || `HTTP ${resp.status}`);
          for (const pt of (parsed.data?.candidates?.[0]?.content?.parts || [])) {
            if (pt.inlineData?.data) {
              imgData = pt.inlineData.data;
              imgMime = pt.inlineData.mimeType || 'image/png';
              break;
            }
          }
          if (imgData) break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!imgData) throw lastErr || new Error('No image returned from AVA renderer');

      this.lastAfterUrl = `data:${imgMime};base64,${imgData}`;
      const thumb = document.getElementById('avaPreviewThumb');
      const card = document.getElementById('avaPreviewCard');
      if (thumb) thumb.src = this.lastAfterUrl;
      if (card) card.classList.remove('hidden');

      const bImg = document.getElementById('compareBeforeImg');
      const aImg = document.getElementById('compareAfterImg');
      if (bImg) bImg.src = this.lastBeforeUrl;
      if (aImg) aImg.src = this.lastAfterUrl;
      document.getElementById('avaCompareModal')?.classList.remove('hidden');
      this.showToast('Photorealistic 66.1-acre AVA AI render complete!', 'success');
    } catch (err) {
      console.error('[RTTL AVA Render]', err);
      this.showToast(`AVA AI render failed: ${err.message}`, 'warn');
    } finally {
      this.isRendering = false;
      if (statusBox) statusBox.classList.add('hidden');
      if (runBtn) runBtn.disabled = false;
    }
  }

  downloadAvaRender() {
    if (!this.lastAfterUrl) return;
    const a = document.createElement('a');
    a.href = this.lastAfterUrl;
    a.download = `AVA-RTTL-66ac-Render-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    this.showToast('Downloaded photorealistic 66.1-acre render', 'success');
  }

  showToast(msg, type = 'info') {
    const stack = document.getElementById('studioToastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `studio-toast ${type}`;
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  _updateWalk(dt) {
    if (this.mode !== 'walk') return;
    const speed = (this.walkKeys.ShiftLeft || this.walkKeys.ShiftRight) ? 55 : 22;
    const fwd = new THREE.Vector3(-Math.sin(this.walkYaw), 0, -Math.cos(this.walkYaw));
    const right = new THREE.Vector3(Math.cos(this.walkYaw), 0, -Math.sin(this.walkYaw));
    const delta = new THREE.Vector3();
    if (this.walkKeys.KeyW || this.walkKeys.ArrowUp) delta.add(fwd);
    if (this.walkKeys.KeyS || this.walkKeys.ArrowDown) delta.sub(fwd);
    if (this.walkKeys.KeyD || this.walkKeys.ArrowRight) delta.add(right);
    if (this.walkKeys.KeyA || this.walkKeys.ArrowLeft) delta.sub(right);
    if (delta.lengthSq() > 0) {
      delta.normalize().multiplyScalar(speed * dt);
      this.perspCamera.position.x = Math.max(-340, Math.min(340, this.perspCamera.position.x + delta.x));
      this.perspCamera.position.z = Math.max(-460, Math.min(460, this.perspCamera.position.z + delta.z));
    }
    const groundY = this.terrain.sampleWorldY(this.perspCamera.position.x, this.perspCamera.position.z);
    this.perspCamera.position.y = groundY + 2.2;
    const look = new THREE.Vector3(
      this.perspCamera.position.x - Math.sin(this.walkYaw) * Math.cos(this.walkPitch) * 10,
      this.perspCamera.position.y + Math.sin(this.walkPitch) * 10,
      this.perspCamera.position.z - Math.cos(this.walkYaw) * Math.cos(this.walkPitch) * 10
    );
    this.perspCamera.lookAt(look);
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const now = performance.now();
    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;

    if (this.mode === 'walk') this._updateWalk(dt);
    else this.controls.update();

    this.terrain.update(dt);
    this.renderer.render(this.scene, this.activeCamera);
  }
}

const app = new RttlStudioApp();
window.__RTTL_STUDIO = app;
app.init();
