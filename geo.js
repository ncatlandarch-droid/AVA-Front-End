/* AVA V.4 — Campus Map  (triple-mode)
 *
 * MODE A — CesiumJS + Google Photorealistic 3D Tiles
 *   - True 3D photorealistic mesh, free-orbit camera
 *   - Fly to ground level anywhere on campus
 *   - Falls back to Cesium World Terrain + ESRI satellite if no Google key
 *   Requires: Cesium ion token (free at cesium.com/ion)
 *             Google Maps key with Map Tiles API enabled
 *
 * MODE B — Google Maps JS API  (tilt:45 fallback)
 *   - Photorealistic satellite + 45° 3D buildings
 *   - Elevation API, Places API scaffold
 *   Requires: Google Maps key only
 *
 * MODE C — Leaflet + ESRI satellite  (zero-config fallback)
 *   - No API key, no billing, always works
 *
 * Exposes: window.GEO
 *   GEO.init(mapsKey?, cesiumToken?)  load map
 *   GEO.focusSite(id)                 fly/pan to site
 *   GEO.resetView()                   zoom back to campus
 *   GEO.isReady()                     true once map mounted
 *   GEO.mode                          'cesium' | 'google' | 'leaflet' | null
 */

window.GEO = (() => {

  /* ── Shared constants ─────────────────────────────────── */
  const CAMPUS_CENTER = { lat: 36.0730, lng: -79.7750 };
  // NC A&T elevation ~270m above WGS84 ellipsoid
  const CAMPUS_ALT    = 270;
  const SITE_H        = CAMPUS_ALT + 90;    // ~90m above campus

  const CAMPUS_ZOOM_G = 17;
  const SITE_ZOOM_G   = 19;
  const CAMPUS_ZOOM_L = 17;
  const SITE_ZOOM_L   = 19;

  /* ── State ────────────────────────────────────────────── */
  let _mode       = null;
  let _mapsKey    = null;   // stored for lazy Google Maps init
  let _cesiumToken = null;  // stored for mode restore
  let _savedCesiumView = null;  // camera state saved when auto-switching to Google Maps

  // Cesium
  let _cemViewer          = null;
  let _cemGoogleTileset   = null;   // Google Photorealistic 3D Tiles reference
  let _cemEntities        = {};
  let _cemActivePopupSiteId = null;

  // Google Maps
  let _gmMap      = null;
  let _gmMarkers  = {};
  let _gmInfoWin  = {};
  let _elevSvc    = null;
  let _placesSvc  = null;

  // Leaflet
  let _lfMap      = null;
  let _lfMarkers  = {};

  // ── Pix4D Drone Scan Layers (Cesium ion assets) ──────────
  // Uploaded from Dr. Momtanu Chakraborty's May 30, 2026 drone flight
  const PIX4D_ASSETS = {
    'inspiration-courtyard': {
      pointCloud:  5075855,   // 3D Tiles — dense point cloud
      mesh:        5075914,   // 3D Tiles — textured photogrammetry mesh
      dsm:         5075858,   // Terrain — digital surface model
      orthomosaic: 5075860,   // Imagery — aerial orthomosaic
    }
  };
  let _droneLayers = {
    pointCloud:  null,   // Cesium3DTileset
    mesh:        null,   // Cesium3DTileset (textured photogrammetry)
    orthomosaic: null,   // ImageryLayer
    dsm:         null,   // TerrainProvider (stored but not auto-swapped)
    visible:     false,
    siteId:      null
  };

  /* ── Public API ───────────────────────────────────────── */

  function init(mapsKey, cesiumToken) {
    if (_mode) return;
    _mapsKey     = mapsKey    || null;
    _cesiumToken = cesiumToken || null;
    if (cesiumToken) {
      _mode = 'cesium';
      _loadCesium(mapsKey, cesiumToken);
    } else if (mapsKey) {
      _mode = 'google';
      _loadGoogleMaps(mapsKey);
    } else {
      _mode = 'leaflet';
      _initLeaflet();
    }
  }

  /**
   * Switch between 'cesium' and 'google' map views.
   * Both containers coexist in the DOM; we show/hide as needed.
   * Google Maps is lazy-loaded on first switch.
   */
  function switchMode(targetMode) {
    if (targetMode === _mode) return;
    const canvas = document.getElementById('three-canvas');
    if (!canvas) return;

    if (targetMode === 'google') {
      if (!_mapsKey) {
        if (typeof showToast === 'function') showToast('Google Maps API key required', 'error');
        return;
      }
      // Hide Cesium
      const cemDiv = document.getElementById('cesium-container');
      const credDiv = document.getElementById('cem-credits');
      if (cemDiv) cemDiv.style.display = 'none';
      if (credDiv) credDiv.style.display = 'none';
      _cemHidePopup();

      // Lazy-init Google Maps if first time
      if (!_gmMap) {
        _loadGoogleMaps(_mapsKey);
      } else {
        const gmDiv = document.getElementById('google-map');
        if (gmDiv) gmDiv.style.display = 'block';
        google.maps.event.trigger(_gmMap, 'resize');
      }
      _mode = 'google';
      _updateViewToggleBtn();
      if (typeof showToast === 'function') showToast('Plan View — Google Maps satellite', 'info');

    } else if (targetMode === 'cesium') {
      if (!_cemViewer) return;

      // Capture Google Maps / Street View position before hiding
      let syncLat = CAMPUS_CENTER.lat, syncLng = CAMPUS_CENTER.lng;
      let syncHeight = 1200, syncHeading = 0, syncPitch = -45;
      let fromStreetView = false;

      if (_gmMap) {
        const sv = _gmMap.getStreetView();
        if (sv && sv.getVisible()) {
          // ── Street View active: capture panorama POV ──
          fromStreetView = true;
          const svPos = sv.getPosition();
          if (svPos) { syncLat = svPos.lat(); syncLng = svPos.lng(); }
          const pov = sv.getPov();
          syncHeading = pov?.heading || 0;
          syncPitch   = pov?.pitch   || 0;
          // Eye-level height: campus elevation + ~2m standing height
          syncHeight  = CAMPUS_ALT + 2;
          // Close Street View before switching
          sv.setVisible(false);
        } else {
          // ── Normal map view: capture center + zoom ──
          const c = _gmMap.getCenter();
          if (c) { syncLat = c.lat(); syncLng = c.lng(); }
          const z = _gmMap.getZoom() || 17;
          syncHeight = Math.max(200, Math.min(50000, 10 * Math.pow(2, 26 - z)));
        }
      }

      // Hide Google Maps
      const gmDiv = document.getElementById('google-map');
      if (gmDiv) gmDiv.style.display = 'none';

      // Show Cesium
      const cemDiv = document.getElementById('cesium-container');
      const credDiv = document.getElementById('cem-credits');
      if (cemDiv) cemDiv.style.display = 'block';
      if (credDiv) credDiv.style.display = 'block';

      // Fly Cesium camera to the synced location
      _cemViewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(syncLng, syncLat, syncHeight),
        orientation: {
          heading: Cesium.Math.toRadians(syncHeading),
          pitch:   Cesium.Math.toRadians(syncPitch),
          roll:    0
        },
        duration: fromStreetView ? 0.8 : 1.5
      });

      _mode = 'cesium';
      _updateViewToggleBtn();
      _hideBackTo3DBtn();
      if (typeof showToast === 'function') showToast('Switched to Cesium 3D view', 'info');
    }
  }

  let _viewToggleBtn = null;
  function _updateViewToggleBtn() {
    if (!_viewToggleBtn) return;
    if (_mode === 'cesium') {
      _viewToggleBtn.innerHTML = `<span style="font-family:'Material Symbols Outlined';font-size:15px;font-weight:400">map</span>Google Maps`;
    } else {
      _viewToggleBtn.innerHTML = `<span style="font-family:'Material Symbols Outlined';font-size:15px;font-weight:400">view_in_ar</span>Cesium 3D`;
    }
  }

  /** Floating 'Back to 3D' button shown when in Google Maps mode */
  function _showBackTo3DBtn() {
    let btn = document.getElementById('backTo3DBtn');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'backTo3DBtn';
      btn.style.cssText = [
        'position:absolute','top:8px','left:50%','transform:translateX(-50%)',
        'z-index:60','pointer-events:auto',
        'background:linear-gradient(135deg,#004684,#002B52)','color:#fff',
        'border:2px solid rgba(253,185,39,0.6)','border-radius:12px',
        'padding:10px 22px','font-family:inherit','font-size:13px','font-weight:700',
        'cursor:pointer','backdrop-filter:blur(8px)',
        'display:flex','align-items:center','gap:8px',
        'box-shadow:0 4px 20px rgba(0,0,0,0.4)','transition:all 0.2s',
        'animation:backTo3DPulse 2s ease-in-out infinite'
      ].join(';');
      btn.innerHTML = `<span class="material-symbols-outlined" style="font-size:18px">view_in_ar</span>Return to 3D View`;
      btn.onmouseenter = () => { btn.style.background = 'linear-gradient(135deg,#FDB927,#e6a520)'; btn.style.color = '#002B52'; };
      btn.onmouseleave = () => { btn.style.background = 'linear-gradient(135deg,#004684,#002B52)'; btn.style.color = '#fff'; };
      btn.addEventListener('click', () => switchMode('cesium'));

      // Add pulse animation
      if (!document.getElementById('backTo3DStyle')) {
        const style = document.createElement('style');
        style.id = 'backTo3DStyle';
        style.textContent = `@keyframes backTo3DPulse { 0%,100% { box-shadow:0 4px 20px rgba(0,0,0,0.4); } 50% { box-shadow:0 4px 30px rgba(253,185,39,0.5); } }`;
        document.head.appendChild(style);
      }
      document.getElementById('three-canvas')?.appendChild(btn);
    }
    btn.style.display = 'flex';
  }

  function _hideBackTo3DBtn() {
    const btn = document.getElementById('backTo3DBtn');
    if (btn) btn.style.display = 'none';
  }

  function focusSite(siteId) {
    if (_mode === 'cesium')  _cemFocusSite(siteId);
    else if (_mode === 'google')  _gmFocusSite(siteId);
    else if (_mode === 'leaflet') _lfFocusSite(siteId);
  }

  function resetView() {
    if (_mode === 'cesium')  _cemResetView();
    else if (_mode === 'google')  _gmResetView();
    else if (_mode === 'leaflet') _lfResetView();
  }

  function isReady() {
    if (_mode === 'cesium')  return !!_cemViewer;
    if (_mode === 'google')  return !!_gmMap;
    return !!_lfMap;
  }

  /* ════════════════════════════════════════════════════════
     MODE A — CESIUM 3D
  ════════════════════════════════════════════════════════ */

  // Phones and small tablets have far less graphics memory than a laptop: lighter 3D settings there.
  const _IS_PHONE = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820);

  function _loadCesium(mapsKey, cesiumToken) {
    if (window.Cesium) { _cemOnLoaded(mapsKey, cesiumToken); return; }

    const CESIUM_VER = '1.147';
    if (!document.getElementById('cesium-css')) {
      const link  = document.createElement('link');
      link.id     = 'cesium-css';
      link.rel    = 'stylesheet';
      link.href   = `https://cesium.com/downloads/cesiumjs/releases/${CESIUM_VER}/Build/Cesium/Widgets/widgets.css`;
      document.head.appendChild(link);
    }
    const script    = document.createElement('script');
    script.src      = `https://cesium.com/downloads/cesiumjs/releases/${CESIUM_VER}/Build/Cesium/Cesium.js`;
    script.onload   = () => _cemOnLoaded(mapsKey, cesiumToken);
    script.onerror  = () => {
      console.error('[AVA GEO] CesiumJS load failed — falling back to Leaflet');
      _mode = 'leaflet';
      _initLeaflet();
    };
    document.head.appendChild(script);
  }

  async function _cemOnLoaded(mapsKey, cesiumToken) {
    const canvas      = document.getElementById('three-canvas');
    const placeholder = document.getElementById('canvasPlaceholder');
    if (!canvas) return;

    try {
      Cesium.Ion.defaultAccessToken = cesiumToken;

      // Container div
      const mapDiv = document.createElement('div');
      mapDiv.id    = 'cesium-container';
      mapDiv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
      canvas.appendChild(mapDiv);

      // Credit container (required by Cesium/Google ToS — positioned unobtrusively)
      const creditDiv = document.createElement('div');
      creditDiv.id    = 'cem-credits';
      creditDiv.style.cssText = 'position:absolute;bottom:4px;left:4px;z-index:5;pointer-events:none';
      canvas.appendChild(creditDiv);

      _cemViewer = new Cesium.Viewer(mapDiv, {
        baseLayerPicker:        false,
        geocoder:               false,
        homeButton:             false,
        sceneModePicker:        false,
        navigationHelpButton:   false,
        animation:              false,
        timeline:               false,
        fullscreenButton:       false,
        selectionIndicator:     false,
        infoBox:                false,
        imageryProvider:        false,
        shouldAnimate:          false,
        creditContainer:        creditDiv,
        contextOptions:         { webgl: { preserveDrawingBuffer: true } },
        requestRenderMode:      _IS_PHONE,
        maximumRenderTimeChange: _IS_PHONE ? Infinity : 0.0
      });

      if (_IS_PHONE) {
        // Draw at a lower pixel density and coarser terrain on phones
        _cemViewer.resolutionScale = Math.min(1, 1.5 / (window.devicePixelRatio || 1));
        _cemViewer.scene.globe.maximumScreenSpaceError = 4;
        _cemViewer.scene.fog.enabled = true;
      }
      // If the phone runs out of graphics memory, switch to the 2D map instead of leaving a blank screen
      _cemViewer.scene.canvas.addEventListener('webglcontextlost', (ev) => {
        ev.preventDefault();
        console.warn('[AVA GEO] WebGL context lost — switching to the 2D map');
        if (typeof showToast === 'function') showToast('The 3D view ran out of memory on this device, so AVA switched to the 2D map.', 'warn', 8000);
        try { _cemViewer.destroy(); } catch (e) { /* already gone */ }
        _cemViewer = null;
        const cesiumEl = document.getElementById('cesium-container');
        if (cesiumEl) cesiumEl.remove();
        _mode = 'leaflet';
        _initLeaflet();
      }, false);

      // Auto-fit overview to all project locations
      const _initOv = _cemComputeOverview();
      _cemViewer.camera.setView({
        destination: Cesium.Cartesian3.fromDegrees(_initOv.lng, _initOv.lat - _initOv.latOffset, _initOv.height),
        orientation: { heading: 0, pitch: Cesium.Math.toRadians(_initOv.pitch), roll: 0 }
      });

      // 1. Base Satellite Imagery (ESRI World Imagery — high-res worldwide satellite, zero-config)
      // Always present so the globe is never a blank blue void, regardless of 3D tiles status.
      _cemViewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url:    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          maximumLevel: 18,
          credit: new Cesium.Credit('Tiles © Esri, Maxar, Earthstar Geographics', true)
        })
      );

      // 2. Reference Overlay (Boundaries, County Lines & City/Place Names)
      _cemViewer.imageryLayers.addImageryProvider(
        new Cesium.UrlTemplateImageryProvider({
          url:    'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
          maximumLevel: 18,
          credit: new Cesium.Credit('© Esri', true)
        })
      );

      // 3. 3D Elevation / Terrain (Cesium World Terrain)
      Cesium.createWorldTerrainAsync({ requestVertexNormals: true })
        .then(tp => { if (_cemViewer) _cemViewer.terrainProvider = tp; })
        .catch(err => console.warn('[AVA GEO] Cesium World Terrain fallback:', err));

      // 4. Google Photorealistic 3D Tiles (3D mesh buildings & photogrammetry)
      if (mapsKey) {
        try {
          const tileset = await Cesium.Cesium3DTileset.fromUrl(
            `https://tile.googleapis.com/v1/3dtiles/root.json?key=${encodeURIComponent(mapsKey)}`,
            _IS_PHONE ? { maximumScreenSpaceError: 24, cacheBytes: 192 * 1024 * 1024, maximumCacheOverflowBytes: 64 * 1024 * 1024 } : {}
          );
          _cemViewer.scene.primitives.add(tileset);
          _cemGoogleTileset = tileset;  // Store ref for drone scan toggle
          if (placeholder) placeholder.style.display = 'none';
          if (typeof showToast === 'function') showToast('Geoscope 3D loaded', 'success');
        } catch (e) {
          console.warn('[AVA GEO] Google 3D Tiles unavailable (Map Tiles API may be inactive on key) — using ESRI Satellite + Terrain:', e);
          if (placeholder) placeholder.style.display = 'none';
          if (typeof showToast === 'function') showToast('Geoscope terrain loaded', 'info');
        }
      } else {
        if (placeholder) placeholder.style.display = 'none';
      }

      _cemAddMarkers();
      _cemAddClickHandler();
      _cemAddHUD();

      if (window.GEO_LAYERS) GEO_LAYERS.init(_cemViewer, mapsKey);
      if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.onViewerReady === 'function') {
        window.TWIN_LAYERS.onViewerReady(_cemViewer, _cemGoogleTileset);
      }
    } catch (err) {
      console.error('[AVA GEO] Cesium viewer init failed — falling back to Leaflet:', err);
      _mode = 'leaflet';
      _cemViewer = null;
      // Clean up any partial Cesium DOM
      const cesiumEl = document.getElementById('cesium-container');
      if (cesiumEl) cesiumEl.remove();
      const creditsEl = document.getElementById('cem-credits');
      if (creditsEl) creditsEl.remove();
      _initLeaflet();
      return;
    }

    // AVA command bridge — fly to geocoded location
    document.addEventListener('ava:flyToLatLng', ({ detail }) => {
      if (!_cemViewer) return;
      _cemViewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(detail.lng, detail.lat, 800),
        duration: 2.5
      });
    });

    // AVA command bridge — relative zoom
    document.addEventListener('ava:adjustZoom', ({ detail }) => {
      if (!_cemViewer) return;
      const cam = _cemViewer.camera;
      const pos = cam.positionCartographic;
      const newHeight = Math.max(100, pos.height * (detail.dir > 0 ? 0.5 : 2.0));
      cam.flyTo({
        destination: Cesium.Cartesian3.fromRadians(pos.longitude, pos.latitude, newHeight),
        duration: 1.0
      });
    });

    // Keep popup anchored to marker as camera moves
    _cemViewer.scene.postRender.addEventListener(() => {
      if (!_cemActivePopupSiteId) return;
      const site = typeof SITE_CONFIGS !== 'undefined' ? SITE_CONFIGS[_cemActivePopupSiteId] : null;
      if (!site) return;
      const popup = document.getElementById('cem-popup');
      if (!popup || popup.style.display === 'none') return;
      const worldPos  = Cesium.Cartesian3.fromDegrees(site.lng, site.lat, CAMPUS_ALT);
      const screenPos = _cemViewer.scene.cartesianToCanvasCoordinates(worldPos);
      if (screenPos) {
        popup.style.left = screenPos.x + 'px';
        popup.style.top  = (screenPos.y - 300) + 'px';
      }
    });

    // ─── Auto-switch: plan view → Google Maps ───
    // When camera pitch reaches near -80° (looking straight down),
    // automatically switch to Google Maps satellite for a cleaner plan view.
    if (_mapsKey && !_IS_PHONE) {
      let _planSwitchDebounce = null;
      // Only a camera move the user made can trigger the switch, not AVA's own fly-tos
      let _userMoved = false;
      ['pointerdown', 'wheel', 'touchstart'].forEach(ev =>
        _cemViewer.scene.canvas.addEventListener(ev, () => { _userMoved = true; }, { passive: true }));
      _cemViewer.camera.moveEnd.addEventListener(() => {
        if (_mode !== 'cesium') return;  // already switched
        if (!_userMoved) return;
        clearTimeout(_planSwitchDebounce);
        _planSwitchDebounce = setTimeout(() => {
          const pitchDeg = Cesium.Math.toDegrees(_cemViewer.camera.pitch);
          _userMoved = false;
          if (pitchDeg < -85) {
            // Save Cesium camera state for return trip
            const pos = _cemViewer.camera.positionCartographic;
            _savedCesiumView = {
              lng: Cesium.Math.toDegrees(pos.longitude),
              lat: Cesium.Math.toDegrees(pos.latitude),
              height: pos.height
            };
            switchMode('google');
            // Sync Google Maps to same location
            if (_gmMap && _savedCesiumView) {
              _gmMap.setCenter({ lat: _savedCesiumView.lat, lng: _savedCesiumView.lng });
              // Convert height → zoom (rough: z ≈ 26 - log2(h/10))
              const z = Math.min(20, Math.max(14, Math.round(26 - Math.log2(Math.max(_savedCesiumView.height, 100) / 10))));
              _gmMap.setZoom(z);
              _gmMap.setTilt(0);
            }
          }
        }, 400);
      });
    }
  }

  function _cemLoadBaseImagery() {
    // ESRI satellite + Cesium World Terrain — no Google key needed
    _cemViewer.scene.imageryLayers.addImageryProvider(
      new Cesium.UrlTemplateImageryProvider({
        url:    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        credit: 'Tiles © Esri'
      })
    );
    Cesium.createWorldTerrainAsync({ requestVertexNormals: true })
      .then(tp => { if (_cemViewer) _cemViewer.terrainProvider = tp; })
      .catch(() => {});
  }

  function _cemAddMarkers() {
    if (typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach((site, idx) => {
      if (!site.lat || !site.lng || site.isEphemeral) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const hex       = _rgbToHex(r, g, b);

      // Use per-site elevation if available, fallback to CAMPUS_ALT
      const siteAlt   = (site.elevation || CAMPUS_ALT) + 15;

      // --- Bounce-in animation: pin drops from +40m above over 1.2s ---
      const startTime   = Cesium.JulianDate.now();
      const bounceStart = siteAlt + 40;
      const bounceDur   = 1.2;                       // seconds
      const delay       = idx * 0.25;                 // stagger per pin

      const animPosition = new Cesium.CallbackProperty(time => {
        const elapsed = Cesium.JulianDate.secondsDifference(time, startTime) - delay;
        if (elapsed < 0)        return Cesium.Cartesian3.fromDegrees(site.lng, site.lat, bounceStart);
        if (elapsed >= bounceDur) return Cesium.Cartesian3.fromDegrees(site.lng, site.lat, siteAlt);
        // ease-out bounce curve
        const t = elapsed / bounceDur;
        const ease = 1 - Math.pow(1 - t, 3);         // cubic ease-out
        const alt  = bounceStart + (siteAlt - bounceStart) * ease;
        return Cesium.Cartesian3.fromDegrees(site.lng, site.lat, alt);
      }, false);

      // The pin may already exist if the project list loaded while the 3D tiles were loading
      const _existing = _cemViewer.entities.getById(site.id);
      if (_existing) _cemViewer.entities.remove(_existing);
      const entity = _cemViewer.entities.add({
        id:       site.id,
        name:     site.name,
        position: animPosition,
        billboard: {
          image:                        _pinSVG(hex),
          width:                        44,
          height:                       55,
          verticalOrigin:               Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance:      Number.POSITIVE_INFINITY,
          scaleByDistance:               new Cesium.NearFarScalar(200, 1.4, 8000, 0.5)
        },
        label: {
          text:                         site.shortName || site.name,
          font:                         '13px Inter, sans-serif',
          fillColor:                    Cesium.Color.WHITE,
          outlineColor:                 Cesium.Color.BLACK,
          outlineWidth:                 3,
          style:                        Cesium.LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin:               Cesium.VerticalOrigin.TOP,
          pixelOffset:                  new Cesium.Cartesian2(0, 8),
          disableDepthTestDistance:      Number.POSITIVE_INFINITY,
          scaleByDistance:               new Cesium.NearFarScalar(200, 1.0, 8000, 0.4),
          showBackground:               true,
          backgroundColor:              new Cesium.Color(0, 0.11, 0.34, 0.75)
        }
      });

      // After bounce completes, freeze position (save CPU)
      setTimeout(() => {
        try { entity.position = Cesium.Cartesian3.fromDegrees(site.lng, site.lat, siteAlt); } catch(e) {}
      }, (delay + bounceDur + 0.5) * 1000);

      _cemEntities[site.id] = entity;
    });
  }

  function _cemAddClickHandler() {
    const handler = new Cesium.ScreenSpaceEventHandler(_cemViewer.scene.canvas);
    handler.setInputAction(evt => {
      const picked = _cemViewer.scene.pick(evt.position);
      if (Cesium.defined(picked) && window.IC_HYBRID_TWIN && typeof window.IC_HYBRID_TWIN.handleScenePick === 'function') {
        if (window.IC_HYBRID_TWIN.handleScenePick(picked, evt.position)) return;
      }
      if (Cesium.defined(picked) && picked.id instanceof Cesium.Entity) {
        if (picked.id.properties && picked.id.properties.twin3d) {
          if (window.TWIN_3D && typeof window.TWIN_3D.inspectEntity === 'function') {
            window.TWIN_3D.inspectEntity(picked.id);
          }
          return;
        }
        if (picked.id.properties && picked.id.properties.twinIot) {
          if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.inspectIotEntity === 'function') {
            window.TWIN_LAYERS.inspectIotEntity(picked.id);
          }
          return;
        }
        const siteId = picked.id.id;
        if (typeof SITE_CONFIGS !== 'undefined' && SITE_CONFIGS[siteId]) {
          _cemFocusSite(siteId);
        }
      } else {
        _cemHidePopup();
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  function _cemAddHUD() {
    const hud = document.getElementById('canvasHud');
    if (!hud) return;

    function _btn(icon, label, onClick) {
      const b = document.createElement('button');
      b.style.cssText = [
        'pointer-events:auto',
        'background:rgba(0,46,88,0.88)',
        'color:#fff',
        'border:1px solid rgba(255,255,255,0.18)',
        'border-radius:8px',
        'padding:7px 12px',
        'font-family:inherit',
        'font-size:11px',
        'font-weight:700',
        'cursor:pointer',
        'backdrop-filter:blur(8px)',
        'display:flex',
        'align-items:center',
        'gap:5px',
        'box-shadow:0 2px 8px rgba(0,0,0,0.3)',
        'transition:background 0.15s'
      ].join(';');
      b.innerHTML = `<span style="font-family:'Material Symbols Outlined';font-size:15px;font-weight:400">${icon}</span>${label}`;
      b.onmouseenter = () => { b.style.background = 'rgba(0,70,132,0.95)'; };
      b.onmouseleave = () => { b.style.background = 'rgba(0,46,88,0.88)'; };
      b.addEventListener('click', onClick);
      return b;
    }

    // Mount unified CAD Tool Rail along left edge of canvas (zero collision with centered view-toggle)
    const dockHost = document.getElementById('canvasMain') || hud.parentElement || hud;
    let leftDock = document.getElementById('twinToolsDock');
    if (!leftDock) {
      leftDock = document.createElement('nav');
      leftDock.id = 'twinToolsDock';
      leftDock.className = 'twin-tools-dock';
      leftDock.setAttribute('aria-label', 'Digital Twin Spatial Tools');
      dockHost.appendChild(leftDock);
    } else {
      leftDock.innerHTML = '';
    }

    const railLabel = document.createElement('div');
    railLabel.className = 'twin-tools-dock-label';
    railLabel.textContent = 'Twin Tools';
    leftDock.appendChild(railLabel);

    function _railBtn(id, icon, label, accent, title, onClick) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = 'twin-rail-btn';
      b.dataset.railAccent = accent;
      b.title = title;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${icon}</span><span>${label}</span>`;
      b.addEventListener('click', onClick);
      return b;
    }

    // 3D Semantic Twin Builder trigger (Open-Core prompt -> quantified 3D geometry)
    leftDock.appendChild(_railBtn(
      'btnBuild3DHere', 'view_in_ar', 'Build 3D', 'gold',
      'Prompt quantified 3D landscape geometry anywhere on the Geoscope',
      () => {
        if (window.TWIN_3D && typeof window.TWIN_3D.togglePanel === 'function') {
          window.TWIN_3D.togglePanel();
        }
      }
    ));

    // Living Digital Twin Hub (Multi-Scan 3D Tiles Manager + Live IoT + Regional Sites)
    leftDock.appendChild(_railBtn(
      'btnTwinHub', 'layers', 'Twin Hub', 'cyan',
      'Multi-scan 3D reality tiles, live IoT sensor nodes & regional sites',
      () => {
        if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.togglePanel === 'function') {
          window.TWIN_LAYERS.togglePanel();
        }
      }
    ));

    // NC A&T Research Farm Plots & Shared Lab Equipment Hub
    leftDock.appendChild(_railBtn(
      'btnFarmPlotsHub', 'agriculture', 'Farm Plots', 'emerald',
      'NC A&T University Research Farm plot directory & shared CAES/NRED equipment',
      () => {
        if (window.NCAT_FARM_PLOTS && typeof window.NCAT_FARM_PLOTS.togglePanel === 'function') {
          window.NCAT_FARM_PLOTS.togglePanel();
        }
      }
    ));

    // Reset view
    hud.appendChild(_btn('home', 'Campus', () => _cemResetView()));

    // View mode toggle — only show if Google Maps key is available
    if (_mapsKey) {
      _viewToggleBtn = _btn('map', 'Google Maps', () => {
        switchMode(_mode === 'cesium' ? 'google' : 'cesium');
      });
      hud.appendChild(_viewToggleBtn);
    }

    // Ground-level walk mode
    let walkMode = false;
    const walkBtn = _btn('directions_walk', 'Walk', () => {
      walkMode = !walkMode;
      walkBtn.style.background = walkMode ? 'rgba(253,185,39,0.9)' : 'rgba(0,46,88,0.88)';
      walkBtn.style.color      = walkMode ? '#002B52' : '#fff';
      if (walkMode) {
        if (typeof showToast === 'function') showToast('Click anywhere on the Geoscope to walk there', 'info');
        _cemEnableWalkClick();
      } else {
        _cemDisableWalkClick();
      }
    });
    hud.appendChild(walkBtn);

    // North up
    hud.appendChild(_btn('explore', 'N↑', () => {
      if (!_cemViewer) return;
      const pos = _cemViewer.camera.position;
      _cemViewer.camera.flyTo({
        destination: pos,
        orientation: { heading: 0, pitch: _cemViewer.camera.pitch, roll: 0 },
        duration: 0.8
      });
    }));
  }

  let _walkHandler = null;
  function _cemEnableWalkClick() {
    if (_walkHandler) _walkHandler.destroy();
    _walkHandler = new Cesium.ScreenSpaceEventHandler(_cemViewer.scene.canvas);
    _walkHandler.setInputAction(evt => {
      // pickPosition hits the actual 3D tile surface, not the WGS84 terrain model
      const cartesian = _cemViewer.scene.pickPosition(evt.position);
      if (Cesium.defined(cartesian)) {
        const carto = Cesium.Cartographic.fromCartesian(cartesian);
        _cemViewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromRadians(
            carto.longitude, carto.latitude, carto.height + 1.7
          ),
          orientation: { heading: _cemViewer.camera.heading, pitch: Cesium.Math.toRadians(-5), roll: 0 },
          duration: 1.5
        });
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  function _cemDisableWalkClick() {
    if (_walkHandler) { _walkHandler.destroy(); _walkHandler = null; }
    // Re-attach marker click handler
    _cemAddClickHandler();
  }

  // ── Drone Scan Layers ──────────────────────────────────────
  async function _cemLoadDroneLayers(siteId) {
    if (!_cemViewer || _droneLayers.siteId === siteId) return;
    _cemRemoveDroneLayers();

    const assets = PIX4D_ASSETS[siteId];
    if (!assets) return;

    _droneLayers.siteId = siteId;
    _droneLayers.visible = true;
    console.log(`[AVA GEO] Loading drone scan for ${siteId}...`);

    // Point Cloud (3D Tiles)
    if (assets.pointCloud) {
      try {
        const resource = await Cesium.IonResource.fromAssetId(assets.pointCloud);
        const tileset = await Cesium.Cesium3DTileset.fromUrl(resource, {
          maximumScreenSpaceError: _IS_PHONE ? 16 : 8
        });
        _cemViewer.scene.primitives.add(tileset);
        _droneLayers.pointCloud = tileset;
        console.log(`[AVA GEO] ✅ Point cloud loaded (asset ${assets.pointCloud})`);
      } catch (e) {
        console.warn('[AVA GEO] Point cloud failed:', e.message);
      }
    }

    // 3D Mesh (Textured Photogrammetry)
    if (assets.mesh) {
      try {
        const meshResource = await Cesium.IonResource.fromAssetId(assets.mesh);
        const meshTileset = await Cesium.Cesium3DTileset.fromUrl(meshResource, {
          maximumScreenSpaceError: _IS_PHONE ? 12 : 4
        });
        _cemViewer.scene.primitives.add(meshTileset);
        _droneLayers.mesh = meshTileset;
        // Hide point cloud when mesh is available (mesh is higher quality)
        if (_droneLayers.pointCloud) _droneLayers.pointCloud.show = false;
        // Hide Google 3D Tiles so drone mesh is visible (they overlap)
        if (_cemGoogleTileset) _cemGoogleTileset.show = false;
        console.log(`[AVA GEO] ✅ 3D Mesh loaded — Google 3D Tiles hidden`);
        // Fly to mesh bounds so user can see it
        try {
          await meshTileset.readyPromise;
          _cemViewer.flyTo(meshTileset, { duration: 2.0 });
          console.log('[AVA GEO] 📍 Camera zoomed to mesh bounds');
        } catch (flyErr) {
          console.warn('[AVA GEO] Could not fly to mesh:', flyErr.message);
        }
      } catch (e) {
        console.warn('[AVA GEO] 3D Mesh failed:', e.message);
      }
    }

    // Orthomosaic — disabled for now, tiles 404 at high zoom outside small coverage area
    // TODO: Re-enable once we confirm geo-extent from Pix4D report
    // if (assets.orthomosaic) {
    //   try {
    //     const provider = await Cesium.IonImageryProvider.fromAssetId(assets.orthomosaic);
    //     const layer = _cemViewer.imageryLayers.addImageryProvider(provider);
    //     layer.alpha = 0.85;
    //     _droneLayers.orthomosaic = layer;
    //     console.log(`[AVA GEO] ✅ Orthomosaic loaded (asset ${assets.orthomosaic})`);
    //   } catch (e) {
    //     console.warn('[AVA GEO] Orthomosaic failed:', e.message);
    //   }
    // }

    if (_droneLayers.pointCloud || _droneLayers.mesh) {
      if (typeof showToast === 'function') showToast('Drone scan loaded — Pix4D May 2026', 'success');
    }
  }

  function _cemRemoveDroneLayers() {
    if (_droneLayers.pointCloud && _cemViewer) {
      _cemViewer.scene.primitives.remove(_droneLayers.pointCloud);
    }
    if (_droneLayers.mesh && _cemViewer) {
      _cemViewer.scene.primitives.remove(_droneLayers.mesh);
    }
    if (_droneLayers.orthomosaic && _cemViewer) {
      _cemViewer.imageryLayers.remove(_droneLayers.orthomosaic);
    }
    _droneLayers.pointCloud = null;
    _droneLayers.mesh = null;
    _droneLayers.orthomosaic = null;
    _droneLayers.dsm = null;
    _droneLayers.visible = false;
    _droneLayers.siteId = null;
  }

  function toggleDroneScan(siteId) {
    if (!_cemViewer) return false;
    if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.toggleScanForSite === 'function') {
      return window.TWIN_LAYERS.toggleScanForSite(siteId);
    }
    if (_droneLayers.visible && _droneLayers.siteId === siteId) {
      // Toggle off
      if (_droneLayers.pointCloud) _droneLayers.pointCloud.show = false;
      if (_droneLayers.mesh) _droneLayers.mesh.show = false;
      if (_droneLayers.orthomosaic) _droneLayers.orthomosaic.show = false;
      // Restore Google 3D Tiles
      if (_cemGoogleTileset) _cemGoogleTileset.show = true;
      _droneLayers.visible = false;
      if (typeof showToast === 'function') showToast('Drone scan hidden — Google 3D restored', 'info');
      return false;
    } else if (_droneLayers.siteId === siteId) {
      // Toggle on
      if (_droneLayers.pointCloud) _droneLayers.pointCloud.show = true;
      if (_droneLayers.mesh) _droneLayers.mesh.show = true;
      if (_droneLayers.orthomosaic) _droneLayers.orthomosaic.show = true;
      // Hide Google 3D Tiles again
      if (_cemGoogleTileset) _cemGoogleTileset.show = false;
      _droneLayers.visible = true;
      if (typeof showToast === 'function') showToast('Drone scan visible', 'success');
      return true;
    } else {
      // Load for new site
      _cemLoadDroneLayers(siteId);
      return true;
    }
  }

  function _cemFocusSite(siteId) {
    const cfg = typeof SITE_CONFIGS !== 'undefined' ? SITE_CONFIGS[siteId] : null;
    if (!cfg?.lat || !_cemViewer) return;
    const baseElev = (typeof cfg.elevation === 'number') ? cfg.elevation : CAMPUS_ALT;
    const hOffset  = (typeof cfg.focusHeightOffset === 'number') ? cfg.focusHeightOffset : 90;
    const targetH  = baseElev + hOffset;
    const latBack  = cfg.focusHeightOffset ? (hOffset * 0.000014) : 0;
    _cemViewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(cfg.lng, cfg.lat - latBack, targetH),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(cfg.focusHeightOffset ? -34 : -22), roll: 0 },
      duration: 2.2
    });
    setTimeout(() => _cemShowPopup(siteId), 2200);
    // Seamlessly auto-stream this site's high-res 3D Cut-In scan if available (e.g. Holland Bowl or ReThinking The Leaf)
    if (window.TWIN_LAYERS && typeof window.TWIN_LAYERS.ensureSiteScanLoaded === 'function') {
      window.TWIN_LAYERS.ensureSiteScanLoaded(siteId);
    } else if (PIX4D_ASSETS[siteId]) {
      setTimeout(() => _cemLoadDroneLayers(siteId), 2500);
    }
  }

  function _cemResetView() {
    if (!_cemViewer) return;
    _cemHidePopup();
    const ov = _cemComputeOverview();
    _cemViewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(ov.lng, ov.lat - ov.latOffset, ov.height),
      orientation: { heading: 0, pitch: Cesium.Math.toRadians(ov.pitch), roll: 0 },
      duration: 1.8
    });
  }

  // Computes a camera overview that fits all project locations, regardless of geography
  function _cemComputeOverview() {
    const sites = typeof SITE_CONFIGS !== 'undefined'
      ? Object.values(SITE_CONFIGS).filter(s => s.lat && s.lng && !s.excludeFromCampusOverview && !s.isEphemeral && Math.hypot(s.lat - CAMPUS_CENTER.lat, s.lng - CAMPUS_CENTER.lng) < 0.05)
      : [];
    if (!sites.length) return { lng: CAMPUS_CENTER.lng, lat: CAMPUS_CENTER.lat, height: CAMPUS_ALT + 500, pitch: -50, latOffset: 0.018 };

    const lats = sites.map(s => s.lat);
    const lngs = sites.map(s => s.lng);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
    const centerLat = (minLat + maxLat) / 2;
    const centerLng = (minLng + maxLng) / 2;

    const spanM = Math.max(
      (maxLat - minLat) * 111000,
      (maxLng - minLng) * 83500,
      500
    );
    // 1.5x span gives comfortable margin; cap at 15 km to keep 3D tiles usable
    const altAboveTerrain = Math.min(spanM * 1.5, 15000);

    if (spanM > 1000) {
      // Multiple spread-out sites: a steep but tilted view keeps all markers in frame and stays in 3D.
      // (Looking straight down at -90 tripped the automatic switch to the flat map.)
      const h = altAboveTerrain * 1.15;
      return { lng: centerLng, lat: centerLat, height: CAMPUS_ALT + h, pitch: -62, latOffset: (h / Math.tan(62 * Math.PI / 180)) / 111000 };
    }
    // Tight cluster: use perspective pitch with south offset
    const latOffset = (altAboveTerrain * 0.839) / 111000;
    return { lng: centerLng, lat: centerLat, height: CAMPUS_ALT + altAboveTerrain, pitch: -50, latOffset };
  }

  function _cemShowPopup(siteId) {
    const site = typeof SITE_CONFIGS !== 'undefined' ? SITE_CONFIGS[siteId] : null;
    if (!site || !_cemViewer) return;

    let popup = document.getElementById('cem-popup');
    if (!popup) {
      popup = document.createElement('div');
      popup.id = 'cem-popup';
      popup.style.cssText = [
        'position:absolute',
        'z-index:50',
        'pointer-events:auto',
        'transform:translateX(-50%)',
        'transition:opacity 0.2s'
      ].join(';');
      document.getElementById('three-canvas').appendChild(popup);
    }

    _cemActivePopupSiteId = siteId;
    popup.innerHTML = _popupHTML(site);
    popup.style.display = 'block';
    popup.style.opacity = '0';

    // Initial position — postRender listener keeps it tracked as camera moves
    const worldPos  = Cesium.Cartesian3.fromDegrees(site.lng, site.lat, CAMPUS_ALT);
    const screenPos = _cemViewer.scene.cartesianToCanvasCoordinates(worldPos);
    if (screenPos) {
      popup.style.left = screenPos.x + 'px';
      popup.style.top  = (screenPos.y - 300) + 'px';
    } else {
      const c = document.getElementById('three-canvas');
      popup.style.left = (c.offsetWidth / 2) + 'px';
      popup.style.top  = '60px';
    }

    requestAnimationFrame(() => { popup.style.opacity = '1'; });
  }

  function _cemHidePopup() {
    _cemActivePopupSiteId = null;
    const popup = document.getElementById('cem-popup');
    if (popup) popup.style.display = 'none';
  }

  /* ════════════════════════════════════════════════════════
     MODE B — GOOGLE MAPS JS API  (tilt:45 fallback)
  ════════════════════════════════════════════════════════ */

  function _loadGoogleMaps(key) {
    window._gmapsReady = _gmOnLoaded;
    const s    = document.createElement('script');
    s.src      = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places,elevation&callback=_gmapsReady`;
    s.async    = true;
    s.onerror  = () => {
      console.error('[AVA GEO] Google Maps script failed — falling back to Leaflet');
      _mode = 'leaflet';
      _initLeaflet();
    };
    document.head.appendChild(s);
  }

  function _gmOnLoaded() {
    const canvas      = document.getElementById('three-canvas');
    const placeholder = document.getElementById('canvasPlaceholder');
    if (!canvas) return;

    const mapDiv = document.createElement('div');
    mapDiv.id    = 'google-map';
    mapDiv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1';
    canvas.appendChild(mapDiv);

    _gmMap = new google.maps.Map(mapDiv, {
      center:                   { lat: CAMPUS_CENTER.lat, lng: CAMPUS_CENTER.lng },
      zoom:                     CAMPUS_ZOOM_G,
      mapTypeId:                google.maps.MapTypeId.HYBRID,
      tilt:                     0,
      heading:                  0,
      rotateControl:            false,
      streetViewControl:        true,
      streetViewControlOptions: { position: google.maps.ControlPosition.RIGHT_BOTTOM },
      scaleControl:             false,
      fullscreenControl:        false,
      zoomControl:              true,
      zoomControlOptions:       { position: google.maps.ControlPosition.RIGHT_BOTTOM },
      mapTypeControl:           false,
      gestureHandling:          'greedy',
      styles: [
        { featureType: 'poi',     elementType: 'labels', stylers: [{ visibility: 'off' }] },
        { featureType: 'transit', elementType: 'labels', stylers: [{ visibility: 'off' }] }
      ]
    });

    _elevSvc   = new google.maps.ElevationService();
    _placesSvc = new google.maps.places.PlacesService(_gmMap);

    google.maps.event.addListenerOnce(_gmMap, 'tilesloaded', () => {
      if (placeholder) placeholder.style.display = 'none';
      if (typeof showToast === 'function') showToast('Geoscope loaded', 'success');
    });

    _gmAddMarkers();
    _gmAddTiltControls();
    if (window.GEO_LAYERS) GEO_LAYERS.setGmMap(_gmMap);
  }

  function _gmAddMarkers() {
    if (typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach(site => {
      if (!site.lat || !site.lng || site.isEphemeral) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const hex = _rgbToHex(r, g, b);

      const marker = new google.maps.Marker({
        position:  { lat: site.lat, lng: site.lng },
        map:       _gmMap,
        title:     site.name,
        animation: google.maps.Animation.DROP,
        icon: {
          url:        _pinSVG(hex),
          scaledSize: new google.maps.Size(40, 50),
          anchor:     new google.maps.Point(20, 50)
        }
      });

      const infoWin = new google.maps.InfoWindow({ content: _popupHTML(site), maxWidth: 260 });
      marker.addListener('click', () => {
        Object.values(_gmInfoWin).forEach(iw => iw.close());
        infoWin.open(_gmMap, marker);
        _fetchElevation(site);
      });

      _gmMarkers[site.id] = marker;
      _gmInfoWin[site.id] = infoWin;
    });
  }

  function _gmFocusSite(siteId) {
    const cfg = typeof SITE_CONFIGS !== 'undefined' ? SITE_CONFIGS[siteId] : null;
    if (!cfg?.lat || !_gmMap) return;
    _gmMap.panTo({ lat: cfg.lat, lng: cfg.lng });
    _gmMap.setZoom(SITE_ZOOM_G);
    _gmMap.setTilt(45);
    Object.values(_gmInfoWin).forEach(iw => iw.close());
    setTimeout(() => {
      if (_gmInfoWin[siteId] && _gmMarkers[siteId]) {
        _gmInfoWin[siteId].open(_gmMap, _gmMarkers[siteId]);
      }
    }, 600);
  }

  function _gmResetView() {
    if (!_gmMap) return;
    Object.values(_gmInfoWin).forEach(iw => iw.close());
    _gmMap.panTo({ lat: CAMPUS_CENTER.lat, lng: CAMPUS_CENTER.lng });
    _gmMap.setZoom(CAMPUS_ZOOM_G);
    _gmMap.setTilt(0);
  }

  function _gmAddTiltControls() {
    if (!_gmMap) return;
    const panel = document.createElement('div');
    panel.style.cssText = [
      'margin:48px 10px 0 0',
      'display:flex','flex-direction:column','gap:6px',
      'align-items:center','user-select:none'
    ].join(';');

    function _btn(icon, title, onClick) {
      const b = document.createElement('button');
      b.title   = title;
      b.innerHTML = `<span class="material-symbols-outlined" style="font-size:18px;line-height:1">${icon}</span>`;
      b.style.cssText = [
        'width:36px','height:36px','border-radius:8px','border:none',
        'background:rgba(255,255,255,0.95)','color:#004684',
        'box-shadow:0 2px 8px rgba(0,0,0,0.18)','cursor:pointer',
        'display:flex','align-items:center','justify-content:center',
        'transition:background 0.15s'
      ].join(';');
      b.onmouseenter = () => { b.style.background = '#004684'; b.style.color = '#FDB927'; };
      b.onmouseleave = () => { b.style.background = 'rgba(255,255,255,0.95)'; b.style.color = '#004684'; };
      b.onclick = onClick;
      return b;
    }

    // NOTE: Google deprecated 45° tilt on raster maps (API v3.65, 2025).
    // Tilt slider removed — it no longer does anything.
    // Instead: Ctrl+drag up = switch to Cesium 3D immediately.

    function _sep() {
      const d = document.createElement('div');
      d.style.cssText = 'width:28px;height:1px;background:rgba(255,255,255,0.4)';
      return d;
    }

    // Rotate controls still work on raster maps
    panel.appendChild(_btn('rotate_left',  'Rotate CCW', () => { _gmMap.setHeading((_gmMap.getHeading() - 15 + 360) % 360); }));
    panel.appendChild(_btn('rotate_right', 'Rotate CW',  () => { _gmMap.setHeading((_gmMap.getHeading() + 15) % 360); }));
    panel.appendChild(_sep());
    panel.appendChild(_btn('explore', 'Reset north', () => { _gmMap.setHeading(0); }));

    // 3D button — explicit switch to Cesium
    if (_cesiumToken) {
      panel.appendChild(_sep());
      const cesiumBtn = _btn('view_in_ar', 'Enter 3D View (or Ctrl+drag up)', () => { switchMode('cesium'); });
      cesiumBtn.style.background = 'linear-gradient(135deg,#004684,#002B52)';
      cesiumBtn.style.color = '#FDB927';
      cesiumBtn.style.border = '1px solid rgba(253,185,39,0.4)';
      panel.appendChild(cesiumBtn);
    }

    _gmMap.controls[google.maps.ControlPosition.LEFT_CENTER].push(panel);

    // ── CTRL+DRAG → CESIUM 3D ──
    // Ctrl+drag up anywhere on the map = switch to Cesium 3D.
    // This replaces the broken tilt gesture (Google killed raster tilt).
    // The user's intent when tilting is "show me 3D" — so we go straight there.
    let _ctrlDragging = false;
    let _ctrlStartY = 0;
    let _ctrlStartX = 0;
    let _ctrlStartHeading = 0;
    let _switchTriggered = false;

    function _isOverMap(e) {
      const el = document.getElementById('three-canvas');
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right &&
             e.clientY >= r.top && e.clientY <= r.bottom;
    }

    // Capture phase = fires before Google Maps handlers
    window.addEventListener('mousedown', (e) => {
      if (_mode !== 'google' || (!e.ctrlKey && !e.metaKey)) return;
      if (!_isOverMap(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      _ctrlDragging = true;
      _switchTriggered = false;
      _ctrlStartY = e.clientY;
      _ctrlStartX = e.clientX;
      _ctrlStartHeading = _gmMap.getHeading() || 0;
      document.body.style.cursor = 'grabbing';
    }, true);

    window.addEventListener('mousemove', (e) => {
      if (!_ctrlDragging) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const deltaY = _ctrlStartY - e.clientY;
      const deltaX = e.clientX - _ctrlStartX;

      // Drag up > 30px = switch to Cesium 3D
      if (deltaY > 30 && !_switchTriggered && _cemViewer) {
        _switchTriggered = true;
        _ctrlDragging = false;
        document.body.style.cursor = '';
        console.log('[AVA GEO] Ctrl+drag up detected — switching to Cesium 3D');
        switchMode('cesium');
        if (typeof showToast === 'function') {
          showToast('Entering 3D view', 'info');
        }
        return;
      }

      // Sideways drag = rotate heading (still works on raster maps)
      if (Math.abs(deltaX) > 5) {
        const newHeading = (_ctrlStartHeading + deltaX * 0.8 + 360) % 360;
        _gmMap.setHeading(newHeading);
      }
    }, true);

    window.addEventListener('mouseup', () => {
      if (!_ctrlDragging) return;
      _ctrlDragging = false;
      document.body.style.cursor = '';
    }, true);
  }

  function _fetchElevation(site) {
    if (!_elevSvc) return;
    _elevSvc.getElevationForLocations(
      { locations: [{ lat: site.lat, lng: site.lng }] },
      (results, status) => {
        if (status === 'OK' && results[0]) {
          console.log(`[AVA GEO] ${site.name} elevation: ${results[0].elevation.toFixed(1)} m`);
        }
      }
    );
  }

  function searchNearby(type, callback) {
    if (!_placesSvc || !_gmMap) return;
    _placesSvc.nearbySearch({ location: _gmMap.getCenter(), radius: 800, type }, callback);
  }

  /* ════════════════════════════════════════════════════════
     MODE C — LEAFLET + ESRI  (zero-config fallback)
  ════════════════════════════════════════════════════════ */

  function _initLeaflet() {
    if (typeof L === 'undefined') { console.error('[AVA GEO] Leaflet not loaded'); return; }
    const canvas      = document.getElementById('three-canvas');
    const placeholder = document.getElementById('canvasPlaceholder');
    if (!canvas) return;

    const mapDiv = document.createElement('div');
    mapDiv.id    = 'leaflet-map';
    mapDiv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1';
    canvas.appendChild(mapDiv);

    const satLayer   = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Tiles © Esri', maxZoom: 20, maxNativeZoom: 19 }
    );
    const labelLayer = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { attribution: 'Labels © Esri', maxZoom: 20, opacity: 0.9 }
    );

    _lfMap = L.map('leaflet-map', {
      center: [CAMPUS_CENTER.lat, CAMPUS_CENTER.lng],
      zoom:   CAMPUS_ZOOM_L,
      layers: [satLayer, labelLayer]
    });

    _lfStyleControls();
    setTimeout(() => { if (placeholder) placeholder.style.display = 'none'; }, 1200);
    _lfAddMarkers();
  }

  function _lfAddMarkers() {
    if (typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach(site => {
      if (!site.lat || !site.lng || site.isEphemeral) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const hex = _rgbToHex(r, g, b);

      const icon = L.divIcon({
        className:   '',
        html:        _pinSVG(hex),
        iconSize:    [36, 46],
        iconAnchor:  [18, 46],
        popupAnchor: [0, -50]
      });

      const marker = L.marker([site.lat, site.lng], { icon, title: site.name })
        .addTo(_lfMap)
        .bindPopup(_popupHTML(site), { maxWidth: 260, className: 'ava-map-popup' });

      _lfMarkers[site.id] = marker;
    });
  }

  function _lfFocusSite(siteId) {
    const cfg = typeof SITE_CONFIGS !== 'undefined' ? SITE_CONFIGS[siteId] : null;
    if (!cfg?.lat || !_lfMap) return;
    _lfMap.setView([cfg.lat, cfg.lng], SITE_ZOOM_L, { animate: true, duration: 1.2 });
    setTimeout(() => _lfMarkers[siteId]?.openPopup(), 800);
  }

  function _lfResetView() {
    if (!_lfMap) return;
    _lfMap.closePopup();
    _lfMap.setView([CAMPUS_CENTER.lat, CAMPUS_CENTER.lng], CAMPUS_ZOOM_L, { animate: true });
  }

  function _lfStyleControls() {
    const s = document.createElement('style');
    s.textContent = `
      .leaflet-control-zoom a { background:rgba(0,70,132,.9)!important; color:#fff!important; font-weight:700!important; border-color:rgba(255,255,255,.2)!important; }
      .leaflet-control-zoom a:hover { background:#004684!important; }
      .leaflet-control-attribution { font-size:9px!important; background:rgba(0,0,0,.5)!important; color:rgba(255,255,255,.6)!important; }
      .leaflet-control-attribution a { color:rgba(255,255,255,.7)!important; }
      .ava-map-popup .leaflet-popup-content-wrapper { border-radius:12px!important; box-shadow:0 8px 32px rgba(0,0,0,.18)!important; padding:0!important; overflow:hidden; }
      .ava-map-popup .leaflet-popup-content { margin:14px!important; }
      .ava-map-popup .leaflet-popup-tip-container { display:none; }
    `;
    document.head.appendChild(s);
  }

  /* ════════════════════════════════════════════════════════
     SHARED HELPERS
  ════════════════════════════════════════════════════════ */

  function _popupHTML(site) {
    const [r, g, b] = site.pinColor || [253, 185, 39];
    const accent = _rgbToHex(r, g, b);
    const score  = site.baselineScore || 0;
    const pct    = Math.round((score / 200) * 100);
    return `
      <div style="font-family:'Inter',system-ui,sans-serif;width:220px">
        <img src="${site.baselineImage}" alt="${site.name}"
             style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block">
        <div style="font-size:13px;font-weight:800;color:#002B52;margin-bottom:2px">${site.name}</div>
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#777;margin-bottom:8px">${site.college}</div>
        <div style="background:#f5f6fa;border-radius:6px;padding:6px 10px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
            <span style="color:#666">SITES v2 Baseline</span>
            <strong style="color:#004684">${score}/200</strong>
          </div>
          <div style="background:#e0e0e0;border-radius:4px;height:6px;overflow:hidden">
            <div style="background:${accent};width:${pct}%;height:100%;border-radius:4px"></div>
          </div>
        </div>
        <button onclick="openSiteCard('${site.id}')"
                style="width:100%;padding:9px;background:linear-gradient(135deg,#004684,#002B52);color:#fff;
                       border:none;border-radius:8px;cursor:pointer;font-family:inherit;font-size:13px;
                       font-weight:700;letter-spacing:.3px">
          Design with AVA →
        </button>
      </div>`;
  }

  function _pinSVG(hex) {
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="40" height="50" viewBox="0 0 40 50">
        <filter id="sh"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity=".3"/></filter>
        <path filter="url(#sh)"
              d="M20 2C11.16 2 4 9.16 4 18c0 12 16 30 16 30S36 30 36 18C36 9.16 28.84 2 20 2z"
              fill="${hex}" stroke="white" stroke-width="2.5"/>
        <circle cx="20" cy="18" r="7" fill="white" opacity=".9"/>
      </svg>`)}`;
  }

  function _rgbToHex(r, g, b) {
    return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  /* ── Marker refresh (called after Firestore projects merge) ── */

  function _cemRefreshMarkers() {
    if (!_cemViewer || typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach(site => {
      if (!site.lat || !site.lng || _cemEntities[site.id]) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const entity = _cemViewer.entities.add({
        id:       site.id,
        name:     site.name,
        position: Cesium.Cartesian3.fromDegrees(site.lng, site.lat, CAMPUS_ALT + 15),
        billboard: {
          image:                    _pinSVG(_rgbToHex(r, g, b)),
          width:                    44,
          height:                   55,
          verticalOrigin:           Cesium.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scaleByDistance:          new Cesium.NearFarScalar(200, 1.4, 8000, 0.5)
        }
      });
      _cemEntities[site.id] = entity;
    });
  }

  function _gmRefreshMarkers() {
    if (!_gmMap || typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach(site => {
      if (!site.lat || !site.lng || _gmMarkers[site.id]) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const marker = new google.maps.Marker({
        position: { lat: site.lat, lng: site.lng },
        map: _gmMap, title: site.name,
        animation: google.maps.Animation.DROP,
        icon: { url: _pinSVG(_rgbToHex(r, g, b)), scaledSize: new google.maps.Size(40, 50), anchor: new google.maps.Point(20, 50) }
      });
      const infoWin = new google.maps.InfoWindow({ content: _popupHTML(site), maxWidth: 260 });
      marker.addListener('click', () => {
        Object.values(_gmInfoWin).forEach(iw => iw.close());
        infoWin.open(_gmMap, marker);
      });
      _gmMarkers[site.id] = marker;
      _gmInfoWin[site.id] = infoWin;
    });
  }

  function _lfRefreshMarkers() {
    if (!_lfMap || typeof SITE_CONFIGS === 'undefined') return;
    Object.values(SITE_CONFIGS).forEach(site => {
      if (!site.lat || !site.lng || _lfMarkers[site.id]) return;
      const [r, g, b] = site.pinColor || [253, 185, 39];
      const icon = L.divIcon({ className: '', html: _pinSVG(_rgbToHex(r, g, b)), iconSize: [36, 46], iconAnchor: [18, 46], popupAnchor: [0, -50] });
      const marker = L.marker([site.lat, site.lng], { icon, title: site.name })
        .addTo(_lfMap)
        .bindPopup(_popupHTML(site), { maxWidth: 260, className: 'ava-map-popup' });
      _lfMarkers[site.id] = marker;
    });
  }

  function refreshMarkers() {
    if (_mode === 'cesium')       _cemRefreshMarkers();
    else if (_mode === 'google')  _gmRefreshMarkers();
    else if (_mode === 'leaflet') _lfRefreshMarkers();
  }

  return {
    init, focusSite, resetView, isReady, searchNearby, refreshMarkers, switchMode, toggleDroneScan,
    hidePopup: _cemHidePopup,
    getViewer: () => _cemViewer,
    getGoogleTileset: () => _cemGoogleTileset,
    setGoogle3DVisible: (visible) => {
      if (_cemGoogleTileset) {
        _cemGoogleTileset.show = !!visible;
        if (_cemViewer) _cemViewer.scene.requestRender();
      }
    },
    get mode() { return _mode; },
    get droneScanActive() { return _droneLayers.visible; }
  };
})();
