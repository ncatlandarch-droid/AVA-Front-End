/* AVA V.4 — Core Application (Slim Orchestrator)
 * Site configs:    js/site-configs.js      → window.SITE_CONFIGS
 * Design engine:   js/design-engine.js     → window.DESIGN_ENGINE
 * Gallery panel:   js/gallery-panel.js     → window.GALLERY
 * Aggregate viz:   js/aggregate-engine.js  → window.AGGREGATE
 * Community/Auth:  community.js            → window.COMMUNITY
 * Voice/TTS:       tts.js                  → window.AVA_TTS
 * 3D Map:          geo.js                  → CesiumJS / Google Maps / Leaflet
 */

// ========== STATE ==========
let state = {
  activeSite: null,
  gmapsKey:     localStorage.getItem('ava_gmaps_key')      || '',
  cesiumToken:  localStorage.getItem('ava_cesium_token')   || '',
  geminiKey:  localStorage.getItem('ava_gemini_key') || '',
  geminiModel: localStorage.getItem('ava_gemini_model') || 'gemini-2.5-flash-image',
  firebaseConfig: null,
  currentScore: 0, sectionScores: [0,0,0,0,0,0,0,0,0,0], currentTier: 'none',
  currentPrompt: '', generatedImageBase64: null, generatedImageMimeType: 'image/png',
  workingBaselineBase64: null, originalBaselineBase64: null,
  iterationCount: 0, cumulativePrompts: [],
  iterateMode: true,  // true = build on previous image, false = fresh from original baseline
  referenceImageBase64: null, referenceImageMimeType: null,
  designHistory: [],       // P3: undo history — array of { imageBase64, scores, tier, prompts, score }
  currentHistoryIndex: -1, // Tracks active history design without truncating history stack
  seasonalImages: {}       // P1: cached seasonal images { spring, summer, fall, winter }
};

// ========== DEBUG LOG CAPTURE ==========
// Captures console errors/warnings for easy sharing (Ctrl+Shift+D to copy)
const _debugLog = [];
const _maxDebugEntries = 100;
const _origConsole = { log: console.log, warn: console.warn, error: console.error };

['log', 'warn', 'error'].forEach(level => {
  console[level] = (...args) => {
    _origConsole[level](...args);
    const msg = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 0) : String(a)).join(' ');
    // Only capture AVA-related logs
    if (msg.includes('[AVA') || msg.includes('[Think') || level !== 'log') {
      _debugLog.push({ t: new Date().toISOString().slice(11,19), l: level[0].toUpperCase(), m: msg.substring(0, 300) });
      if (_debugLog.length > _maxDebugEntries) _debugLog.shift();
    }
  };
});

window.copyDebugLog = function() {
  const header = `AVA Debug Log — ${new Date().toISOString()}\nModel: ${state.geminiModel}\nSite: ${state.activeSite || 'none'}\nScore: ${state.currentScore}/200 (${state.currentTier})\n${'─'.repeat(60)}\n`;
  const lines = _debugLog.map(e => `[${e.t}] ${e.l} ${e.m}`).join('\n');
  navigator.clipboard.writeText(header + lines).then(() => {
    if (typeof showToast === 'function') showToast('Debug log copied to clipboard!', 'success');
  });
};

// Ctrl+Shift+D shortcut + collapsible AVA Geoscope Co-Pilot sidebar
document.addEventListener('keydown', e => {
  if (e.ctrlKey && e.shiftKey && e.key === 'D') { e.preventDefault(); window.copyDebugLog(); }
});

window.toggleAvaSidebar = function(forceCollapsed) {
  const ws = document.getElementById('appWorkspace');
  if (!ws) return;
  const nextCollapsed = (typeof forceCollapsed === 'boolean')
    ? forceCollapsed
    : !ws.classList.contains('ava-collapsed');
  ws.classList.toggle('ava-collapsed', nextCollapsed);
  const collapseBtn = document.getElementById('btnCollapseAvaSidebar');
  if (collapseBtn) collapseBtn.setAttribute('aria-expanded', String(!nextCollapsed));
  try { localStorage.setItem('ava_sidebar_collapsed', nextCollapsed ? '1' : '0'); } catch (_) {}
  // Reflow CesiumJS / Google Maps / Leaflet cleanly after grid transition
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
    const viewer = window.GEO?.getViewer?.();
    if (viewer && viewer.resize) {
      try { viewer.resize(); viewer.scene.requestRender(); } catch (_) {}
    }
  }, 260);
};

document.addEventListener('DOMContentLoaded', () => {
  try {
    if (localStorage.getItem('ava_sidebar_collapsed') === '1') {
      window.toggleAvaSidebar(true);
    }
  } catch (_) {}
});

// ── Deep Link Navigation — QR code project entry ──
function handleHashNavigation() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('&')[0].trim();
  if (!raw || !window.SITE_CONFIGS) return;

  // Find matching project (exact match or case-insensitive)
  const siteId = Object.keys(SITE_CONFIGS).find(id => 
    id === raw || id.toLowerCase() === raw.toLowerCase()
  );
  if (!siteId) {
    console.warn(`[AVA Deep Link] No project found for hash: ${raw}`);
    return;
  }

  console.log(`[AVA Deep Link] Opening project: ${siteId}`);
  
  // Switch to map view and open the project
  if (typeof switchView === 'function') switchView('map');
  openDesignSheet(siteId);

  // Show welcome overlay for QR code visitors (unless they've been onboarded)
  if (!localStorage.getItem('ava_onboarded')) {
    const config = SITE_CONFIGS[siteId];
    setTimeout(() => showWelcomeOverlay(config?.name || siteId), 1000);
  }

  // Poll until map is ready, then fly to the site
  let attempts = 0;
  const maxAttempts = 50; // 10 seconds
  const checkGeo = setInterval(() => {
    attempts++;
    if (window.GEO && GEO.isReady && GEO.isReady()) {
      GEO.focusSite(siteId);
      clearInterval(checkGeo);
      console.log(`[AVA Deep Link] Map focused on ${siteId}`);
    } else if (attempts >= maxAttempts) {
      clearInterval(checkGeo);
      console.warn(`[AVA Deep Link] Map not ready after 10s, skipping fly-to`);
    }
  }, 200);
}

// ========== INIT ==========
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  // Always start fresh — force cascade to try pro model first
  localStorage.removeItem('ava_gemini_model');
  state.geminiModel = 'gemini-3-pro-image';
  buildSitesList();

  // GALLERY.init() is called by community.js AFTER Firebase auth is confirmed.
  // This prevents the race condition where listenDesigns() fired before Firebase was ready.
  // Fallback: if Firebase never loads (e.g. no config), show empty state gracefully.
  setTimeout(() => {
    if (typeof GALLERY !== 'undefined' && !GALLERY._started) {
      console.warn('[AVA] Firebase took too long — GALLERY starting without live feed');
      GALLERY._started = true;
      // allDesigns stays empty — shows "No designs yet" message
      GALLERY.render();
    }
  }, 8000); // 8s graceful timeout
  COMMUNITY.listenContributions(() => {
    /* Future: render PPGIS contributions on map */
  });

  addChatMessage('ava', "Welcome to <strong>AVA V.4</strong>! I'm your Adaptive Visualization Assistant. Switch to <strong>Projects</strong> to browse project sites or ask me anything about the map.", true);
  initBeforeAfterSlider();
  initGeoMap();
  updateScoreboard();

  // Initialize i18n (multi-language)
  if (window.AVA_I18N) {
    AVA_I18N.init().then(() => {
      // Sync language selector in settings with saved language
      const langSel = document.getElementById('settingLanguage');
      if (langSel) langSel.value = AVA_I18N.getLang();
    });
  }

  // Deep link navigation (QR code project entry)
  handleHashNavigation();
  window.addEventListener('hashchange', handleHashNavigation);

  // Show welcome for first-time visitors (no deep link)
  if (!window.location.hash && !localStorage.getItem('ava_onboarded')) {
    setTimeout(() => showWelcomeOverlay(null), 2000);
  }
});

// ========== HEADER SCOREBOARD ==========
function updateScoreboard() {
  const countEl = document.getElementById('scoreboardSiteCount');
  const topEl   = document.getElementById('scoreboardTopScore');
  if (!countEl || !topEl || typeof SITE_CONFIGS === 'undefined') return;
  const sites = Object.values(SITE_CONFIGS).filter(s => !s.isEphemeral);
  countEl.textContent = sites.length;
  // Average baseline scores; prefer any session-updated score for the active site
  const siteScores = sites.map(s => {
    const session = sessionStorage.getItem(`ava_score_${s.id}`);
    return session !== null ? parseInt(session, 10) : (s.baselineScore || 0);
  });
  const avgScore = siteScores.length
    ? Math.round(siteScores.reduce((a, b) => a + b, 0) / siteScores.length)
    : 0;
  topEl.textContent = avgScore;
}

// ========== VIEW TOGGLE (3D View ↔ Projects) ==========
function switchView(view) {
  const appWorkspace = document.getElementById('appWorkspace');
  const projectsView = document.getElementById('projectsGalleryView');
  const btnMap = document.getElementById('btnMapView');
  const btnProjects = document.getElementById('btnProjectsView');

  if (window.AVA_TTS) AVA_TTS.stop();

  const isSheetOpen = document.body.classList.contains('workspace-active');
  if (view === 'projects') {
    if (appWorkspace) appWorkspace.style.display = 'none';
    projectsView.style.display = 'flex';
    btnMap.classList.remove('active');
    btnProjects.classList.add('active');
    buildProjectsGallery();
  } else {
    if (appWorkspace) appWorkspace.style.display = isSheetOpen ? 'none' : 'grid';
    projectsView.style.display = 'none';
    btnMap.classList.add('active');
    btnProjects.classList.remove('active');
  }
}

// ========== BUILD SITES LIST (handled by gallery-panel.js) ==========
function buildSitesList() {
  // Sites list rendering is handled by GALLERY.init() and the Projects tab.
  // This stub prevents ReferenceError during init.
}

// ========== CANVAS / MAP INIT ==========
async function initGeoMap() {
  if (!window.GEO) return;
  let gmapsKey = '', cesiumToken = '';
  try {
    const [mapsResp, cesiumResp] = await Promise.all([
      fetch('/.netlify/functions/google-maps-config'),
      fetch('/.netlify/functions/cesium-config')
    ]);
    if (mapsResp.ok)   { const d = await mapsResp.json();   gmapsKey    = d.key   || ''; }
    if (cesiumResp.ok) { const d = await cesiumResp.json(); cesiumToken = d.token || ''; }
  } catch (_) { /* Netlify functions not available locally — fine */ }

  if (!gmapsKey)    gmapsKey    = localStorage.getItem('ava_gmaps_key')      || '';
  if (!cesiumToken) cesiumToken = localStorage.getItem('ava_cesium_token')   || '';

  GEO.init(gmapsKey || undefined, cesiumToken || undefined);
}


// ========== UI & INTERACTION ==========
window._projectsGalleryFilter = 'all';

function setProjectsGalleryFilter(mode) {
  window._projectsGalleryFilter = mode || 'all';
  buildProjectsGallery();
}

function buildProjectsGallery() {
  const grid = document.getElementById('projectsGalleryGrid');
  const filterBar = document.getElementById('projectsFilterBar');
  if (!grid) return;

  const campusSites = Object.values(SITE_CONFIGS).filter(c => !c.isCapstone && !c.isEphemeral);
  if (filterBar) {
    filterBar.innerHTML = '';
    filterBar.style.display = 'none';
  }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const cards = [];

  campusSites.forEach(c => {
    cards.push(`
      <div class="project-card" id="siteItem-${c.id}" onclick="openSiteCard('${c.id}')">
        <div class="project-card-hero">
          <img src="${c.baselineImage}" alt="${esc(c.name)}" loading="lazy">
          <div class="project-card-overlay">
            <div class="project-card-score">${c.baselineScore}<span>/200</span></div>
          </div>
        </div>
        <div class="project-card-content">
          <h3 class="project-card-title">${esc(c.name)}</h3>
          <div class="project-card-subtitle">${esc(c.college)}</div>
          <p class="project-card-desc">${esc(c.history?.summary?.substring(0, 120) || c.popupDesc)}…</p>
          <div class="project-card-meta">
            ${(c.popupStats || []).map(s => `<div class="project-card-stat"><strong>${esc(s.value)}</strong><span>${esc(s.label)}</span></div>`).join('')}
          </div>
          <div class="project-card-team">
            ${(c.team || []).map(t => `<div class="project-card-avatar" title="${esc(t.name)} — ${esc(t.role)}">${esc(t.name.charAt(0))}</div>`).join('')}
          </div>
          <div class="project-card-actions">
            <button type="button" class="project-card-btn" onclick="event.stopPropagation(); openDesignSheet('${c.id}'); switchView('map');">
              <span class="material-symbols-outlined" aria-hidden="true">brush</span> Start Design with AVA
            </button>
            ${c.studioUrl ? `<a href="${esc(c.studioUrl)}" class="project-card-studio-btn" onclick="event.stopPropagation()" title="Open Interactive 3D Studio for ${esc(c.shortName)}"><span class="material-symbols-outlined" aria-hidden="true">view_in_ar</span> ${esc(c.studioLabel || '3D Studio')}</a>` : ''}
          </div>
        </div>
      </div>`);
  });

  grid.innerHTML = cards.join('');
}

// ========== DUAL STUDIO MODE (2D Master Plan vs 3D Perspective) ==========
function switchStudioMode(mode) {
  state.designMode = mode;
  const btnMP = document.getElementById('btnModeMasterPlan');
  const btnP = document.getElementById('btnModePerspective');
  if (btnMP) btnMP.classList.toggle('active', mode === 'masterplan');
  if (btnP) btnP.classList.toggle('active', mode === 'perspective');

  const syncBtn = document.getElementById('btnSyncPerspective');
  if (syncBtn) {
    const hasPrompts = state.cumulativePrompts && state.cumulativePrompts.length > 0;
    syncBtn.style.display = (mode === 'perspective' && hasPrompts) ? 'flex' : 'none';
  }
}

async function syncPerspectiveFromMasterPlan() {
  if (!state.cumulativePrompts || !state.cumulativePrompts.length) {
    if (typeof showToast === 'function') showToast('Create a Master Plan first!', 'warn');
    return;
  }
  switchStudioMode('perspective');
  addChatMessage('ava', '✨ Generating photorealistic 3D Perspective from your Master Plan design...', false);
  if (typeof speakAVA === 'function') speakAVA('Rendering photorealistic 3D perspective from your master plan.');
  
  const promptSummary = state.cumulativePrompts.join('; ');
  handleDesign(promptSummary);
}

// ========== DESIGN SHEET ==========
function openDesignSheet(siteId) {
  state.activeSite = siteId;
  const config = SITE_CONFIGS[siteId];
  if (!config) return;

  const defaultMode = siteId.startsWith('parcel_') ? 'masterplan' : 'perspective';
  switchStudioMode(defaultMode);

  // Hide studio mode bar (2D/3D tabs) for non-parcel sites — they're always 3D Perspective
  const studioBar = document.getElementById('studioModeBar');
  if (studioBar) studioBar.style.display = siteId.startsWith('parcel_') ? 'flex' : 'none';

  const btnRenderPlan = document.getElementById('btnRenderPlan');
  if (btnRenderPlan) btnRenderPlan.style.display = siteId.startsWith('parcel_') ? '' : 'none';

  // Update URL hash for deep linking / sharing
  if (window.location.hash !== '#' + siteId) {
    history.replaceState(null, '', '#' + siteId);
  }

  state.currentScore = 0; state.sectionScores = [0,0,0,0,0,0,0,0,0,0]; state.currentTier = 'none';
  state.iterationCount = 0; state.cumulativePrompts = [];
  state.workingBaselineBase64 = null; state.originalBaselineBase64 = null;
  state.generatedImageBase64 = null; state.currentCostEstimate = null;
  state.designHistory = []; state.currentHistoryIndex = -1; state.seasonalImages = {};
  if (typeof _visionCostCache !== 'undefined') _visionCostCache.clear();

  const costBadge = document.getElementById('costBadge');
  if (costBadge) costBadge.style.display = 'none';
  const costBadgeTotal = document.getElementById('costBadgeTotal');
  if (costBadgeTotal) costBadgeTotal.textContent = '';

  document.getElementById('sheetSiteName').textContent = config.shortName;
  document.getElementById('iterationBadge').textContent = 'Iteration 0';

  // Wire alternate baseline view switcher (e.g., Whole 66.1-Ac Parcel vs Phase 1 Barn Close-Up) & 3D Studio pill
  const viewSw = document.getElementById('sheetViewSwitcher');
  if (viewSw) {
    if (config.alternateBaselines) {
      const activeKey = config._activeBaselineKey || config.defaultBaselineView || Object.keys(config.alternateBaselines)[0];
      config._activeBaselineKey = activeKey;
      const activeAlt = config.alternateBaselines[activeKey];
      if (activeAlt) {
        config.baselineImage = activeAlt.image;
        if (activeAlt.siteContext) config.siteContext = activeAlt.siteContext;
      }
      viewSw.innerHTML = Object.entries(config.alternateBaselines).map(([k, v]) =>
        `<button type="button" class="sheet-view-btn ${k === activeKey ? 'active' : ''}" onclick="switchSiteBaselineView('${k}')">${escapeHTML(v.label)}</button>`
      ).join('');
      viewSw.style.display = 'inline-flex';
    } else {
      viewSw.style.display = 'none';
      viewSw.innerHTML = '';
    }
  }
  const sheetStudioBtn = document.getElementById('sheetOpen3DStudio');
  if (sheetStudioBtn) {
    if (config.studioUrl) {
      sheetStudioBtn.href = config.studioUrl;
      const lbl = document.getElementById('sheetOpen3DStudioLabel');
      if (lbl) lbl.textContent = config.studioLabel || '3D Studio';
      sheetStudioBtn.style.display = 'inline-flex';
    } else {
      sheetStudioBtn.style.display = 'none';
    }
  }

  const baseImgEl = document.getElementById('baselineImg');
  if (baseImgEl) {
    baseImgEl.src = config.baselineImage;
    const setAspect = () => {
      if (baseImgEl.naturalWidth && baseImgEl.naturalHeight) {
        document.documentElement.style.setProperty('--canvas-aspect', `${baseImgEl.naturalWidth} / ${baseImgEl.naturalHeight}`);
      }
    };
    if (baseImgEl.complete) setAspect();
    else baseImgEl.onload = setAspect;
  }
  document.getElementById('baselineLabel').textContent = 'BASELINE — ' + config.name;
  document.getElementById('baselineView').style.display = 'block';
  document.getElementById('beforeAfterView').style.display = 'none';
  document.getElementById('canvasActions').style.display = 'none';
  const btnUndo = document.getElementById('btnUndo'); if (btnUndo) btnUndo.style.display = 'none';
  const btnSeasonal = document.getElementById('btnSeasonal'); if (btnSeasonal) btnSeasonal.style.display = 'none';
  const btnEditRegion = document.getElementById('btnEditRegion'); if (btnEditRegion) btnEditRegion.style.display = 'none';
  if (typeof INFILL_TOOL !== 'undefined' && INFILL_TOOL.isActive) INFILL_TOOL.deactivate();
  const versionsBar = document.getElementById('versionsBar'); if (versionsBar) versionsBar.style.display = 'none';
  const timeline = document.getElementById('historyTimeline'); if (timeline) { timeline.style.display = 'none'; timeline.innerHTML = ''; }
  const iterChip = document.getElementById('iterationContextChip'); if (iterChip) iterChip.style.display = 'none';

  if (window.AVA_TTS) {
    AVA_TTS.stop();
    const isMuted = AVA_TTS.isMuted();
    document.querySelectorAll('.ava-voice-toggle').forEach(vt => {
      vt.classList.toggle('muted', isMuted);
      vt.classList.remove('speaking');
      vt.title = isMuted ? 'AVA Voice OFF — click to unmute' : 'AVA Voice ON — click to mute';
    });
  }

  initScorePanel();
  document.getElementById('designSheet').classList.add('open');
  document.body.classList.add('workspace-active');
  const appWs = document.getElementById('appWorkspace');
  if (appWs) appWs.style.display = 'none';
  scrollWorkspaceTo('canvas');

  if (window.GEO?.isReady() && !config.isEphemeral) GEO.focusSite(siteId);

  const chat = document.getElementById('avaChatMessages');
  chat.innerHTML = '';
  addChatMessage('ava', `Welcome to ${config.name}! ${config.history?.summary || ''} Tell me what you'd like to design, or click Auto-Design.`, true);
  _offerSessionRestore(siteId);


  if (siteId.startsWith('parcel_') && config.imageBounds && window.DESIGN_CANVAS) {
    DESIGN_CANVAS.init('beforeAfterView', config.imageBounds);
  }

  // Trigger aerial vision analysis for parcel-type sites
  if (siteId.startsWith('parcel_') && config.baselineImage && window.DESIGN_ENGINE?.analyzeParcelAerial) {
    addChatMessage('ava', 'Reading your site from the aerial…', false);
    DESIGN_ENGINE.analyzeParcelAerial(config).then(result => {
      if (!result) return;
      const { text, baselines } = result;
      const msgs = document.getElementById('avaChatMessages');
      // Replace the "Reading…" placeholder with the real analysis
      const placeholder = msgs.querySelector('.chat-msg.ava:last-child');
      const html = (text || '').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
      if (placeholder && placeholder.textContent.includes('Reading your site')) {
        placeholder.innerHTML = html;
      } else {
        addChatMessage('ava', text || '', false);
      }
      // Apply baseline scores to all metrics systems and refresh score panel
      if (baselines) {
        config.metricsBaselines = baselines;
        config.baselineScore = baselines.sites || 0;
        initScorePanel();
      }
    }).catch(() => {});
  }
}

function renderParcelOverlay(config) {
  // Place overlay on the designed (before/after) view — baseline has boundary baked in
  const viewport = document.getElementById('beforeAfterView');
  viewport.querySelectorAll('.parcel-svg-overlay').forEach(el => el.remove());
  if (!config.parcelRing?.length || !config.imageBounds) return;

  const { s, w, n, e } = config.imageBounds;
  const latRange = n - s;
  const lngRange = e - w;

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('parcel-svg-overlay');
  svg.setAttribute('viewBox', '0 0 800 600');
  svg.setAttribute('preserveAspectRatio', 'none');

  const points = config.parcelRing.map(pt => {
    const x = ((pt.lng - w) / lngRange * 800).toFixed(1);
    const y = ((n - pt.lat) / latRange * 600).toFixed(1);
    return `${x},${y}`;
  }).join(' ');

  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  poly.setAttribute('points', points);
  poly.setAttribute('fill', 'rgba(253,185,39,0.10)');
  poly.setAttribute('stroke', '#FDB927');
  poly.setAttribute('stroke-width', '4');
  poly.setAttribute('stroke-dasharray', '10,5');
  poly.setAttribute('stroke-linejoin', 'round');

  svg.appendChild(poly);
  viewport.appendChild(svg);
}

function closeDesignSheet() {
  if (window.AVA_TTS) AVA_TTS.stop();
  document.getElementById('designSheet').classList.remove('open');
  document.body.classList.remove('workspace-active');
  const appWs = document.getElementById('appWorkspace');
  if (appWs && state.currentView !== 'projects') appWs.style.display = 'grid';
  if (window.GEO?.isReady()) GEO.resetView();

  // Clear deep link hash
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname);
  }
}

// ========== DESIGN PIPELINE ==========
// ── Reference Image Upload Handlers ──
function handleRefImageUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) { alert('Image must be under 10 MB'); return; }
  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    state.referenceImageBase64 = dataUrl.split(',')[1];
    state.referenceImageMimeType = file.type || 'image/png';
    document.getElementById('refImageThumb').src = dataUrl;
    document.getElementById('refImagePreview').style.display = 'flex';
  };
  reader.readAsDataURL(file);
}

function removeRefImage() {
  state.referenceImageBase64 = null;
  state.referenceImageMimeType = null;
  document.getElementById('refImagePreview').style.display = 'none';
  document.getElementById('refImageThumb').src = '';
  document.getElementById('refImageInput').value = '';
}

// ── Clipboard Paste → Reference/Inspiration Image ──
// Ctrl+V or Cmd+V an image anywhere on the page to attach it as inspiration
document.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      e.preventDefault();
      const blob = item.getAsFile();
      if (!blob) return;
      if (blob.size > 10 * 1024 * 1024) { showToast('Image must be under 10 MB', 'warn'); return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target.result;
        state.referenceImageBase64 = dataUrl.split(',')[1];
        state.referenceImageMimeType = blob.type || 'image/png';
        document.getElementById('refImageThumb').src = dataUrl;
        document.getElementById('refImagePreview').style.display = 'flex';
        showToast('📋 Inspiration image pasted from clipboard!', 'success');
        console.log('[AVA] Clipboard image attached as reference (' + Math.round(blob.size / 1024) + ' KB)');
      };
      reader.readAsDataURL(blob);
      return; // Only handle first image
    }
  }
});

// Close dropdowns on outside click
document.addEventListener('click', (e) => {
  const dd = document.getElementById('downloadDropdown');
  if (dd && !dd.contains(e.target)) dd.classList.remove('open');
});

// Conversational Q&A handler for user questions & help requests in Design view
async function answerUserQuestion(question) {
  const typingEl = addTypingIndicator();
  const config = SITE_CONFIGS[state.activeSite] || {};
  const promptText = question.trim();
  
  const siteName = config.name || state.activeSite || 'this site';
  const siteHistory = config.history?.summary || '';
  const currentScore = state.currentScore || 0;
  const currentTier = state.currentTier || 'none';
  const cumulative = (state.cumulativePrompts || []).join('; ');

  const systemPrompt = `You are AVA (Adaptive Visualization Assistant), an AI landscape architecture and GIS assistant by Think! Design and Planning, LLC.
You are helping a designer working on the project site: "${siteName}".
Site Background: ${siteHistory}
Current SITES v2 Score: ${currentScore}/200 (${currentTier} tier).
Current Design Elements: ${cumulative || 'None yet'}.

The user asked you a question or requested help.
Give a warm, highly knowledgeable, and concise answer (2-3 sentences max).
Explain landscape architecture concepts, SITES v2 sustainability credits, site details, cost estimation, or how to use AVA if asked.`;

  try {
    const payload = {
      contents: [{ parts: [{ text: `User Question: "${promptText}"` }] }],
      system_instruction: { parts: [{ text: systemPrompt }] }
    };
    
    let answerText = '';
    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (isLocal && state.geminiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${state.geminiKey}`;
      const resp = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok) {
        const data = await resp.json();
        answerText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    } else if (!isLocal) {
      const resp = await fetch('/.netlify/functions/gemini-proxy', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-2.5-flash', payload })
      });
      if (resp.ok) {
        const data = await resp.json();
        answerText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }
    }

    if (!answerText) {
      answerText = `I'm AVA, your design assistant for ${siteName}. You can type design requests like "add a reflection pool", "add native rain gardens", or click ✨ Auto-Design to generate a complete SITES v2 landscape plan!`;
    }

    typingEl.remove();
    addChatMessage('ava', answerText);
    speakAVA(answerText);
  } catch (err) {
    typingEl.remove();
    const fallback = `I'm here to help! Describe what you'd like to add to ${siteName} (such as trees, stone paths, or rain gardens), or click ✨ Auto-Design to start.`;
    addChatMessage('ava', fallback);
    speakAVA(fallback);
  }
}

async function handleDesign(override) {
  const input = document.getElementById('promptInput');
  const prompt = override || input.value.trim();
  if (!prompt) return;
  if (!override) input.value = '';

  // Hide smart prompts once user submits — they don't need starter hints anymore
  const spBar = document.getElementById('smartPromptsBar');
  if (spBar) spBar.style.display = 'none';

  addChatMessage('user', escapeHTML(prompt));

  // Detect if user prompt is a Q&A question / help request instead of a design command
  const lowerPrompt = prompt.toLowerCase().trim();
  // A polite request such as "Can you add a pond?" or "Could you put benches under the tree?" is a DESIGN request,
  // not a question. Only treat it as Q&A when it has no design verb (phones often add "?" or polite openers).
  const hasDesignVerb = /\b(add|adding|put|place|plant|install|build|create|include|insert|replace|remove|change|swap|move|make|use|want|need|would like|i'd like|show me|give me|more|less|bigger|smaller|instead)\b/.test(lowerPrompt);
  const looksLikeQuestion = lowerPrompt.endsWith('?') ||
    /^(how|what|why|where|who|can you|could you|help|tell me|explain|is there|are there|does|do i|should i)\b/.test(lowerPrompt);
  const isQuestion = looksLikeQuestion && !hasDesignVerb;

  if (isQuestion) {
    answerUserQuestion(prompt);
    return;
  }

  const DE_ref = window.DESIGN_ENGINE || {};
  const isAuto = (prompt === 'make something beautiful');
  const isBoost = (prompt === 'boost');
  state.lastDesignSource = isAuto ? 'auto' : (isBoost ? 'boost' : 'typed');
  const finalPrompt = isBoost ? (DE_ref.getBoostPrompt ? DE_ref.getBoostPrompt() : '') : isAuto ? (DE_ref.getAutoDesignPrompt ? DE_ref.getAutoDesignPrompt() : '') : prompt;
  let designPrompt = finalPrompt;
  let expansionSummary = null;
  let siteAreaSF = 15000;
  if (typeof window.COST_MODULE !== 'undefined' && window.COST_MODULE.expandQuantities) {
    const expansion = window.COST_MODULE.expandQuantities(finalPrompt, state.activeSite);
    siteAreaSF = expansion.siteAreaSF;
    if (expansion.matchedItems.length > 0) {
      designPrompt = expansion.enrichedPrompt;
      expansionSummary = expansion.summary;
    }
  }
  state.currentPrompt = designPrompt;
  state.cumulativePrompts.push(designPrompt);

  // Score updates only after the scene renders — not on input
  const DE = window.DESIGN_ENGINE || {};

  const typingEl = addTypingIndicator();

  // Show quantity expansion summary in chat
  if (expansionSummary) {
    addChatMessage('ava', `📐 <strong>Design Specification</strong> (based on ${Math.round(siteAreaSF).toLocaleString()} SF site):\n${expansionSummary}\n\n<em>Generating visualization...</em>`, false);
  }
  const btn = document.getElementById('btnVisualize');
  btn.disabled = true; btn.classList.add('loading');

  try {
    const config = SITE_CONFIGS[state.activeSite];
    const isParcel = config.id?.startsWith('parcel_');

    if (!state.originalBaselineBase64) {
      state.originalBaselineBase64 = await imageToBase64(config.baselineImage);
    }
    // ITERATION ENGINE: use previous design when iterating, original when fresh
    const useIterate = state.iterateMode && state.iterationCount > 0 && state.workingBaselineBase64;
    const baselineBase64 = useIterate ? state.workingBaselineBase64 : state.originalBaselineBase64;

    let result;
    if (isParcel && state.designMode === 'masterplan' && window.DESIGN_CANVAS) {
      // PLAN VIEW VECTOR MODE: text-only Gemini → DESIGN_ELEMENTS JSON → SVG canvas
      const planPrompt = DE.buildPlanViewPrompt ? DE.buildPlanViewPrompt(finalPrompt) : finalPrompt;
      result = await (DE.callGeminiTextOnly ? DE.callGeminiTextOnly(planPrompt, baselineBase64) : { text: '' });
    } else {
      // VISUALIZATION MODE: img2img Gemini → photorealistic perspective or 2D master plan aerial render
      const systemPrompt = (state.designMode === 'masterplan' && DE.build2DMasterPlanImagePrompt)
        ? DE.build2DMasterPlanImagePrompt(finalPrompt, state.activeSite)
        : (DE.buildGeminiPrompt ? DE.buildGeminiPrompt(finalPrompt, useIterate) : buildGeminiPrompt(finalPrompt, useIterate));
      const refImg = state.referenceImageBase64 || null;
      const refMime = state.referenceImageMimeType || 'image/png';
      result = await (DE.callGeminiAPI ? DE.callGeminiAPI(systemPrompt, baselineBase64, refImg, refMime, state.originalBaselineBase64) : callGeminiAPI(systemPrompt, baselineBase64, refImg, refMime, state.originalBaselineBase64));
      if (refImg) removeRefImage();
    }
    typingEl.remove();

    const isAutoDesign = (prompt === 'make something beautiful');
    const _sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
    const activeSections = _sys.sections
      || (config.sections?.length ? config.sections : (_sys.parcelSections || []));

    if (isParcel && result?.text) {
      // ── Plan View: render SVG canvas, score from elements ──
      const concept = result.text.replace(/DESIGN_ELEMENTS:[\s\S]*$/, '').trim();
      if (concept) addChatMessage('ava', concept);

      const elements = window.DESIGN_CANVAS ? DESIGN_CANVAS.parseFromText(result.text) : [];
      if (elements.length) {
        DESIGN_CANVAS.clear();
        DESIGN_CANVAS.show('beforeAfterView');
        DESIGN_CANVAS.addElements(elements);
        // Show the designed view with SVG overlay over baseline satellite
        const beforeAfterView = document.getElementById('beforeAfterView');
        const baselineView    = document.getElementById('baselineView');
        if (beforeAfterView) beforeAfterView.style.display = 'block';
        if (baselineView)    baselineView.style.display    = 'none';
        document.getElementById('canvasActions').style.display = 'flex';
        const renderBtn = document.getElementById('btnRenderPlan');
        if (renderBtn) renderBtn.style.display = '';
        // Ensure baseline satellite shows as the background image
        const afterImg = document.getElementById('afterImg');
        if (afterImg) afterImg.src = baselineBase64.startsWith('data:') ? baselineBase64 : `data:image/png;base64,${baselineBase64}`;
        state.iterationCount++;
        document.getElementById('iterationBadge').textContent = `Iteration ${state.iterationCount}`;
        addChatMessage('ava', `✏️ Placed ${elements.length} design elements on the plan. Click <strong>Render Plan</strong> for a beautiful master plan illustration.`);
      } else {
        addChatMessage('ava', '⚠️ No design elements returned — try a more specific prompt.');
      }

      const fullPrompt = state.cumulativePrompts.join('. ');
      const parcelDestruction = DE.detectSiteDestruction ? DE.detectSiteDestruction(fullPrompt) : { destructive: false };
      let scores = parcelDestruction.destructive
        ? activeSections.map(() => 0)
        : scoreParcelDesign(elements, activeSections, fullPrompt);

      const oldTier    = state.currentTier;
      const oldScores  = [...(state.sectionScores || new Array(scores.length).fill(0))];
      if (!parcelDestruction.destructive) {
        scores = scores.map((s, i) => Math.max(s, oldScores[i] || 0));
      }
      const totalScore = scores.reduce((a, b) => a + b, 0);
      state.sectionScores = scores; state.currentScore = totalScore;
      sessionStorage.setItem(`ava_score_${state.activeSite}`, totalScore);
      updateScoreboard();
      const newTier = DE.getTier(totalScore);
      state.currentTier = newTier;
      updateScoreDisplay(totalScore, scores);
      generateMission(scores, totalScore);
      generateScoreFeedback(oldScores, scores, totalScore, finalPrompt);
      pushHistory();
      if (newTier !== oldTier && newTier !== 'none') celebrateTier(newTier);
      if (isAutoDesign) {
        const narration = `I've laid out a comprehensive platinum-level sustainable master plan for ${config.name} — ${elements.length} design elements targeting SITES v2 Platinum at ${totalScore} out of 200 points. Click Render Plan for a beautiful illustration.`;
        addChatMessage('ava', narration);
        if (window.AVA_TTS) AVA_TTS.speak(narration);
      }

    } else if (result?.imageBase64) {
      // ── Visualization Mode: display rendered image ──
      state.iterationCount = state.designHistory.length + 1;
      document.getElementById('iterationBadge').textContent = `Iteration ${state.iterationCount}`;
      // Show iteration mode toggle after first generation
      const iterateBar = document.getElementById('iterateBar');
      if (iterateBar) iterateBar.style.display = 'flex';
      const beforeImg = document.getElementById('beforeImg');
      // Show previous design as "before" when iterating, original baseline when fresh
      if (useIterate && state.workingBaselineBase64) {
        beforeImg.src = state.workingBaselineBase64.startsWith('data:') ? state.workingBaselineBase64 : `data:image/png;base64,${state.workingBaselineBase64}`;
      } else {
        const origBase = state.originalBaselineBase64;
        beforeImg.src = origBase.startsWith('data:') ? origBase : `data:image/png;base64,${origBase}`;
      }

      state.workingBaselineBase64 = result.imageBase64;
      state.generatedImageBase64  = result.imageBase64;
      state.generatedImageMimeType = result.mimeType || 'image/png';
      displayGeneratedImage(result.imageBase64);
      addChatMessage('ava', `✅ Design updated! I ${useIterate ? 'built on your design and' : ''} added: <em>${escapeHTML(finalPrompt)}</em>`);

      const fullPrompt = state.cumulativePrompts.join('. ');
      const destruction = DE.detectSiteDestruction
        ? DE.detectSiteDestruction(finalPrompt)
        : { destructive: false, severity: 'none', matches: [] };
      const fullDestruction = (!destruction.destructive && DE.detectSiteDestruction)
        ? DE.detectSiteDestruction(fullPrompt)
        : destruction;

      // Score honestly through SITES v2 engine (never hand out a fake 200/200 bypass)
      let scores = DE.scoreSITESv2
        ? DE.scoreSITESv2(fullPrompt)
        : new Array(activeSections.length).fill(0);

      const oldTier   = state.currentTier;
      const oldScores = [...(state.sectionScores || new Array(scores.length).fill(0))];
      const penalties = DE.computePenalties ? DE.computePenalties(finalPrompt, config) : new Array(scores.length).fill(0);
      const hasPenalty = penalties.some(p => p > 0);

      if (destruction.destructive || fullDestruction.destructive) {
        // Catastrophic site destruction wipes ecological & baseline credits (no score ratchet!)
        scores = activeSections.map(() => 0);
      } else if (hasPenalty) {
        // Negative ecological impacts reduce scores honestly — allow drops below previous score & baseline
        scores = scores.map((s, i) => Math.max(0, Math.min(s, oldScores[i] || s) - penalties[i]));
      } else if (useIterate) {
        // Healthy additive iteration preserves previously earned credits while letting new ones grow
        scores = scores.map((s, i) => Math.max(s, oldScores[i] || 0));
      }

      const totalScore = scores.reduce((a, b) => a + b, 0);
      state.sectionScores = scores; state.currentScore = totalScore;
      state.lastVisionAudit = null;
      sessionStorage.setItem(`ava_score_${state.activeSite}`, totalScore);
      updateScoreboard();
      const newTier = DE.getTier(totalScore);
      state.currentTier = newTier;
      updateScoreDisplay(totalScore, scores);
      generateMission(scores, totalScore);
      generateScoreFeedback(oldScores, scores, totalScore, finalPrompt);
      pushHistory();

      if (destruction.destructive) {
        addChatMessage('ava', `<div style="padding:10px 12px;border-radius:10px;background:rgba(220,38,38,0.14);border:1px solid rgba(239,68,68,0.55);color:#fecaca;"><strong>Ecological Integrity Alert (0/200):</strong> Destructive action detected (${escapeHTML(destruction.matches.join(', '))}). Baseline canopy, soil, hydrology, and site credits have been lost. Use <em>Reset</em> or restore ecological function to recover SITES v2 points.</div>`);
      } else if (isAutoDesign) {
        const tierLabel = newTier === 'none' ? 'Pre-Certification' : (newTier.charAt(0).toUpperCase() + newTier.slice(1));
        const narration = `I've created a comprehensive sustainable concept for ${config.name} — scoring ${totalScore} out of 200 points (${tierLabel}) pending visual SITES v2 verification.`;
        addChatMessage('ava', narration);
        if (window.AVA_TTS) AVA_TTS.speak(narration);
      }

      // ── Live Gemini Vision SITES v2 Visual Audit (async, non-blocking) ──
      // Verifies what is ACTUALLY depicted in the rendered image against site context & faculty calibration rules
      if (DE.auditRenderedDesignWithVision) {
        state._visionAuditSeq = (state._visionAuditSeq || 0) + 1;
        const auditSeq = state._visionAuditSeq;
        const auditedSite = state.activeSite;
        const auditedSections = activeSections.map(s => ({ ...s }));
        const preAuditScores = [...scores];
        const historyIdx = state.designHistory.length - 1;
        DE.auditRenderedDesignWithVision(result.imageBase64, auditedSite, {
          prompt: finalPrompt,
          cumulativePrompts: [...state.cumulativePrompts],
          sections: auditedSections
        }).then(audit => {
          if (!audit || auditSeq !== state._visionAuditSeq || state.activeSite !== auditedSite) return;
          const vScores = Array.isArray(audit.sectionScores) && audit.sectionScores.length === auditedSections.length
            ? audit.sectionScores
            : null;
          if (!vScores) return;

          let finalScores;
          if (audit.integrityStatus === 'destroyed' || audit.integrityStatus === 'off_topic') {
            finalScores = vScores;
          } else if (audit.integrityStatus === 'degraded' || audit.promptFidelity === 'mismatch') {
            finalScores = vScores;
          } else {
            // Healthy design: blend 65% visual evidence + 35% prompt intent, respecting preserved baseline
            const presFactor = Math.max(0, Math.min(1, (audit.sitePreservationPct || 100) / 100));
            finalScores = auditedSections.map((sec, i) => {
              const blended = Math.round((vScores[i] * 0.65) + ((preAuditScores[i] || 0) * 0.35));
              const preservedFloor = (sec.assumed && sec.assumedPts && presFactor >= 0.85)
                ? Math.round(sec.assumedPts * presFactor)
                : 0;
              return Math.max(preservedFloor, Math.min(sec.maxPts, blended));
            });
          }

          const auditedTotal = finalScores.reduce((a, b) => a + b, 0);
          const auditedTier = DE.getTier(auditedTotal);
          const prevTier = state.currentTier;
          state.sectionScores = finalScores;
          state.currentScore = auditedTotal;
          state.currentTier = auditedTier;
          state.lastVisionAudit = {
            integrityStatus: audit.integrityStatus,
            sitePreservationPct: audit.sitePreservationPct,
            promptFidelity: audit.promptFidelity,
            totalScore: auditedTotal,
            auditSummary: audit.auditSummary,
            redFlags: audit.redFlags || [],
            matchedRuleIds: audit.matchedRuleIds || [],
            auditedAt: new Date().toISOString()
          };
          if (historyIdx >= 0 && state.designHistory[historyIdx]) {
            state.designHistory[historyIdx].score = auditedTotal;
            state.designHistory[historyIdx].scores = [...finalScores];
            state.designHistory[historyIdx].tier = auditedTier;
            state.designHistory[historyIdx].visionAudit = state.lastVisionAudit;
          }
          sessionStorage.setItem(`ava_score_${auditedSite}`, auditedTotal);
          updateScoreboard();
          updateScoreDisplay(auditedTotal, finalScores);
          generateMission(finalScores, auditedTotal);
          if (typeof renderVersionsBar === 'function') renderVersionsBar();

          const isBad = audit.integrityStatus === 'destroyed' || audit.integrityStatus === 'off_topic';
          const isWarn = audit.integrityStatus === 'degraded' || audit.promptFidelity === 'mismatch';
          const boxBg = isBad ? 'rgba(220,38,38,0.15)' : isWarn ? 'rgba(245,158,11,0.14)' : 'rgba(16,185,129,0.12)';
          const boxBorder = isBad ? 'rgba(239,68,68,0.55)' : isWarn ? 'rgba(245,158,11,0.5)' : 'rgba(16,185,129,0.45)';
          const labelTxt = isBad
            ? `Vision SITES Audit · Site ${audit.integrityStatus.replace('_', ' ').toUpperCase()} (${auditedTotal}/200)`
            : isWarn
              ? `Vision SITES Audit · Adjusted to ${auditedTotal}/200`
              : `Vision-Verified SITES v2 Audit · ${auditedTotal}/200`;
          const flagsHtml = (audit.redFlags && audit.redFlags.length)
            ? `<div style="margin-top:4px;font-size:11.5px;opacity:0.9;">Flags: ${audit.redFlags.map(f => escapeHTML(f)).join(' · ')}</div>`
            : '';
          addChatMessage('ava', `<div style="padding:9px 11px;border-radius:10px;background:${boxBg};border:1px solid ${boxBorder};font-size:12.5px;"><strong>${labelTxt}</strong><div style="margin-top:3px;line-height:1.4;">${escapeHTML(audit.auditSummary || '')}</div>${flagsHtml}</div>`);
          if (!isBad && !isWarn && auditedTier !== prevTier && auditedTier !== 'none' && auditedTotal > totalScore) {
            celebrateTier(auditedTier);
          }
        }).catch(err => console.warn('[AVA Vision Audit] Skipped:', err.message));
      }

      // Auto-scroll on phone/tablet so user immediately sees their generated design and version strip
      if (window.innerWidth <= 900) {
        setTimeout(() => {
          const view = document.getElementById('beforeAfterView');
          if (view) view.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 150);
      }

      // ── Ecological Fit Score — runs async, non-blocking ──
      if (window.ECO_FIT && window.AVA_PLANTS && !destruction.destructive) {
        const _ecoText = [finalPrompt, result?.text || '', state.cumulativePrompts.join('. ')].join(' ');
        ECO_FIT.scoreDesign(_ecoText, state.activeSite)
          .then(ecoResult => { if (ecoResult?.scores?.length > 0) _displayEcoFit(ecoResult); })
          .catch(err => console.warn('[ECO_FIT] Scoring error:', err.message));
      }
      // Prompt first-time designers to save to community
      setTimeout(() => showSavePrompt(), 3000);
      const seasonBtn = document.getElementById('btnSeasonal');
      if (seasonBtn) seasonBtn.style.display = '';
      const editRegionBtn = document.getElementById('btnEditRegion');
      if (editRegionBtn) editRegionBtn.style.display = '';
      if (!destruction.destructive && !hasPenalty && newTier !== oldTier && newTier !== 'none') celebrateTier(newTier);
      if (result.text && window.DESIGN_CANVAS) {
        const elements = DESIGN_CANVAS.parseFromText(result.text);
        if (elements.length) { DESIGN_CANVAS.show('beforeAfterView'); DESIGN_CANVAS.addElements(elements); }
      }

    } else {
      addChatMessage('ava', '⚠️ No response from design AI. Check your API key in Settings.');
    }
  } catch (error) {
    typingEl.remove();
    addChatMessage('ava', `⚠️ <strong>Error:</strong> ${escapeHTML(error.message)}`);
  }
  btn.disabled = false; btn.classList.remove('loading');
}

// ========== RENDER MASTER PLAN ==========
// Generates a beautiful landscape architecture plan rendering from current SVG design data
async function renderMasterPlan() {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;
  const summary = window.DESIGN_CANVAS ? DESIGN_CANVAS.getSummary() : '';
  if (!summary || summary === 'No design elements yet.') {
    addChatMessage('ava', 'Add some design elements first, then I can render a beautiful master plan.');
    return;
  }
  const m = config.metrics || {};
  const prompt = `You are an expert landscape architecture illustrator. Create a BEAUTIFUL, PROFESSIONAL aerial master plan rendering.

SITE: ${config.name}, ${m.totalAreaAcres || '?'} acres${m.soilType ? `, ${m.soilType} soil` : ''}${m.landUse ? `, ${m.landUse}` : ''}.

DESIGN ELEMENTS ON SITE:
${summary}

RENDERING STYLE: Professional landscape architecture aerial master plan. Hand-drawn quality with soft watercolor washes on a white or cream background. Crisp ink linework over watercolor fills. Color-coded: trees = rich green canopy circles, paths = warm sienna brown, rain gardens = soft blue-green, plazas = warm cream-beige, bioswales = flowing blue lines, meadow = soft yellow-green. Inset north arrow. Border with site name. The quality of a Sasaki, AECOM, or Nelson Byrd Woltz plan drawing. Bird's-eye view. NO photorealism — clean illustrative plan style. Scale bar included.

Generate a complete aerial landscape master plan rendering in this illustrative style.`;

  const typingEl = addTypingIndicator();
  const btn = document.getElementById('btnRenderPlan');
  if (btn) btn.disabled = true;
  addChatMessage('ava', '🎨 Generating master plan illustration with FLUX — this takes ~15 seconds…');

  try {
    // Use Replicate/FLUX for high-quality plan rendering
    const resp = await fetch('/.netlify/functions/master-plan-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'render-plan',
        prompt,
        lat: config.lat || 0,
        lng: config.lng || 0
      })
    });
    typingEl.remove();
    if (resp.ok) {
      const data = await resp.json();
      if (data.url) {
        // Display the Replicate output URL as the after image
        const afterImg = document.getElementById('afterImg');
        if (afterImg) afterImg.src = data.url;
        document.getElementById('beforeAfterView').style.display = 'block';
        document.getElementById('baselineView').style.display    = 'none';
        document.getElementById('canvasActions').style.display   = 'flex';
        state.generatedImageBase64    = null; // URL-based, not base64
        addChatMessage('ava', '✅ Master plan rendering complete! Download it or continue refining your design.');
      } else {
        addChatMessage('ava', data.error || '⚠️ Render returned no image — check REPLICATE_API_TOKEN in Netlify env vars.');
      }
    } else {
      const err = await resp.json().catch(() => ({}));
      addChatMessage('ava', `⚠️ Render error: ${err.error || resp.status}. Add REPLICATE_API_TOKEN in Netlify → Site Settings → Environment Variables.`);
    }
  } catch (e) {
    typingEl.remove();
    addChatMessage('ava', `⚠️ Render error: ${e.message}`);
  }
  if (btn) btn.disabled = false;
}

// Design pipeline functions delegated to DESIGN_ENGINE module (js/design-engine.js)
// Legacy aliases for backward compatibility
function buildGeminiPrompt(p) { return DESIGN_ENGINE.buildGeminiPrompt(p); }
function callGeminiAPI(p, i, r, rm, o) { return DESIGN_ENGINE.callGeminiAPI(p, i, r, rm, o); }
function scoreSITESv2(p) { return DESIGN_ENGINE.scoreSITESv2(p); }
function getTier(s) { return DESIGN_ENGINE.getTier(s); }
function getBoostPrompt() { return DESIGN_ENGINE.getBoostPrompt(); }
function getAutoDesignPrompt() { return DESIGN_ENGINE.getAutoDesignPrompt(); }
function imageToBase64(s) { return DESIGN_ENGINE.imageToBase64(s); }
function callGeminiTextOnly(p, i) { return DESIGN_ENGINE.callGeminiTextOnly(p, i); }
function buildPlanViewPrompt(p) { return DESIGN_ENGINE.buildPlanViewPrompt(p); }

// Called by DESIGN_CANVAS whenever an element is manually placed/deleted
window._onCanvasElementAdded = function () {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;
  const sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
  const sections = sys.sections || (config.sections?.length ? config.sections : (sys.parcelSections || []));
  const elements = window.DESIGN_CANVAS?.elements || [];
  const fullPrompt = state.cumulativePrompts.join('. ');
  const scores = scoreParcelDesign(elements, sections, fullPrompt);
  const oldScores = [...(state.sectionScores || new Array(scores.length).fill(0))];
  const finalScores = scores.map((s, i) => Math.max(s, oldScores[i] || 0));
  const totalScore = finalScores.reduce((a, b) => a + b, 0);
  state.sectionScores = finalScores;
  state.currentScore = totalScore;
  sessionStorage.setItem(`ava_score_${state.activeSite}`, totalScore);
  updateScoreboard();
  const newTier = DESIGN_ENGINE.getTier(totalScore);
  if (newTier !== state.currentTier) { state.currentTier = newTier; celebrateTier(newTier); }
  updateScoreDisplay(totalScore, finalScores);
};


// ========== METRICS SYSTEMS ==========
const METRICS_SYSTEMS = {
  sites: {
    label: 'SITES v2', max: 200,
    tiers: { certified: 70, silver: 85, gold: 100, platinum: 135 },
    tierLabels: { none: 'Pre-Certification', certified: 'Certified', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' },
    sections: null, // registered sites use SITE_CONFIGS sections; parcels use parcelSections below
    parcelSections: [
      { id: 'pre',  name: 'Pre-Site Assessment',       maxPts: 11, desc: 'Site history, ecological context & prior land use documentation' },
      { id: 'wat',  name: 'Water',                     maxPts: 44, desc: 'Stormwater capture, permeable surfaces, runoff reduction & water quality' },
      { id: 'soil', name: 'Soil & Vegetation',         maxPts: 39, desc: 'Native plants, topsoil health, biodiversity & canopy coverage targets' },
      { id: 'mat',  name: 'Materials',                 maxPts: 19, desc: 'Reclaimed, recycled, locally-sourced & low embodied-carbon materials' },
      { id: 'hlt',  name: 'Human Health & Wellbeing',  maxPts: 30, desc: 'Universal access, biophilic design, shade, comfort & active living' },
      { id: 'con',  name: 'Construction',              maxPts: 16, desc: 'Erosion control, waste reduction & sustainable construction practices' },
      { id: 'ops',  name: 'Operations & Maintenance',  maxPts: 11, desc: 'Long-term sustainability plan, monitoring & adaptive management' },
      { id: 'edu',  name: 'Education & Performance',   maxPts: 16, desc: 'Interpretive signage, reporting, data sharing & stewardship programs' },
      { id: 'inn',  name: 'Innovation',                maxPts: 14, desc: 'Pilot credits, exceptional performance & advanced technology integration' },
    ],
  },
  leed: {
    label: 'LEED ND', max: 110,
    tiers: { certified: 40, silver: 50, gold: 60, platinum: 80 },
    tierLabels: { none: 'Not Certified', certified: 'Certified', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' },
    sections: [
      { id: 'lnd', name: 'Smart Location & Linkage',          maxPts: 27, desc: 'Proximity to transit, infill development & avoiding sensitive lands' },
      { id: 'npd', name: 'Neighborhood Pattern & Design',     maxPts: 44, desc: 'Walkability, mixed uses, street networks & open space quality' },
      { id: 'gib', name: 'Green Infrastructure & Buildings',  maxPts: 29, desc: 'Energy, water, materials performance & green building standards' },
      { id: 'inn', name: 'Innovation & Design Process',       maxPts: 6,  desc: 'Innovative strategies beyond standard credit requirements' },
      { id: 'rpc', name: 'Regional Priority Credits',         maxPts: 4,  desc: 'Locally important environmental or social equity priorities' },
    ],
  },
  lbc: {
    label: 'Living Building Challenge', max: 7,
    tiers: { certified: 7, silver: 5, gold: 6, platinum: 7 },
    tierLabels: { none: 'Not Certified', certified: 'Petal Certified', silver: '3-Petal', gold: '5-Petal', platinum: 'Full Living' },
    sections: [
      { id: 'place',    name: 'Place',              maxPts: 1, desc: 'Limits growth to appropriate sites; protects ecosystem services' },
      { id: 'water',    name: 'Water',              maxPts: 1, desc: '100% of water needs met by captured rain or recycled water on site' },
      { id: 'energy',   name: 'Energy',             maxPts: 1, desc: '100% of energy needs met by on-site renewable energy' },
      { id: 'health',   name: 'Health & Happiness', maxPts: 1, desc: 'Biophilic design, air quality, access to nature & human comfort' },
      { id: 'material', name: 'Materials',          maxPts: 1, desc: 'No Red List chemicals; transparency in supply chain' },
      { id: 'equity',   name: 'Equity',             maxPts: 1, desc: 'Universal access, living wages, community benefit & human rights' },
      { id: 'beauty',   name: 'Beauty',             maxPts: 1, desc: 'Design that uplifts the human spirit and connects to place and culture' },
    ],
  },
  carbon: {
    label: 'Carbon Budget', max: 100,
    tiers: { certified: 25, silver: 50, gold: 75, platinum: 90 },
    tierLabels: { none: 'Carbon Positive', certified: 'Carbon Neutral', silver: 'Carbon Negative', gold: 'Net-Zero', platinum: 'Carbon Sink' },
    sections: [
      { id: 'seq',   name: 'Carbon Sequestration',          maxPts: 40, desc: 'CO₂ captured by trees, soil organic matter & planted biomass' },
      { id: 'solar', name: 'Renewable Energy Offset',       maxPts: 25, desc: 'On-site solar, wind or geothermal displacing grid carbon' },
      { id: 'mat',   name: 'Embodied Carbon (Materials)',   maxPts: 20, desc: 'Carbon stored in or avoided by reclaimed & low-carbon materials' },
      { id: 'ops',   name: 'Operational Carbon',            maxPts: 15, desc: 'Emissions reduced by smart irrigation, LED lighting & low-input maintenance' },
    ],
  },
};

state.activeMetrics = 'sites';

function switchMetrics(systemKey) {
  if (!METRICS_SYSTEMS[systemKey]) return;
  state.activeMetrics = systemKey;
  // Update toggle button states
  document.querySelectorAll('.metrics-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.metrics === systemKey);
  });
  // Re-render score panel under new system
  initScorePanel();
  // Show a brief info toast
  const sys = METRICS_SYSTEMS[systemKey];
  if (typeof showToast === 'function') showToast(`Switched to ${sys.label} (${sys.max} pts max)`, 'info');
}

// ========== UI HELPERS ==========
function initScorePanel() {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;
  const feedbackEl = document.getElementById('scoreFeedback');
  if (feedbackEl) { feedbackEl.innerHTML = ''; feedbackEl.style.display = 'none'; }

  const sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];

  // Sections: system override → config sections → parcel fallback for SITES v2
  const sections = sys.sections
    || (config.sections?.length ? config.sections : (sys.parcelSections || []));
  state.sectionScores = sections.map(s => s.assumed ? (s.assumedPts || 0) : 0);
  const assumedTotal = state.sectionScores.reduce((a, b) => a + b, 0);
  // Use per-metrics aerial baseline if available, otherwise fall back to config.baselineScore
  const activeKey = state.activeMetrics || 'sites';
  const aerialBaseline = config.metricsBaselines?.[activeKey] ?? null;
  const baselineScore = aerialBaseline !== null
    ? Math.max(aerialBaseline, assumedTotal)
    : Math.max(config.baselineScore || 0, assumedTotal);
  state.currentScore = baselineScore;

  const maxTotal = sys.max || sections.reduce((sum, s) => sum + (s.maxPts || 0), 0) || 200;
  document.getElementById('scoreValue').textContent = baselineScore.toString();
  const navScoreVal = document.getElementById('navScoreVal');
  if (navScoreVal) navScoreVal.textContent = baselineScore.toString();
  document.querySelector('.score-ring-max').textContent = `/${maxTotal}`;
  const offset = 326.73 - (baselineScore / maxTotal) * 326.73;
  document.getElementById('scoreRingProgress').style.strokeDashoffset = offset.toString();

  // Tier logic using active metrics thresholds
  const t = sys.tiers;
  let tier = 'none';
  if (baselineScore >= t.platinum) tier = 'platinum';
  else if (baselineScore >= t.gold)     tier = 'gold';
  else if (baselineScore >= t.silver)   tier = 'silver';
  else if (baselineScore >= t.certified) tier = 'certified';
  const tierLabel = sys.tierLabels?.[tier] || (tier === 'none' ? 'Pre-Certification' : tier.charAt(0).toUpperCase() + tier.slice(1));
  document.getElementById('tierBadge').textContent = tierLabel;
  document.getElementById('tierBadge').className = `tier-badge ${tier}`;
  updateTierMedal(tier);

  const container = document.getElementById('sectionScores');
  container.innerHTML = sections.map((s, i) => {
    const pts = state.sectionScores[i];
    const pct = s.maxPts ? (pts / s.maxPts) * 100 : 0;
    const isFixedAssumed = s.assumed && (!s.keywords || s.keywords.length === 0);
    const assumed = isFixedAssumed ? ' assumed' : '';
    const descHtml = s.desc ? `<span class="section-score-desc">${s.desc}</span>` : '';
    const lockTitle = (window.AVA_I18N && AVA_I18N.t)
      ? AVA_I18N.t('score.lockTooltip', 'Assumed starting value, not earned by your prompt ({pts} pts)').replace('{pts}', pts)
      : `Assumed starting value, not earned by your prompt (${pts} pts)`;
    const lockBadge = isFixedAssumed
      ? `<span class="baseline-lock-chip" title="${lockTitle}">🔒 Baseline</span>`
      : '';
    return `<div class="section-score-row${assumed}">
      <div class="section-score-header">
        <span class="section-score-name">${s.name}${lockBadge}</span>
        <span class="section-score-pts" id="pts-${s.id}">${pts}/${s.maxPts}</span>
      </div>
      ${descHtml}
      <div class="section-score-bar"><div class="section-score-fill${assumed}" id="fill-${s.id}" style="width:${pct}%"></div></div>
    </div>`;
  }).join('');

  // Update metrics toggle active state to match current system
  document.querySelectorAll('.metrics-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.metrics === (state.activeMetrics || 'sites'));
  });

  if (window.SITES_BASELINE) {
    SITES_BASELINE.renderNetLiftBadge(baselineScore, config);
  }
}

const TIER_MEDAL_MAP = {
  certified: 'baselines/medals/certified.png',
  silver:    'baselines/medals/silver.png',
  gold:      'baselines/medals/gold.png',
  platinum:  'baselines/medals/platinum.png'
};

function updateTierMedal(tier) {
  const container = document.getElementById('tierMedalContainer');
  if (!container) return;
  if (tier === 'none' || !TIER_MEDAL_MAP[tier]) {
    container.innerHTML = '';
    return;
  }
  const currentImg = container.querySelector('.tier-medal');
  const currentSrc = currentImg?.getAttribute('data-tier');
  if (currentSrc === tier) return; // Already showing correct medal
  container.innerHTML = `<img class="tier-medal" src="${TIER_MEDAL_MAP[tier]}" alt="SITES ${tier} medal" data-tier="${tier}">`;
}

function updateScoreDisplay(total, scores) {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;
  const sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
  const sections = sys.sections
    || (config.sections?.length ? config.sections : (sys.parcelSections || []));
  const maxTotal = sys.max || sections.reduce((sum, s) => sum + s.maxPts, 0) || 200;

  document.getElementById('scoreValue').textContent = total;
  const navScoreVal = document.getElementById('navScoreVal');
  if (navScoreVal) navScoreVal.textContent = total;
  document.querySelector('.score-ring-max').textContent = `/${maxTotal}`;
  const circumference = 326.73;
  document.getElementById('scoreRingProgress').style.strokeDashoffset =
    circumference - (circumference * Math.min(total, maxTotal) / maxTotal);

  const t = sys.tiers;
  let tier = 'none';
  if (total >= t.platinum) tier = 'platinum';
  else if (total >= t.gold) tier = 'gold';
  else if (total >= t.silver) tier = 'silver';
  else if (total >= t.certified) tier = 'certified';
  const tierLabel = sys.tierLabels?.[tier] || (tier === 'none' ? 'Pre-Certification' : tier.charAt(0).toUpperCase() + tier.slice(1));
  const badge = document.getElementById('tierBadge');
  badge.textContent = tierLabel;
  badge.className = `tier-badge ${tier}`;
  updateTierMedal(tier);

  scores.forEach((s, i) => {
    const sec = sections[i];
    if (!sec) return;
    const fill = document.getElementById(`fill-${sec.id}`);
    const pts = document.getElementById(`pts-${sec.id}`);
    if (fill) fill.style.width = `${(s / sec.maxPts) * 100}%`;
    if (pts) pts.textContent = `${s}/${sec.maxPts}`;
  });

  if (window.SITES_BASELINE) {
    SITES_BASELINE.renderNetLiftBadge(total, config);
  }
}

// ========== PARCEL COMPOSITING ==========
async function compositeParcelDesign(config, baselineB64, designB64) {
  return new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    const W = 1600, H = 1200;
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const base = new Image();
    base.crossOrigin = 'anonymous';
    base.onload = () => {
      ctx.drawImage(base, 0, 0, W, H);
      const design = new Image();
      design.crossOrigin = 'anonymous';
      design.onload = () => {
        const { s, w, n, e } = config.imageBounds;
        ctx.save();
        ctx.beginPath();
        config.parcelRing.forEach((pt, idx) => {
          const x = ((pt.lng - w) / (e - w)) * W;
          const y = ((n - pt.lat) / (n - s)) * H;
          if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(design, 0, 0, W, H);
        ctx.restore();
        resolve(canvas.toDataURL('image/png').split(',')[1]);
      };
      design.onerror = () => resolve(designB64); // fallback: unclipped
      design.src = `data:image/png;base64,${designB64}`;
    };
    base.onerror = () => resolve(designB64);
    base.src = baselineB64.startsWith('data:') ? baselineB64 : `data:image/png;base64,${baselineB64}`;
  });
}

// Maps canvas element types → SITES v2 parcel section scores
function scoreParcelDesign(elements, sections, prompt) {
  const sectionMap = {
    'site_context':   ['tree','shrub','meadow','green_roof'],
    'pre_design':     ['tree','shrub','meadow'],
    'water':          ['rain_garden','bioswale','water','cistern'],
    'soil_veg':       ['tree','shrub','meadow','green_roof'],
    'materials':      ['plaza','path','seating','amphitheater'],
    'human_health':   ['plaza','seating','amphitheater','path','signage'],
    'construction':   ['cistern','solar','rain_garden'],
    'operations':     ['solar','cistern','green_roof'],
    'education':      ['signage','amphitheater'],
    'innovation':     ['solar','water','green_roof'],
    // LEED ND
    'smart_location': ['path','plaza'],
    'neighborhood_pattern': ['path','plaza','seating'],
    'green_infra':    ['tree','shrub','rain_garden','bioswale','cistern'],
    'mixed_use':      ['plaza','seating','amphitheater'],
    'leed_innovation':['solar','signage'],
    // LBC
    'place':          ['tree','shrub','meadow','path'],
    'water_lbc':      ['rain_garden','bioswale','cistern','water'],
    'energy':         ['solar'],
    'health':         ['seating','signage','amphitheater'],
    'materials_lbc':  ['plaza','path'],
    'equity':         ['seating','amphitheater','signage'],
    'beauty':         ['tree','shrub','water','plaza'],
    // Carbon
    'sequestration':  ['tree','shrub','meadow','green_roof'],
    'avoided':        ['solar','cistern','rain_garden'],
    'embodied':       ['plaza','path','seating'],
    'operations_c':   ['solar','green_roof'],
  };
  const typeCounts = {};
  elements.forEach(el => { typeCounts[el.type] = (typeCounts[el.type] || 0) + 1; });
  return sections.map(sec => {
    const relevantTypes = sectionMap[sec.id] || [];
    const count = relevantTypes.reduce((sum, t) => sum + (typeCounts[t] || 0), 0);
    const base = Math.min(count * 4, sec.maxPts * 0.7); // element density drives ~70% of score
    // Keyword boost from prompt text
    const kwBoost = (sec.keywords || []).filter(kw => prompt.toLowerCase().includes(kw)).length * 2;
    return Math.min(Math.round(base + kwBoost), sec.maxPts);
  });
}

function generateMission(scores, totalScore) {
  const config = SITE_CONFIGS[state.activeSite];
  const card = document.getElementById('missionCard');
  const text = document.getElementById('missionText');
  if (!card || !config) return;

  // Resolve sections (parcel sites have empty config.sections)
  const sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
  const sections = sys.sections
    || (config.sections?.length ? config.sections : (sys.parcelSections || []));

  // Build sorted list of designable sections by weakness ratio
  const designable = [];
  scores.forEach((s, i) => {
    const sec = sections[i];
    if (!sec || !sec.keywords?.length) return;
    designable.push({ idx: i, ratio: s / sec.maxPts, section: sec, score: s });
  });
  designable.sort((a, b) => a.ratio - b.ratio);
  if (!designable.length) return;

  // Use the boost prompt from the cycling engine (rotates sections)
  const hint = DESIGN_ENGINE.getBoostPrompt();
  const target = designable[0];
  const nextTier = getNextTierInfo(totalScore || state.currentScore);

  card.style.display = 'block';
  text.innerHTML = `<strong>🎯 AVA's Suggestion</strong><br><span style="font-size:11px;color:var(--aggie-blue)">@ ${target.section.name} (${target.score}/${target.section.maxPts} pts)</span><br>${hint}${nextTier ? `<br><br><em>${nextTier.pts} pts to ${nextTier.name}!</em>` : ''}`;
  state.missionPrompt = hint;
  document.getElementById('missionBtn').onclick = () => {
    document.getElementById('promptInput').value = hint;
    document.getElementById('promptInput').focus();
  };
}

function getNextTierInfo(score) {
  const sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
  const t = sys?.tiers || SITE_CONFIGS[state.activeSite]?.tierThresholds || { certified:70, silver:85, gold:100, platinum:135 };
  const labels = sys?.tierLabels || {};
  if (score < t.certified) return { name: labels.certified || 'Certified', pts: t.certified - score };
  if (score < t.silver) return { name: labels.silver || 'Silver', pts: t.silver - score };
  if (score < t.gold) return { name: labels.gold || 'Gold', pts: t.gold - score };
  if (score < t.platinum) return { name: labels.platinum || 'Platinum', pts: t.platinum - score };
  return null;
}

// ========== CONFETTI CELEBRATIONS ==========
function celebrateTier(tier) {
  const tierNames = { certified: 'Certified', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' };
  const config = SITE_CONFIGS[state.activeSite];
  const unaddressed = (config?.sections || [])
    .filter((sec, i) => sec.keywords?.length && !(state.sectionScores?.[i] > 0))
    .map(sec => sec.name);
  const platMsg = unaddressed.length === 0
    ? 'You\'ve earned points across every SITES v2 credit area — your design qualifies for the Sustainable SITES Initiative\u2019s highest recognition!'
    : `Your design qualifies for SITES v2 Platinum recognition! You can also strengthen ${unaddressed.join(' & ')} for even deeper ecological balance.`;
  showToast(`🏆 ${tierNames[tier]} Tier Achieved!`, 'success');
  addChatMessage('ava', `🏆 <strong>${tierNames[tier]} Tier Achieved!</strong> ${tier === 'platinum' ? platMsg : 'Keep going — add more design elements to reach the next tier!'}`);

  if (typeof confetti !== 'function') return;
  const colors = ['#004684', '#FDB927', '#FFFFFF'];
  const defaults = { colors, spread: 70, ticks: 100, gravity: 1.2, decay: 0.94, startVelocity: 30 };
  confetti({ ...defaults, particleCount: 50, origin: { x: 0.3, y: 0.6 } });
  confetti({ ...defaults, particleCount: 50, origin: { x: 0.7, y: 0.6 } });
  setTimeout(() => confetti({ ...defaults, particleCount: 80, origin: { x: 0.5, y: 0.4 }, spread: 100 }), 250);
  if (tier === 'platinum') {
    setTimeout(() => {
      confetti({ ...defaults, particleCount: 120, origin: { x: 0.2, y: 0.5 }, spread: 120 });
      confetti({ ...defaults, particleCount: 120, origin: { x: 0.8, y: 0.5 }, spread: 120 });
    }, 600);
    setTimeout(() => confetti({ ...defaults, particleCount: 200, origin: { x: 0.5, y: 0.3 }, spread: 160, startVelocity: 45 }), 1000);
  }
}

// ========== SITE INFO CARD (map click entry point) ==========
function openSiteCard(siteId) {
  const config = SITE_CONFIGS[siteId];
  if (!config) return;
  const modal = document.getElementById('siteCardModal');
  if (!modal) { openDesignSheet(siteId); return; }
  document.getElementById('siteCardName').textContent = config.name;
  document.getElementById('siteCardCollege').textContent = config.college;
  document.getElementById('siteCardDesc').textContent = config.history?.summary || config.popupDesc || '';
  document.getElementById('siteCardImg').src = config.baselineImage;
  const statsEl = document.getElementById('siteCardStats');
  statsEl.innerHTML = (config.popupStats || []).map(s => `<div class="site-card-stat"><strong>${s.value}</strong><span>${s.label}</span></div>`).join('');
  // Video Overview
  const videoEl = document.getElementById('siteCardVideo');
  const videoPlayer = document.getElementById('siteCardVideoPlayer');
  if (config.videoOverview) {
    videoPlayer.src = config.videoOverview;
    videoEl.style.display = 'block';
  } else {
    videoEl.style.display = 'none';
    videoPlayer.src = '';
  }
  // Team / Stakeholders
  const teamEl = document.getElementById('siteCardTeam');
  const teamList = document.getElementById('siteCardTeamList');
  if (config.team && config.team.length > 0) {
    teamList.innerHTML = config.team.map(t => `<div class="site-card-team-member"><div class="site-card-team-avatar">${t.name.charAt(0)}</div><div class="site-card-team-info"><div class="site-card-team-name">${t.name}</div><div class="site-card-team-role">${t.role}</div></div></div>`).join('');
    teamEl.style.display = 'block';
  } else {
    teamEl.style.display = 'none';
  }
  document.getElementById('siteCardDesignBtn').onclick = () => { closeModal('siteCardModal'); openDesignSheet(siteId); };
  const studioBtn = document.getElementById('siteCardStudioBtn');
  if (studioBtn) {
    if (config.studioUrl) {
      studioBtn.href = config.studioUrl;
      studioBtn.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">view_in_ar</span> ${escapeHTML(config.studioLabel || '3D Studio')}`;
      studioBtn.style.display = 'inline-flex';
    } else {
      studioBtn.style.display = 'none';
    }
  }
  openModal('siteCardModal');
}
window.openSiteCard = openSiteCard;

function switchSiteBaselineView(viewKey) {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config || !config.alternateBaselines || !config.alternateBaselines[viewKey]) return;
  config._activeBaselineKey = viewKey;
  const alt = config.alternateBaselines[viewKey];
  config.baselineImage = alt.image;
  if (alt.siteContext) config.siteContext = alt.siteContext;
  openDesignSheet(state.activeSite);
  showToast(`Switched baseline to ${alt.label}`, 'info');
}
window.switchSiteBaselineView = switchSiteBaselineView;

// ========== SCORE-CHANGE FEEDBACK ==========
function generateScoreFeedback(oldScores, newScores, totalScore, currentPrompt) {
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;
  const DE = window.DESIGN_ENGINE || {};
  const reasons = (DE.getScoringReasons && currentPrompt) ? DE.getScoringReasons(currentPrompt, config) : {};

  let feedback = [];
  let hasLoss = false;
  const _sys = METRICS_SYSTEMS[state.activeMetrics || 'sites'];
  const activeSections = _sys.sections
    || (config.sections?.length ? config.sections : (_sys.parcelSections || []));
  activeSections.forEach((s, i) => {
    const diff = newScores[i] - (oldScores[i] || 0);
    if (diff === 0) return;
    const r = reasons[s.id] || {};
    const gainStr = (r.gained || []).slice(0, 3).join(', ');
    const lossStr = (r.lost || []).slice(0, 2).join(', ');
    if (diff > 0) {
      const why = gainStr ? ` — <em style="opacity:.75">${gainStr}</em>` : '';
      feedback.push({ type: 'gain', html: `📈 <strong>${s.name}</strong> +${diff} pts${why}` });
    } else {
      hasLoss = true;
      const why = lossStr ? ` — <em style="opacity:.75">penalized: ${lossStr}</em>` : ' — poor sustainability choice';
      feedback.push({ type: 'loss', html: `📉 <strong>${s.name}</strong> ${diff} pts${why}` });
    }
  });

  if (feedback.length === 0) return;

  const nextTier = getNextTierInfo(totalScore);

  // ── Right panel feedback ──
  const feedbackEl = document.getElementById('scoreFeedback');
  if (feedbackEl) {
    feedbackEl.style.display = 'block';
    feedbackEl.innerHTML = '<div class="score-feedback-title">Why points changed:</div>'
      + feedback.map(f => `<div class="score-feedback-item ${f.type}">${f.html}</div>`).join('')
      + (nextTier ? `<div class="score-feedback-next">🎯 ${nextTier.pts} pts to ${nextTier.name}!</div>` : '');
  }

  // ── Chat message ──
  const maxTotal = activeSections.reduce((sum, s) => sum + s.maxPts, 0);
  let msg = `<div style="font-size:13px;line-height:1.6">📊 <strong>Score Update:</strong> ${totalScore}/${maxTotal}<br>${feedback.map(f => f.html).join('<br>')}`;
  if (nextTier) msg += `<br><br>🎯 <em>${nextTier.pts} pts to ${nextTier.name}!</em>`;
  if (hasLoss) msg += `<br><br>💡 <em>Tip: Avoid unsustainable elements to protect your score.</em>`;
  msg += '</div>';
  addChatMessage('ava', msg);
}

function displayGeneratedImage(base64) {
  const afterImg = document.getElementById('afterImg');
  if (afterImg) {
    afterImg.src = `data:image/png;base64,${base64}`;
    const setAspect = () => {
      if (afterImg.naturalWidth && afterImg.naturalHeight) {
        document.documentElement.style.setProperty('--canvas-aspect', `${afterImg.naturalWidth} / ${afterImg.naturalHeight}`);
      }
    };
    if (afterImg.complete) setAspect();
    else afterImg.onload = setAspect;
  }
  document.getElementById('baselineView').style.display = 'none';
  document.getElementById('beforeAfterView').style.display = 'block';
  document.getElementById('canvasActions').style.display = 'flex';
  document.getElementById('generatedOverlay').style.clipPath = 'inset(0 0 0 50%)';
  document.getElementById('sliderHandle').style.left = '50%';

  _updateCostEstimate();
  _updateDesignPalette();
}

function _updateDesignPalette() {
  const el = document.getElementById('designPaletteContent');
  const wrap = document.getElementById('designPalette');
  if (!el || !state.cumulativePrompts.length) {
    if (wrap) wrap.classList.add('palette-empty');
    return;
  }
  if (wrap) wrap.classList.remove('palette-empty');
  // Build palette from cumulative design prompts
  const items = state.cumulativePrompts.map((p, i) => {
    // Detect category from keywords
    let icon = '🎨';
    const lower = p.toLowerCase();
    if (/tree|canopy|oak|maple|elm|magnolia/i.test(lower)) icon = '🌳';
    else if (/shrub|hedge|bush|understory/i.test(lower)) icon = '🌿';
    else if (/flower|garden|bloom|plant|meadow|groundcover/i.test(lower)) icon = '🌺';
    else if (/water|stream|pond|fountain|rain|bioswale|cascade|koi/i.test(lower)) icon = '💧';
    else if (/path|walkway|trail|sidewalk|ramp/i.test(lower)) icon = '🛤️';
    else if (/bench|seating|chair|table|dining|picnic/i.test(lower)) icon = '🪑';
    else if (/solar|panel|energy|sensor/i.test(lower)) icon = '⚡';
    else if (/sign|marker|display|wayfinding/i.test(lower)) icon = '🪧';
    else if (/plaza|patio|deck|courtyard/i.test(lower)) icon = '🏛️';
    else if (/light|lamp|lighting/i.test(lower)) icon = '💡';
    else if (/shade|pergola|canopy|trellis/i.test(lower)) icon = '☂️';
    else if (/yoga|wellness|meditation/i.test(lower)) icon = '🧘';
    // Truncate long prompts
    const label = p.length > 60 ? p.slice(0, 57) + '…' : p;
    return `<div class="palette-item" title="${escapeHTML(p)}"><span class="palette-icon">${icon}</span><span class="palette-label">${escapeHTML(label)}</span><span class="palette-iter">i${i + 1}</span></div>`;
  });
  el.innerHTML = items.join('');
}

// Cache vision cost results by image hash (avoids re-analyzing on undo/redo)
const _visionCostCache = new Map();

function _imageHash(base64) {
  // Quick hash — first 100 + last 100 chars + length
  if (!base64) return '';
  return `${base64.length}_${base64.substring(0, 100)}_${base64.substring(base64.length - 100)}`;
}

function _updateCostEstimate() {
  if (typeof window.COST_MODULE !== 'undefined') {
    const est = window.COST_MODULE.calculate(state.cumulativePrompts || [], state.activeSite);
    state.currentCostEstimate = est;
    const badge = document.getElementById('costBadge');
    const badgeTotal = document.getElementById('costBadgeTotal');
    const costBtn = document.getElementById('btnCostEstimate');
    if (badgeTotal) badgeTotal.textContent = est.formattedTotal;
    if (badge) badge.style.display = 'flex';
    if (costBtn) costBtn.style.display = '';
    console.log('[AVA Cost] ✅ Instant cost estimate calculated:', est.formattedTotal);
    return;
  }
}

// Separate async function for vision cost — retries independently
async function _runVisionCostAnalysis(base64, hash, attempt) {
  const MAX_RETRIES = 3;
  const RETRY_DELAYS = [15000, 30000, 60000]; // 15s, 30s, 60s backoff
  
  try {
    const smallBase64 = await _downscaleForCost(base64);
    console.log(`[AVA Cost] Vision analysis attempt ${attempt + 1}/${MAX_RETRIES + 1} (${Math.round(smallBase64.length / 1024)} KB)`);
    
    const designCtx = {
      prompts: state.cumulativePrompts || [],
      scores: state.sectionScores || [],
      sections: (SITE_CONFIGS[state.activeSite]?.sections || [])
    };
    const est = await COST_MODULE.analyzeImage(smallBase64, state.activeSite, designCtx);
    if (est) {
      // Cache the result
      _visionCostCache.set(hash, est);
      
      // Only update UI if we're still on the same image
      if (_imageHash(state.generatedImageBase64) === hash) {
        state.currentCostEstimate = est;
        const badgeTotal = document.getElementById('costBadgeTotal');
        badgeTotal.textContent = COST_MODULE.formatCurrency(est.grandTotal);
        console.log('[AVA Cost] ✅ Vision estimate:', COST_MODULE.formatCurrency(est.grandTotal), `(${est.items.length} items)`);
      }
      return; // Success!
    }
    throw new Error('Vision returned null');
  } catch (e) {
    console.warn(`[AVA Cost] Attempt ${attempt + 1} failed:`, e.message);
    
    // Retry with backoff
    if (attempt < MAX_RETRIES) {
      const delay = RETRY_DELAYS[attempt] || 60000;
      console.log(`[AVA Cost] Retrying in ${delay / 1000}s...`);
      setTimeout(() => _runVisionCostAnalysis(base64, hash, attempt + 1), delay);
    } else {
      // All retries failed — hide the badge, don't show fake data
      console.warn('[AVA Cost] All retries exhausted — hiding cost badge (no fake data)');
      if (_imageHash(state.generatedImageBase64) === hash) {
        const badgeTotal = document.getElementById('costBadgeTotal');
        badgeTotal.innerHTML = `<span style="opacity:0.5;font-size:0.75em">Unavailable</span>`;
      }
    }
  }
}

// Downscale image to 512px for cost analysis (reduces payload from ~500KB to ~50KB)
function _downscaleForCost(base64) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 768;
      const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight, 1);
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const cx = c.getContext('2d');
      cx.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL('image/jpeg', 0.85).split(',')[1]);
    };
    img.onerror = () => resolve(base64); // fallback to original
    img.src = `data:image/png;base64,${base64}`;
  });
}

const CATEGORY_ICONS = {
  'Hardscape':               'grid_on',
  'Stormwater':              'water_drop',
  'Stormwater & Water':      'water_drop',
  'Planting':                'forest',
  'Structures':              'chair',
  'Structures & Furnishings':'chair',
  'Technology':              'sensors',
  'Technology & Innovation': 'sensors',
  'Site Prep':               'construction',
  'Infrastructure':          'plumbing'
};

window._costModalUIState = { tab: 'takeoff', filter: 'ALL', highlightVendorId: null };

function switchCostModalTab(tab, highlightVendorId) {
  window._costModalUIState.tab = tab || 'takeoff';
  window._costModalUIState.highlightVendorId = highlightVendorId || null;
  if (highlightVendorId) window._costModalUIState.filter = 'ALL';
  if (state.currentCostEstimate) _renderCostModal(state.currentCostEstimate);
  if (highlightVendorId) {
    setTimeout(() => {
      const card = document.getElementById('ls-vendor-' + highlightVendorId);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }
}

function filterSourcingVendors(filterCode) {
  window._costModalUIState.filter = filterCode || 'ALL';
  window._costModalUIState.highlightVendorId = null;
  if (state.currentCostEstimate) _renderCostModal(state.currentCostEstimate);
}

function openCostModal() {
  const body = document.getElementById('costModalBody');
  if (!body) return;

  if (!state.generatedImageBase64 && (!state.cumulativePrompts || !state.cumulativePrompts.length)) {
    body.innerHTML = `<div class="cost-empty-state">
      <span class="material-symbols-outlined" aria-hidden="true">request_quote</span>
      <p>Generate a design first — then click here for itemized RS Means costs &amp; local Triad supplier matches.</p>
    </div>`;
    openModal('costModal');
    return;
  }

  // Check Vision cache first
  const hash = state.generatedImageBase64 ? _imageHash(state.generatedImageBase64) : '';
  if (hash && _visionCostCache.has(hash)) {
    state.currentCostEstimate = _visionCostCache.get(hash);
    _renderCostModal(state.currentCostEstimate);
    return;
  }

  // If prompt-based estimate exists and no image yet, render immediately
  if (!state.generatedImageBase64 && state.currentCostEstimate) {
    _renderCostModal(state.currentCostEstimate);
    return;
  }

  // Show analyzing state in modal
  body.innerHTML = `<div class="cost-empty-state" style="text-align:center">
    <span class="material-symbols-outlined" aria-hidden="true" style="font-size:48px;animation:spin 2s linear infinite">autorenew</span>
    <p style="margin-top:12px;font-size:16px;font-weight:600">Analyzing your design &amp; matching local suppliers...</p>
    <p style="opacity:0.7;font-size:13px">AVA is counting trees, measuring walkways, pricing RS Means line items, and matching Triad small &amp; diverse firms.</p>
  </div>`;
  openModal('costModal');

  // Update badge
  const badge = document.getElementById('costBadge');
  const badgeTotal = document.getElementById('costBadgeTotal');
  if (badge) { badge.style.display = 'flex'; }
  if (badgeTotal) { badgeTotal.innerHTML = '<span style="opacity:0.7;font-size:0.8em">Analyzing...</span>'; }

  // Run vision analysis NOW (on-demand)
  _runOnDemandCostAnalysis(state.generatedImageBase64, hash);
}

async function _runOnDemandCostAnalysis(base64, hash) {
  try {
    const smallBase64 = await _downscaleForCost(base64);
    console.log('[AVA Cost] On-demand analysis starting (' + Math.round(smallBase64.length / 1024) + ' KB)');
    
    const designCtx = {
      prompts: state.cumulativePrompts || [],
      scores: state.sectionScores || [],
      sections: (SITE_CONFIGS[state.activeSite]?.sections || [])
    };
    const est = await COST_MODULE.analyzeImage(smallBase64, state.activeSite, designCtx);
    if (est) {
      _visionCostCache.set(hash, est);
      state.currentCostEstimate = est;
      
      const badgeTotal = document.getElementById('costBadgeTotal');
      const rangeText = est.confidenceLow
        ? `${COST_MODULE.formatCurrency(est.grandTotal)} ±15%`
        : COST_MODULE.formatCurrency(est.grandTotal);
      if (badgeTotal) badgeTotal.textContent = rangeText;
      console.log('[AVA Cost] Vision estimate:', COST_MODULE.formatCurrency(est.grandTotal), '(' + est.items.length + ' items)');
      
      _renderCostModal(est);
      return;
    }
    throw new Error('Vision returned null');
  } catch (e) {
    console.warn('[AVA Cost] Vision fallback to surface-conservation takeoff:', e.message);
    const fallbackEst = state.currentCostEstimate ||
      (typeof COST_MODULE !== 'undefined' ? COST_MODULE.calculate(state.cumulativePrompts || [], state.activeSite) : null);
    if (fallbackEst) {
      state.currentCostEstimate = fallbackEst;
      const badgeTotal = document.getElementById('costBadgeTotal');
      if (badgeTotal) badgeTotal.textContent = COST_MODULE.formatCurrency(fallbackEst.grandTotal);
      _renderCostModal(fallbackEst);
      return;
    }
    const body = document.getElementById('costModalBody');
    if (body) {
      body.innerHTML = `<div class="cost-empty-state" style="text-align:center">
        <span class="material-symbols-outlined" aria-hidden="true" style="font-size:48px;color:var(--warning)">cloud_off</span>
        <p style="margin-top:12px;font-size:16px;font-weight:600">Analysis unavailable right now</p>
        <p style="opacity:0.7;font-size:13px">The AI is busy or rate-limited. Try again in 30-60 seconds.</p>
        <button onclick="openCostModal()" class="btn-secondary" style="margin-top:16px">
          <span class="material-symbols-outlined" aria-hidden="true">refresh</span> Try Again
        </button>
      </div>`;
    }
    const badgeTotal = document.getElementById('costBadgeTotal');
    if (badgeTotal) badgeTotal.innerHTML = '<span style="opacity:0.5;font-size:0.75em">Retry</span>';
  }
}

function _renderCostModal(est) {
  const body = document.getElementById('costModalBody');
  if (!body || !est) return;
  openModal('costModal');

  const config = SITE_CONFIGS[est.siteId];
  const areaVal = est.areaSF || est.siteAreaSF || config?.metrics?.totalArea || 15000;
  const hasSourcing = typeof window.LOCAL_SOURCING !== 'undefined';
  const sourcing = hasSourcing ? window.LOCAL_SOURCING.analyzeEstimate(est) : null;
  const uiState = window._costModalUIState || { tab: 'takeoff', filter: 'ALL', highlightVendorId: null };
  const softRatePct = Math.round(((typeof COST_MODULE !== 'undefined' && COST_MODULE.SOFT_COST_RATE) ? COST_MODULE.SOFT_COST_RATE : 0.25) * 100);

  let html = `<div class="cost-summary-bar">
    <div>
      <div style="font-size:16px;font-weight:800">${config?.name || est.siteId}</div>
      <div class="cost-summary-site">${Math.round(areaVal).toLocaleString()} SF · ${Object.keys(est.byCategory).length} categories · ${est.items.length} line items</div>
    </div>
    <div class="cost-summary-total">
      <div class="cost-summary-total-label">Total Project Estimate</div>
      <div class="cost-summary-total-value">${COST_MODULE.formatCurrency(est.grandTotal)}</div>
    </div>
  </div>`;

  if (sourcing) {
    html += `<div class="ls-impact-banner" role="region" aria-label="SITES v2 Credit 6.10 Local and Diverse Economic Impact">
      <div class="ls-impact-lead">
        <svg class="ls-shield-svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <path d="m9 12 2 2 4-4"></path>
        </svg>
        <div>
          <div class="ls-impact-title">Piedmont Triad Local, Small &amp; Diverse Sourcing Match</div>
          <div class="ls-impact-sub">Supports <strong>SITES v2 C6.10 (Local Economy · 3 pts)</strong> &amp; <strong>C5.5 Regional Materials (&lt;50 mi)</strong></div>
        </div>
      </div>
      <div class="ls-impact-metrics">
        <div class="ls-metric-pill">
          <span class="ls-metric-val">${sourcing.addressablePct}%</span>
          <span class="ls-metric-lbl">Local / Diverse Scope (${COST_MODULE.formatCurrency(sourcing.addressableTotal)})</span>
        </div>
        <div class="ls-metric-pill">
          <span class="ls-metric-val">${sourcing.mbeWbeDbeCount}</span>
          <span class="ls-metric-lbl">MBE · WBE · DBE Contractors</span>
        </div>
        <div class="ls-metric-pill">
          <span class="ls-metric-val">${sourcing.growerCount}</span>
          <span class="ls-metric-lbl">Piedmont Native Growers</span>
        </div>
      </div>
    </div>`;

    html += `<div class="ls-modal-tabs" role="tablist" aria-label="Cost estimate and supplier views">
      <button type="button" role="tab" aria-selected="${uiState.tab === 'takeoff'}" class="ls-tab-btn ${uiState.tab === 'takeoff' ? 'active' : ''}" onclick="switchCostModalTab('takeoff')">
        <span class="material-symbols-outlined" aria-hidden="true">receipt_long</span>
        Itemized Takeoff &amp; Inline Vendors
      </button>
      <button type="button" role="tab" aria-selected="${uiState.tab === 'sourcing'}" class="ls-tab-btn ${uiState.tab === 'sourcing' ? 'active' : ''}" onclick="switchCostModalTab('sourcing')">
        <span class="material-symbols-outlined" aria-hidden="true">storefront</span>
        Local &amp; Diverse Suppliers (${sourcing.uniqueVendors.length})
      </button>
    </div>`;
  }

  if (!sourcing || uiState.tab === 'takeoff') {
    Object.entries(est.byCategory).forEach(([cat, items]) => {
      const icon = CATEGORY_ICONS[cat] || 'category';
      const catTotal = items.reduce((s, i) => s + i.total, 0);
      html += `<div class="cost-category-section">
        <div class="cost-category-header">
          <span class="material-symbols-outlined" aria-hidden="true">${icon}</span>
          ${cat}
          <span style="margin-left:auto;font-weight:800;font-size:12px">${COST_MODULE.formatCurrency(catTotal)}</span>
        </div>
        <table class="cost-table">
          <thead><tr>
            <th scope="col">Item &amp; Local Sourcing</th>
            <th scope="col" class="num">Qty</th>
            <th scope="col">Unit</th>
            <th scope="col" class="num">Unit Cost</th>
            <th scope="col" class="num">Total</th>
          </tr></thead>
          <tbody>`;
      items.forEach(item => {
        const unitLabel = item.unit === 'SF' ? '/SF' : item.unit === 'LF' ? '/LF' : ' ea';
        const matchedVendors = sourcing ? window.LOCAL_SOURCING.matchItem(item) : [];
        const vendorChipsHtml = matchedVendors.length ? `<div class="ls-inline-vendors">` + matchedVendors.slice(0, 2).map(v => {
          const primaryBadge = v.badges.includes('MBE') ? 'MBE' : v.badges.includes('DBE') ? 'DBE' : v.badges.includes('WBE') ? 'WBE' : v.badges.includes('GROWER') ? 'GROWER' : 'SBE';
          const badgeMeta = window.LOCAL_SOURCING.BADGE_META[primaryBadge];
          return `<button type="button" class="ls-inline-chip" onclick="switchCostModalTab('sourcing','${v.id}')" title="View ${v.name} (${v.city} · ~${v.distanceMi} mi) in Supplier Directory">
            <span class="ls-chip-dot ${badgeMeta?.cls || ''}" aria-hidden="true"></span>
            <span class="ls-chip-name">${v.name}</span>
            <span class="ls-chip-meta">${badgeMeta?.code || ''} · ${v.distanceMi} mi</span>
          </button>`;
        }).join('') + (matchedVendors.length > 2 ? `<button type="button" class="ls-inline-more" onclick="switchCostModalTab('sourcing')">+${matchedVendors.length - 2} more</button>` : '') + `</div>` : '';

        html += `<tr>
          <td>
            <div class="cost-item-name">${item.name}</div>
            <div class="cost-item-note">${item.note || ''}</div>
            ${vendorChipsHtml}
          </td>
          <td class="num">${item.qty.toLocaleString()}</td>
          <td>${item.unit}</td>
          <td class="num">${COST_MODULE.formatCurrency(item.unitCost)}<span style="font-size:9px;opacity:.6">${unitLabel}</span></td>
          <td class="num cost-total-value">${COST_MODULE.formatCurrency(item.total)}</td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    });

    html += `<div class="cost-totals-section">
      <div class="cost-totals-row">
        <span class="cost-totals-label">Construction Subtotal</span>
        <span class="cost-total-value">${COST_MODULE.formatCurrency(est.constructionTotal)}</span>
      </div>
      <div class="cost-totals-row soft">
        <span class="cost-totals-label">Design, Engineering &amp; Contingency (${softRatePct}%)</span>
        <span>${COST_MODULE.formatCurrency(est.softCosts)}</span>
      </div>
      <div class="cost-totals-row grand">
        <span class="cost-totals-label" style="font-size:15px;font-weight:800">TOTAL PROJECT ESTIMATE</span>
        <span class="cost-total-value">${COST_MODULE.formatCurrency(est.grandTotal)}</span>
      </div>
    </div>`;
  } else {
    // ── TAB 2: LOCAL, SMALL & DIVERSE SUPPLIER DIRECTORY ──
    const activeFilter = uiState.filter || 'ALL';
    const filters = [
      { code: 'ALL',      label: `All Matched (${sourcing.byVendor.length})` },
      { code: 'MBE',      label: 'Minority-Owned (MBE)' },
      { code: 'WBE',      label: 'Woman-Owned (WBE)' },
      { code: 'DBE',      label: 'NCDOT DBE' },
      { code: 'GROWER',   label: 'Piedmont Growers (<50 mi)' },
      { code: 'GUILFORD', label: 'Guilford Co. (<20 mi)' }
    ];

    const filteredEntries = sourcing.byVendor.filter(({ vendor }) => {
      if (activeFilter === 'ALL') return true;
      if (activeFilter === 'GUILFORD') return vendor.county.includes('Guilford') || vendor.distanceMi <= 20;
      return vendor.badges.includes(activeFilter);
    });

    html += `<div class="ls-directory-wrap">
      <div class="ls-filter-bar" role="group" aria-label="Filter local and diverse suppliers">
        ${filters.map(f => `<button type="button" class="ls-filter-pill ${activeFilter === f.code ? 'active' : ''}" aria-pressed="${activeFilter === f.code}" onclick="filterSourcingVendors('${f.code}')">${f.label}</button>`).join('')}
      </div>
      <div class="ls-vendor-grid">`;

    if (!filteredEntries.length) {
      html += `<div class="ls-empty-filter">No matched suppliers for this filter in the current takeoff. Select "All Matched" to see all regional firms.</div>`;
    } else {
      filteredEntries.forEach(({ vendor, matchedItems, totalScopeValue }) => {
        const isHighlighted = uiState.highlightVendorId === vendor.id;
        html += `<article id="ls-vendor-${vendor.id}" class="ls-vendor-card ${isHighlighted ? 'ls-highlighted' : ''}">
          <div class="ls-vendor-top">
            <div>
              <h4 class="ls-vendor-name">${vendor.name}</h4>
              <div class="ls-vendor-meta">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>${vendor.city} · ~${vendor.distanceMi} mi from campus · ${vendor.role}</span>
              </div>
            </div>
            <div class="ls-vendor-pkg">
              <span class="ls-pkg-lbl">Addressable Scope</span>
              <span class="ls-pkg-val">${COST_MODULE.formatCurrency(totalScopeValue)}</span>
            </div>
          </div>
          <div class="ls-badge-row">${window.LOCAL_SOURCING.renderBadgePills(vendor.badges)}</div>
          <p class="ls-vendor-spec">${vendor.specialty}</p>
          <div class="ls-vendor-reg">Registry Ref: ${vendor.registry}</div>
          <div class="ls-matched-items">
            <span class="ls-matched-lbl">Matched Takeoff Items (${matchedItems.length}):</span>
            <div class="ls-matched-tags">
              ${matchedItems.map(mi => `<span class="ls-matched-tag">${mi.qty.toLocaleString()} ${mi.unit} ${mi.name} (${COST_MODULE.formatCurrency(mi.total)})</span>`).join('')}
            </div>
          </div>
        </article>`;
      });
    }

    html += `</div>
      <div class="ls-portals-section">
        <h4 class="ls-portals-heading">Official State, Municipal &amp; Minority Contractor Verification Portals</h4>
        <div class="ls-portals-grid">
          ${window.LOCAL_SOURCING.OFFICIAL_PORTALS.map(p => `<a href="${p.url}" target="_blank" rel="noopener noreferrer" class="ls-portal-card">
            <div class="ls-portal-title">
              <span>${p.name}</span>
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </div>
            <div class="ls-portal-agency">${p.agency}</div>
            <div class="ls-portal-desc">${p.desc}</div>
          </a>`).join('')}
        </div>
      </div>
      <div class="ls-governance-note">
        <strong>Pre-Bid Market Research &amp; Governance Notice:</strong> Vendor matches are compiled from verified public business registries (NC eVP/NCSBE, Connect NCDOT DBE, City of Greensboro OBO, and UMCNC) to support <em>SITES v2 Credit 6.10 (Support Local Economy)</em> documentation and voluntary bidder outreach. Informational only; verify active licensure and standing prior to solicitation under NC Session Law 2026-41 &amp; University Purchasing.
      </div>
    </div>`;
  }

  body.innerHTML = html;
  openModal('costModal');
}

function downloadCostCSV() {
  const est = state.currentCostEstimate;
  if (!est) { showToast('No cost estimate available yet', 'warn'); return; }
  const csv  = COST_MODULE.toCSV(est);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const config = SITE_CONFIGS[est.siteId];
  a.href     = url;
  a.download = `AVA_CostEstimate_${(config?.name || est.siteId).replace(/\s+/g,'-')}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Itemized cost & local supplier CSV downloaded', 'success');
}

function downloadSourcingCSV() {
  const est = state.currentCostEstimate;
  if (!est || typeof window.LOCAL_SOURCING === 'undefined') {
    showToast('Generate a design cost takeoff first to export local suppliers', 'warn');
    return;
  }
  const csv  = window.LOCAL_SOURCING.toSourcingCSV(est);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  const config = SITE_CONFIGS[est.siteId];
  a.href     = url;
  a.download = `AVA_LocalDiverseSourcing_${(config?.name || est.siteId).replace(/\s+/g,'-')}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Local & Diverse Supplier Plan CSV downloaded', 'success');
}

function addChatMessage(role, html, _isWelcome) {
  const container = document.getElementById('avaChatMessages');
  if (!container) return;
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.innerHTML = html;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  // AVA auto-speaks her messages
  if (role === 'ava') {
    const plainText = html.replace(/<[^>]*>/g, '').replace(/&[^;]+;/g, ' ').trim();
    if (plainText.length > 10) speakAVA(plainText);
  }
}

function addTypingIndicator() {
  const container = document.getElementById('avaChatMessages');
  const div = document.createElement('div');
  div.className = 'chat-msg ava';
  div.innerHTML = '&#9203; Generating design...';
  div.id = 'typingIndicator';
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function escapeHTML(str) { const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }

function showToast(msg, type = 'info', ms) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), ms || (type === 'error' || type === 'warn' ? 7000 : 3000));
}

function openModal(id) { document.getElementById(id)?.classList.add('active'); }
function closeModal(id) { document.getElementById(id)?.classList.remove('active'); }

// ========== SETTINGS ==========
function loadSettings() {
  state.gmapsKey    = localStorage.getItem('ava_gmaps_key')      || '';
  state.cesiumToken = localStorage.getItem('ava_cesium_token')   || '';
  state.geminiKey = localStorage.getItem('ava_gemini_key') || '';
  let cachedModel = localStorage.getItem('ava_gemini_model');
  if (cachedModel && (cachedModel.includes('preview-image-generation') || cachedModel.includes('gemini-2.') || cachedModel.includes('gemini-3.5'))) cachedModel = null;
  state.geminiModel = cachedModel || 'gemini-2.5-flash-image';

  // Use a user-saved override first; otherwise fetch config from the server
  // (which reads FIREBASE_* env vars — keeping secrets out of source control).
  const fbConfig = localStorage.getItem('ava_firebase_config');
  if (fbConfig) {
    try {
      const config = JSON.parse(fbConfig);
      if (typeof COMMUNITY !== 'undefined') {
        COMMUNITY.init(config);
        if (typeof ADMIN !== 'undefined') ADMIN.init();
      }
    } catch (e) {
      console.warn('[AVA] Cached Firebase config invalid, refetching');
      _fetchFirebaseConfig();
    }
  } else {
    _fetchFirebaseConfig();
  }
}

async function _fetchFirebaseConfig() {
  try {
    const resp = await fetch('/.netlify/functions/firebase-config');
    if (!resp.ok) return;
    const config = await resp.json();
    if (config.apiKey && typeof COMMUNITY !== 'undefined') {
      COMMUNITY.init(config);
      if (typeof ADMIN !== 'undefined') ADMIN.init();
    }
  } catch (e) {
    console.warn('[AVA] Could not load Firebase config from server:', e.message);
  }
}

function saveSettings() {
  const gmk   = document.getElementById('settingGmapsKey')?.value.trim()    || '';
  const ctk   = document.getElementById('settingCesiumToken')?.value.trim() || '';
  const gk    = document.getElementById('settingGeminiKey').value.trim();
  const fb    = document.getElementById('settingFirebaseConfig').value.trim();
  const model = document.getElementById('settingGeminiModel').value;

  if (gmk !== state.gmapsKey) {
    state.gmapsKey = gmk;
    localStorage.setItem('ava_gmaps_key', gmk);
  }
  if (ctk !== state.cesiumToken) {
    state.cesiumToken = ctk;
    localStorage.setItem('ava_cesium_token', ctk);
  }
  if ((ctk || gmk) && window.GEO) {
    if (!GEO.isReady()) GEO.init(gmk || undefined, ctk || undefined);
    else showToast('Reload the page to activate the new map settings', 'info');
  }
  if (gk) { state.geminiKey = gk; localStorage.setItem('ava_gemini_key', gk); }
  if (fb) { try { const cfg = JSON.parse(fb); localStorage.setItem('ava_firebase_config', fb); COMMUNITY.init(cfg); } catch(e) { showToast('Invalid Firebase JSON', 'error'); } }
  state.geminiModel = model; localStorage.setItem('ava_gemini_model', model);

  showToast('Settings saved!', 'success');
  closeModal('settingsModal');
}

// Populate settings fields on open
document.addEventListener('DOMContentLoaded', () => {
  const gm = document.getElementById('settingGmapsKey');
  if (gm && state.gmapsKey) gm.value = state.gmapsKey;
  const ct = document.getElementById('settingCesiumToken');
  if (ct && state.cesiumToken) ct.value = state.cesiumToken;
  const sk = document.getElementById('settingGeminiKey');
  if (sk && state.geminiKey) sk.value = state.geminiKey;
  const fb = localStorage.getItem('ava_firebase_config');
  if (fb) { const el = document.getElementById('settingFirebaseConfig'); if (el) el.value = fb; }
});

// ========== AUTH ==========
function handleAuth() {
  // Only sign out if user is a real (non-anonymous) Google account
  // Anonymous users should go straight to Google sign-in on click
  if (COMMUNITY.user && !COMMUNITY.user.isAnonymous) {
    COMMUNITY.signOut();
  } else {
    COMMUNITY.signIn();
  }
}

// ========== QR ONBOARDING + COMMUNITY SAVE PROMPT ==========
function showWelcomeOverlay(projectName) {
  const overlay = document.getElementById('avaWelcomeOverlay');
  if (!overlay) return;
  const nameEl = document.getElementById('avaWelcomeProjectName');
  if (nameEl && projectName) {
    nameEl.textContent = 'You are viewing: ' + projectName;
  }
  overlay.classList.add('visible');
  // Speak welcome after a brief delay
  setTimeout(() => {
    const msg = projectName
      ? `Welcome to AVA! You are viewing ${projectName}. Describe what you would like to see and I will bring your design vision to life.`
      : 'Welcome to AVA! I help you redesign real world sites using AI with sustainability scoring. Pick a project and describe your design vision.';
    speakAVA(msg);
  }, 500);
}

function dismissWelcome(startDesigning) {
  const overlay = document.getElementById('avaWelcomeOverlay');
  if (overlay) overlay.classList.remove('visible');
  localStorage.setItem('ava_onboarded', 'true');
  if (startDesigning) {
    // Focus the prompt input
    const input = document.getElementById('promptInput');
    if (input) { input.focus(); input.placeholder = 'Try: Add a native rain garden with stone seating...'; }
  }
}

function showSavePrompt() {
  // Only show once per session, and only if there's a generated design
  if (sessionStorage.getItem('ava_save_prompted') || !state.generatedImageBase64) return;
  sessionStorage.setItem('ava_save_prompted', 'true');
  const prompt = document.getElementById('avaSavePrompt');
  if (prompt) {
    prompt.classList.add('visible');
    speakAVA('Nice design! Would you like to save it to the community gallery?');
    // Auto-dismiss after 15 seconds
    setTimeout(() => dismissSavePrompt(), 40000);
  }
}

function dismissSavePrompt() {
  const prompt = document.getElementById('avaSavePrompt');
  if (prompt) prompt.classList.remove('visible');
}

async function handleSavePrompt() {
  dismissSavePrompt();
  // Save first, as a guest. A Google pop-up is blocked on many phones and in-app browsers,
  // so signing in is offered afterwards instead of being forced before the save.
  const saved = await saveToCloud();
  if (saved) {
    speakAVA('Your design has been saved to the community gallery. Others can now see and build on your work!');
    if (!COMMUNITY.user || COMMUNITY.user.isAnonymous) {
      addChatMessage('ava', 'Saved! It shows under a guest name. <a href="#" onclick="COMMUNITY.signIn();return false;" style="color:#FDB927;font-weight:700">Sign in with Google</a> if you want your name on it (optional).', false);
    }
  }
}


// ========== VOICE (delegates to tts.js module) ==========
function toggleVoice() { if (window.AVA_TTS) AVA_TTS.toggleMute(); }
function speakAVA(text) {
  if (!window.AVA_TTS || !text) return;
  // Clean markdown syntax and bullet symbols for natural spoken TTS
  let cleanText = text.replace(/[\*\#\•\-\_]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanText.length > 220) {
    const sentences = cleanText.match(/[^.!?]+[.!?]+/g) || [cleanText.slice(0, 200)];
    cleanText = sentences.slice(0, 2).join(' ');
    if (cleanText.length > 220) cleanText = cleanText.slice(0, 215) + '...';
  }
  AVA_TTS.speak(cleanText);
}
// ========== ECOLOGICAL FIT DISPLAY ==========
function _displayEcoFit(ecoResult) {
  if (!ecoResult) return;
  const { profile, scored, flagged, overallScore, sitesBonus } = ecoResult;
  const config = SITE_CONFIGS[ecoResult.siteId];
  if (!config) return;

  // Build site context line
  const soil  = profile.soil;
  const solar = profile.solar;
  const clim  = profile.climate;
  const ctx   = [
    soil?.drainageClass  ? soil.drainageClass                      : null,
    soil?.texture        ? soil.texture.toLowerCase()              : null,
    soil?.phLow          ? `pH ${soil.phLow}`                      : null,
    clim?.annualPrecipIn ? `${clim.annualPrecipIn}" annual rain`   : null,
    clim?.hardinessZone  ? `Zone ${clim.hardinessZone}`           : null,
    solar?.annualGHI     ? `${solar.annualGHI} kWh/m²/day solar`  : null
  ].filter(Boolean).join(' · ');

  // Badge color per fit level
  const badgeStyle = (badge) => {
    if (badge === 'eco-high')     return 'background:rgba(45,138,78,0.25);color:#6ee09a;border:1px solid rgba(45,138,78,0.5);';
    if (badge === 'eco-moderate') return 'background:rgba(192,122,26,0.25);color:#f0b855;border:1px solid rgba(192,122,26,0.5);';
    if (badge === 'eco-invasive') return 'background:rgba(176,48,48,0.35);color:#ff9090;border:1px solid rgba(176,48,48,0.6);';
    return 'background:rgba(176,48,48,0.25);color:#ff9090;border:1px solid rgba(176,48,48,0.5);';
  };
  const scoreIcon = (badge) =>
    badge === 'eco-high'     ? '✅' :
    badge === 'eco-moderate' ? '⚠️' :
    badge === 'eco-invasive' ? '🚫' : '❌';

  // Plant rows
  const allScores = [...(scored || []), ...(flagged || [])];
  const rows = allScores.map(s => {
    const scoreLabel = s.badge === 'eco-invasive' ? 'Non-native / Invasive'
      : `${s.score}/100 — ${s.label}`;
    const issueHtml = s.issues?.length
      ? `<div style="font-size:10px;opacity:0.75;margin-top:2px;">${s.issues[0]}</div>` : '';
    return `<div style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
      <span style="font-size:13px;margin-top:1px;">${scoreIcon(s.badge)}</span>
      <div style="flex:1;">
        <span style="font-weight:600;color:#fff;font-size:12px;">${escapeHTML(s.commonName)}</span>
        <span style="margin-left:8px;padding:2px 7px;border-radius:12px;font-size:10px;font-weight:700;${badgeStyle(s.badge)}">${escapeHTML(scoreLabel)}</span>
        ${issueHtml}
      </div>
    </div>`;
  }).join('');

  // Overall score ring color
  const ringColor = overallScore >= 80 ? '#6ee09a' : overallScore >= 55 ? '#f0b855' : '#ff9090';
  const sitesLine = sitesBonus?.points > 0
    ? `<div style="margin-top:8px;padding:6px 10px;background:rgba(253,185,39,0.12);border:1px solid rgba(253,185,39,0.3);border-radius:8px;font-size:11px;color:#FDB927;">
        🏆 SITES v2 Vegetation bonus: <strong>+${sitesBonus.points} pts</strong> (${sitesBonus.credits.filter(c => !c.includes('⚠')).join(', ')})
      </div>` : '';
  const invasiveWarning = flagged?.length > 0
    ? `<div style="margin-top:6px;padding:5px 10px;background:rgba(176,48,48,0.2);border:1px solid rgba(176,48,48,0.4);border-radius:8px;font-size:11px;color:#ff9090;">
        🚫 ${flagged.length} non-native / invasive species detected — penalizes SITES veg-4.3
      </div>` : '';

  const html = `<div style="padding:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:10px;margin-top:6px;">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
      <svg width="36" height="36" viewBox="0 0 36 36" style="flex-shrink:0;" aria-hidden="true">
        <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="3"/>
        <circle cx="18" cy="18" r="15" fill="none" stroke="${ringColor}" stroke-width="3"
          stroke-dasharray="${overallScore != null ? Math.round(overallScore * 0.942) : 0} 94.2"
          stroke-linecap="round" transform="rotate(-90 18 18)"/>
        <text x="18" y="22" text-anchor="middle" fill="${ringColor}" font-size="9" font-weight="700">${overallScore ?? '--'}</text>
      </svg>
      <div>
        <div style="font-weight:700;font-size:13px;color:#fff;">🌱 Ecological Fit — ${escapeHTML(config.name)}</div>
        <div style="font-size:10px;color:rgba(255,255,255,0.55);margin-top:2px;">${ctx}</div>
      </div>
    </div>
    <div style="border-top:1px solid rgba(255,255,255,0.08);padding-top:8px;">
      ${rows || '<div style="font-size:11px;color:rgba(255,255,255,0.5);">No recognizable plant species found in this design.</div>'}
    </div>
    ${sitesLine}
    ${invasiveWarning}
  </div>`;

  addChatMessage('ava', html, false);
}

// ========== VOICE INPUT (P4 — Web Speech API) ==========
let _speechRecognition = null;
function toggleMic() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { showToast('Voice input not supported in this browser', 'warn'); return; }
  const btn = document.getElementById('btnMic');
  if (_speechRecognition) {
    _speechRecognition.stop();
    _speechRecognition = null;
    btn?.classList.remove('mic-recording');
    return;
  }
  _speechRecognition = new SpeechRecognition();
  _speechRecognition.lang = { en: 'en-US', es: 'es-MX', fr: 'fr-FR' }[window.AVA_I18N?.getLang?.() || 'en'] || 'en-US';
  _speechRecognition.interimResults = false;
  _speechRecognition.maxAlternatives = 1;
  btn?.classList.add('mic-recording');
  showToast('🎤 Listening...', 'info');
  _speechRecognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    // Route to the correct input based on active view
    const isDesigning = document.querySelector('.bottom-sheet.open');
    if (isDesigning) {
      const input = document.getElementById('promptInput');
      if (input) { input.value = transcript; handleDesign(); }
    } else {
      const input = document.getElementById('avaMapChatInput');
      if (input) { input.value = transcript; handleMapChat(); }
    }
  };
  _speechRecognition.onerror = (e) => { showToast(`Mic error: ${e.error}`, 'error'); };
  _speechRecognition.onend = () => {
    _speechRecognition = null;
    btn?.classList.remove('mic-recording');
  };
  _speechRecognition.start();
}

/** Click AVA's avatar — speak/stop toggle */
function handleAvaClick() {
  if (!window.AVA_TTS) return;
  
  // If she's speaking, stop her
  if (AVA_TTS.isSpeaking()) {
    AVA_TTS.stop();
    return;
  }
  
  // Unmute if muted (clicking avatar = user wants to hear her)
  if (AVA_TTS.isMuted()) AVA_TTS.forceUnmute();
  
  // Speak contextual greeting
  const designSheet = document.getElementById('designSheet');
  const isDesigning = designSheet && designSheet.classList.contains('open');
  
  if (isDesigning && state.activeSite) {
    const site = SITE_CONFIGS[state.activeSite];
    const tierMsg = state.currentTier !== 'none' 
      ? ` Your current SITES score is ${state.currentScore} points, ${state.currentTier} tier.` 
      : ` Your current SITES score is ${state.currentScore} points.`;
    speakAVA(`I'm working on ${site.name} with you.${tierMsg} Describe a design element to add, or let me auto-design something beautiful!`);
  } else {
    speakAVA("Hi! I'm AVA, your Adaptive Visualization Assistant. I can help you explore sites, analyze GIS data, and design sustainable landscapes. Tap a project pin on the map, or switch to Projects to get started!");
  }
}

// ========== MAP CHAT (P2 — Real Gemini AI) ==========
async function handleMapChat() {
  const input = document.getElementById('avaMapChatInput');
  if (!input || !input.value.trim()) return;
  const question = input.value.trim();
  input.value = '';
  const container = document.getElementById('avaMapMessages');
  if (!container) return;
  
  // Show user message
  const userMsg = document.createElement('div');
  userMsg.className = 'chat-msg user';
  userMsg.textContent = question;
  container.appendChild(userMsg);
  
  // Typing indicator
  const typingMsg = document.createElement('div');
  typingMsg.className = 'chat-msg ava';
  typingMsg.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
  container.appendChild(typingMsg);
  container.scrollTop = container.scrollHeight;

  // Build rich site context for Gemini
  const sites = Object.values(SITE_CONFIGS);
  const siteContext = sites.map(s => 
    `${s.name} (${s.college}): ${s.history?.summary || ''} Area: ${s.metrics?.area || 'N/A'}. ` +
    `Baseline score: ${s.baselineScore}/200. Sections: ${(s.sections||[]).map(sec => sec.name).join(', ')}.`
  ).join('\n');

  const systemPrompt = `You are AVA (Adaptive Visualization Assistant), an AI landscape architecture and GIS assistant built by Think! Design and Planning, LLC. You help users explore sites, analyze spatial data (parcels, soils, zoning, contours), and design sustainable landscapes using the SITES v2 rating system. You manage these project sites:\n${siteContext}\n\nLANGUAGE: ${(window.AVA_I18N && AVA_I18N.getGeminiLang) ? 'Respond in ' + AVA_I18N.getGeminiLang() + '.' : 'Respond in English.'}\n\nMAP COMMANDS — embed these tokens in your response when the user's request involves map actions:\n- Toggle a GIS layer on/off: [CMD:toggle_layer:parcels] [CMD:toggle_layer:soils] [CMD:toggle_layer:zoning] [CMD:toggle_layer:contours] [CMD:toggle_layer:roads]\n- Navigate to an address: [CMD:fly_to:123 Main St, Greensboro NC]\n- Focus a project site: [CMD:focus_site:site-id]\n- Reset to overview: [CMD:reset_view]\n- Zoom in/out: [CMD:zoom_in] [CMD:zoom_out]\nEmbed the command token naturally in your sentence and it will be executed automatically.\n\nIMPORTANT RULES:\n- Be warm, concise, and professional\n- Reference specific site data when relevant\n- Keep responses to 2-3 sentences\n- If asked to show a layer, include the appropriate [CMD:toggle_layer:X] token\n- If asked to go somewhere, include [CMD:fly_to:address] with the full address\n- If asked about SITES v2, explain the sustainability scoring system briefly`;

  try {
    // Use the user's configured model for text chat, with fallback chain
    const textModel = 'gemini-2.5-flash';
    const models = [textModel];
    let response = null;
    for (const model of models) {
      try {
        const res = await fetch('/.netlify/functions/gemini-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: model,
            payload: {
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: question }] }],
              generationConfig: { temperature: 0.7, maxOutputTokens: 256 }
            }
          })
        });
        if (!res.ok) continue;
        const data = await res.json();
        response = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (response) break;
      } catch (e) { continue; }
    }
    if (!response) response = 'I couldn\'t process that — try rephrasing your question!';
    const clean = window.AVA_COMMANDS ? AVA_COMMANDS.execute(response) : response;
    typingMsg.innerHTML = clean;
    speakAVA(clean);
  } catch (err) {
    // Fallback to smart static response
    const siteNames = sites.map(s => s.name).join(', ');
    const fallback = `Great question! I manage ${sites.length} sites: ${siteNames}. Switch to Projects to explore each one and start designing with SITES v2 sustainability scoring.`;
    typingMsg.innerHTML = fallback;
    speakAVA(fallback);
  }
  container.scrollTop = container.scrollHeight;
}


// ========== PPGIS ==========
function togglePPGISMode() { console.log("[AVA V.4] PPGIS mode — location pinning will attach to 3D canvas clicks."); }
function togglePPGISTag(el) { el.classList.toggle('active'); }
function submitPPGIS() {
  // PPGIS location capture not yet implemented — show helpful message
  showToast('PPGIS location pinning is coming soon — for now, describe the location in your comment.', 'info');
  return;
  /* Original code preserved for future implementation:
  const type = document.getElementById('ppgisType').value;
  const content = document.getElementById('ppgisContent').value.trim();
  const photoFile = document.getElementById('ppgisPhoto').files[0];
  const tags = [...document.querySelectorAll('.ppgis-tag.active')].map(t => t.dataset.tag);
  const gps = null; // TODO: capture from map click
  if (!gps) { showToast('Click a location on the map first', 'warn'); return; }
  if (!content) { showToast('Add a description', 'warn'); return; }
  COMMUNITY.saveContribution(type, gps, content, tags, photoFile);
  closeModal('ppgisModal');
  document.getElementById('btnPPGIS')?.classList.remove('active');
  */
}

// ========== ITERATION MODE ==========
function setIterateMode(on) {
  state.iterateMode = on;
  const btnOn = document.getElementById('btnIterateOn');
  const btnFresh = document.getElementById('btnIterateFresh');
  if (btnOn) btnOn.classList.toggle('active', on);
  if (btnFresh) btnFresh.classList.toggle('active', !on);
  _updateIterationContextChip();
  showToast(on ? 'Build On: next design builds on your selected version' : 'Start Fresh: next design starts from original photo', 'info');
}

function resetDesign() {
  state.workingBaselineBase64 = null;
  state.generatedImageBase64 = null;
  state.currentCostEstimate = null;
  state.lastVisionAudit = null;
  state._visionAuditSeq = (state._visionAuditSeq || 0) + 1;
  state.iterationCount = 0;
  state.cumulativePrompts = [];
  state.designHistory = [];
  state.currentHistoryIndex = -1;
  state.sectionScores = new Array(10).fill(0);
  state.currentScore = 0;
  state.currentTier = 'none';
  // Reset UI
  document.getElementById('beforeAfterView').style.display = 'none';
  document.getElementById('baselineView').style.display = 'block';
  document.getElementById('iterateBar').style.display = 'none';
  document.getElementById('iterationBadge').textContent = '';
  document.getElementById('canvasActions').style.display = 'none';
  const costBadge = document.getElementById('costBadge');
  if (costBadge) costBadge.style.display = 'none';
  const scoreFeedback = document.getElementById('scoreFeedback');
  if (scoreFeedback) { scoreFeedback.style.display = 'none'; scoreFeedback.innerHTML = ''; }
  const versionsBar = document.getElementById('versionsBar');
  if (versionsBar) versionsBar.style.display = 'none';
  const timeline = document.getElementById('historyTimeline');
  if (timeline) timeline.innerHTML = '';
  const chip = document.getElementById('iterationContextChip');
  if (chip) chip.style.display = 'none';
  initScorePanel();
  addChatMessage('ava', '↩️ Design reset! Starting fresh from the original baseline.');
  showToast('Design reset to original', 'info');
}

// ========== SAVE TO CLOUD ==========
async function saveToCloud() {
  if (!state.generatedImageBase64) { showToast('Generate a design first', 'warn'); return false; }
  const est = state.currentCostEstimate;
  return await COMMUNITY.saveDesign(state.activeSite, state.generatedImageBase64, {
    prompt: state.cumulativePrompts.join('; '),
    source: state.lastDesignSource || 'typed',
    score: state.currentScore, tier: state.currentTier,
    sectionScores: state.sectionScores, iterationCount: state.iterationCount,
    cumulativePrompts: state.cumulativePrompts,
    visionAudit: state.lastVisionAudit || null,
    costEstimate: est ? {
      grandTotal: est.grandTotal,
      constructionTotal: est.constructionTotal,
      itemCount: est.items?.length || 0
    } : null
  });
}

// ========== COMMUNITY GALLERY (delegated to gallery-panel.js) ==========
function renderCommunityGallery(designs) { if (window.GALLERY) GALLERY.render(designs); }

function _legacyRenderCommunityGallery(designs) {
  const grid = document.getElementById('communityGrid');
  if (!grid) return;
  if (!designs.length) {
    grid.innerHTML = `<div class="community-empty">
      <span class="material-symbols-outlined" style="font-size:48px;opacity:0.3">landscape</span>
      <p>No community designs yet. Be the first — design a space and click "Share to Gallery"!</p>
    </div>`;
    return;
  }

  // Render design cards with prompts visible
  grid.innerHTML = designs.map(d => {
    const siteName = SITE_CONFIGS[d.siteId]?.name || d.siteId;
    const prompts = d.cumulativePrompts || [];
    const promptList = prompts.length > 0
      ? prompts.map(p => `<li>${escapeHTML(p.substring(0, 120))}</li>`).join('')
      : `<li>${escapeHTML((d.prompt || 'No prompt recorded').substring(0, 200))}</li>`;
    const tierEmoji = { platinum: '&#127942;', gold: '&#129351;', silver: '&#129352;', certified: '&#9989;' }[d.tier] || '';
    return `
    <div class="community-card">
      <img src="${d.imageUrl}" alt="Design" loading="lazy" onerror="this.style.display='none'">
      <div class="community-card-info">
        <div class="community-card-header">
          <span class="community-card-author">${escapeHTML(d.authorName || 'AVA Designer')}</span>
          <span class="community-card-site">${escapeHTML(siteName)}</span>
        </div>
        <div class="community-card-score">${tierEmoji} ${d.tier || ''} &middot; ${d.sitesScore || 0}/200 pts</div>
        <div class="community-card-prompts">
          <div class="prompts-label">Design Elements:</div>
          <ul>${promptList}</ul>
        </div>
        <div class="community-card-actions">
          <button class="community-vote-btn" onclick="event.stopPropagation();COMMUNITY.vote('designs','${d.id}');this.textContent='&#10084;&#65039; '+(${(d.votes||0)}+1)">
            &#10084;&#65039; ${d.votes || 0}
          </button>
          <span class="community-card-date">${d.createdAt?.toDate ? d.createdAt.toDate().toLocaleDateString() : ''}</span>
        </div>
      </div>
    </div>`;
  }).join('');

  // Hot Topics analysis — mine all prompts for recurring themes
  buildHotTopics(designs);
}

function buildHotTopics(designs) {
  const topicsEl = document.getElementById('hotTopics');
  const cloudEl = document.getElementById('hotTopicsCloud');
  if (!topicsEl || !cloudEl) return;

  // Gather all prompts
  const allText = designs.flatMap(d => d.cumulativePrompts || [d.prompt || '']).join(' ').toLowerCase();
  
  // Keywords to track (design elements people care about)
  const trackKeywords = [
    'bioswale', 'rain garden', 'permeable', 'native', 'tree', 'bench', 'seating',
    'shade', 'lighting', 'solar', 'garden', 'path', 'walkway', 'water', 'fountain',
    'pollinator', 'meadow', 'green wall', 'living wall', 'mural', 'art', 'sculpture',
    'playground', 'gathering', 'plaza', 'stage', 'amphitheater', 'classroom',
    'accessibility', 'ADA', 'bike', 'signage', 'habitat', 'bird', 'butterfly',
    'stormwater', 'cistern', 'green roof', 'IoT', 'sensor', 'innovation',
    'pergola', 'canopy', 'flower', 'shrub', 'groundcover', 'fern', 'vine',
    'wellness', 'meditation', 'study', 'recreation', 'food', 'herb'
  ];

  const counts = {};
  trackKeywords.forEach(kw => {
    const regex = new RegExp(kw.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&'), 'gi');
    const matches = allText.match(regex);
    if (matches && matches.length > 0) counts[kw] = matches.length;
  });

  const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (sorted.length === 0) { topicsEl.style.display = 'none'; return; }

  const maxCount = sorted[0][1];
  cloudEl.innerHTML = sorted.map(([word, count]) => {
    const size = Math.max(12, Math.min(28, 12 + (count / maxCount) * 16));
    const opacity = Math.max(0.6, count / maxCount);
    return `<span class="hot-topic-tag" style="font-size:${size}px;opacity:${opacity}" title="Mentioned ${count} times">${word} <sup>${count}</sup></span>`;
  }).join('');
  topicsEl.style.display = 'block';
}

// ========== DOWNLOAD ==========
function downloadPNG(targetSize) {
  if (!state.generatedImageBase64) { showToast('No design to download', 'warn'); return; }

  const img = new Image();
  img.onload = () => {
    const origW = img.naturalWidth;
    const origH = img.naturalHeight;

    // Determine output size
    let outW = origW, outH = origH;
    // iOS Safari refuses canvases over about 16.7 million pixels (blank or failed file), so cap there
    const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && targetSize && targetSize > 4000) {
      showToast('On iPhone and iPad the largest download is 4000 px. Use a computer for the 36" and 45" print sizes.', 'warn', 8000);
      targetSize = 4000;
    }
    if (targetSize && targetSize > Math.max(origW, origH)) {
      // Print sizes are square (e.g., 45"×45" = 6750×6750)
      outW = targetSize;
      outH = targetSize;
    }

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (targetSize) {
      // ── Square print layout: "cover" fill (crop excess, no bands) ──
      const imgRatio = origW / origH;
      let srcX = 0, srcY = 0, srcW = origW, srcH = origH;
      if (imgRatio >= 1) {
        // Landscape: crop sides to make square
        srcW = origH; // use height as the square dimension
        srcX = Math.round((origW - srcW) / 2);
      } else {
        // Portrait: crop top/bottom to make square
        srcH = origW;
        srcY = Math.round((origH - srcH) / 2);
      }
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
    } else {
      // Original size — no modification
      ctx.drawImage(img, 0, 0, outW, outH);
    }

    const w = c.width, h = c.height;
    const scale = Math.max(1, w / 1024); // scale overlays for high-res images

    // ── Cost Badge (bottom-right) ──
    const est = state.currentCostEstimate;
    if (est) {
      const costTotal = COST_MODULE.formatCurrency(est.grandTotal);
      const costText = est.confidenceLow
        ? `EST. COST: ${costTotal} ±15%`
        : `EST. COST: ${costTotal}`;
      const fontSize = Math.round(16 * scale);
      ctx.font = `bold ${fontSize}px 'Outfit', 'Inter', sans-serif`;
      const tm = ctx.measureText(costText);
      const pad = Math.round(10 * scale);
      const bw = tm.width + pad * 2;
      const bh = fontSize + pad * 2;
      const bx = w - bw - Math.round(16 * scale);
      const by = h - bh - Math.round(16 * scale);

      // Badge background
      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, Math.round(6 * scale));
      ctx.fill();

      // Badge border
      ctx.strokeStyle = 'rgba(255, 193, 7, 0.8)';
      ctx.lineWidth = Math.round(1.5 * scale);
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, Math.round(6 * scale));
      ctx.stroke();

      // Badge text
      ctx.fillStyle = '#FFC107';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(costText, bx + pad, by + bh / 2);
    }

    // ── Credit / Attribution (bottom-left) ──
    const siteName = SITE_CONFIGS[state.activeSite]?.name || 'Site Design';
    const designer = (typeof COMMUNITY !== 'undefined' && COMMUNITY.user && !COMMUNITY.user.isAnonymous && COMMUNITY.user.displayName)
      ? COMMUNITY.user.displayName
      : null;
    const creditText = designer
      ? `AVA V.4 | ${siteName} | Designed by ${designer}`
      : `AVA V.4 | ${siteName} | Think! Design & Planning`;
    const creditSize = Math.round(11 * scale);
    ctx.font = `${creditSize}px 'Inter', sans-serif`;
    const cpad = Math.round(8 * scale);

    // Credit background
    const ctm = ctx.measureText(creditText);
    const cw = ctm.width + cpad * 2;
    const ch = creditSize + cpad * 2;
    const cx = Math.round(16 * scale);
    const cy = h - ch - Math.round(16 * scale);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, ch, Math.round(4 * scale));
    ctx.fill();

    // Credit text
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(creditText, cx + cpad, cy + ch / 2);

    // ── SITES Score badge (top-right) ──
    if (state.currentScore > 0) {
      const scoreText = `SITES v2: ${state.currentScore}/200 — ${state.currentTier?.toUpperCase() || ''}`;
      const sSize = Math.round(12 * scale);
      ctx.font = `bold ${sSize}px 'Outfit', sans-serif`;
      const stm = ctx.measureText(scoreText);
      const spad = Math.round(8 * scale);
      const sw = stm.width + spad * 2;
      const sh = sSize + spad * 2;
      const sx = w - sw - Math.round(16 * scale);
      const sy = Math.round(16 * scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, Math.round(4 * scale));
      ctx.fill();

      ctx.fillStyle = '#4CAF50';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreText, sx + spad, sy + sh / 2);
    }


    // ── Download with DPI metadata ──
    const sizeTag = targetSize ? `-${outW}x${outH}` : '';
    const fileName = `${SITE_CONFIGS[state.activeSite]?.downloadPrefix || 'AVA'}-Iter${state.iterationCount}${sizeTag}-${new Date().toISOString().slice(0,10)}.png`;

    c.toBlob((blob) => {
      if (!blob) { showToast('Download failed', 'warn'); return; }

      // For print sizes, inject pHYs chunk with 150 DPI
      if (targetSize) {
        _injectPNGdpi(blob, 150).then(dpiBlob => {
          _triggerDownload(dpiBlob, fileName);
          const sizeLabel = `${outW}×${outH}px (${(outW/150).toFixed(0)}"×${(outH/150).toFixed(0)}" @ 150 DPI)`;
          showToast(`Downloaded ${sizeLabel}`, 'success');
        });
      } else {
        _triggerDownload(blob, fileName);
        showToast(`Downloaded ${origW}×${origH}px (original)`, 'success');
      }
    }, 'image/png');
  };
  img.src = `data:image/png;base64,${state.generatedImageBase64}`;
}

// Helper: trigger blob download
function _triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Helper: inject pHYs chunk into PNG for correct DPI
async function _injectPNGdpi(blob, dpi) {
  const buf = await blob.arrayBuffer();
  const src = new Uint8Array(buf);

  // Calculate pixels per meter: DPI / 0.0254
  const ppm = Math.round(dpi / 0.0254);

  // Build pHYs chunk: [length(4)] [type(4)] [data(9)] [crc(4)] = 21 bytes
  const phys = new Uint8Array(21);
  const dv = new DataView(phys.buffer);
  dv.setUint32(0, 9); // data length
  phys[4] = 0x70; phys[5] = 0x48; phys[6] = 0x59; phys[7] = 0x73; // "pHYs"
  dv.setUint32(8, ppm);  // X pixels per unit
  dv.setUint32(12, ppm); // Y pixels per unit
  phys[16] = 1; // unit = meter

  // CRC32 over type + data (bytes 4-16)
  const crc = _crc32(phys.slice(4, 17));
  dv.setUint32(17, crc);

  // Insert after IHDR chunk (PNG signature=8 bytes, IHDR=25 bytes → offset 33)
  const ihdrEnd = 33; // 8 (sig) + 4 (len) + 4 (type) + 13 (data) + 4 (crc)
  const result = new Uint8Array(src.length + 21);
  result.set(src.slice(0, ihdrEnd), 0);
  result.set(phys, ihdrEnd);
  result.set(src.slice(ihdrEnd), ihdrEnd + 21);

  return new Blob([result], { type: 'image/png' });
}

// CRC32 for PNG chunks
function _crc32(data) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function publishToCRE() { showToast('CRE publishing coming soon', 'info'); }

// ========== HELPER FUNCTIONS ==========
function getSiteConfig() { return SITE_CONFIGS[state.activeSite] || {}; }
function getSiteMetrics() { return getSiteConfig().metrics || {}; }
function getSiteSections() { return getSiteConfig().sections || []; }
function getSiteTiers() { return getSiteConfig().tierThresholds || { certified: 70, silver: 85, gold: 100, platinum: 135 }; }
function selectSite(siteId) { openDesignSheet(siteId); }

// Expose openDesignSheet globally (used by project cards and 3D canvas click events)
window.openDesignSheet = openDesignSheet;

// ========== BEFORE/AFTER SLIDER (P0 — touch + mouse + keyboard + snap) ==========
function initBeforeAfterSlider() {
  let dragging = false;
  const getView = () => document.getElementById('beforeAfterView');
  const getOverlay = () => document.getElementById('generatedOverlay');
  const getHandle = () => document.getElementById('sliderHandle');

  function updateSlider(clientX) {
    const view = getView();
    if (!view || view.style.display === 'none') return;
    const rect = view.getBoundingClientRect();
    let pct = ((clientX - rect.left) / rect.width) * 100;
    pct = Math.max(2, Math.min(98, pct));
    const overlay = getOverlay();
    const handle = getHandle();
    if (overlay) overlay.style.clipPath = `inset(0 0 0 ${pct}%)`;
    if (handle) handle.style.left = `${pct}%`;
  }

  // Mouse events
  document.addEventListener('mousedown', e => {
    if (e.target.closest('#sliderHandle') || e.target.closest('.ba-handle-knob')) {
      dragging = true;
      getView()?.classList.add('is-dragging');
      e.preventDefault();
    }
  });
  document.addEventListener('mouseup', () => {
    if (dragging) {
      dragging = false;
      getView()?.classList.remove('is-dragging');
    }
  });
  document.addEventListener('mousemove', e => { if (dragging) updateSlider(e.clientX); });

  // Touch events — critical for mobile: touch handle knob or drag across canvas
  document.addEventListener('touchstart', e => {
    if (e.target.closest('#sliderHandle') || e.target.closest('.ba-handle-knob') ||
       (e.target.closest('#beforeAfterView') && !e.target.closest('.cost-badge') && !e.target.closest('#infillCanvas') && !e.target.closest('button') && !e.target.closest('.hud-btn'))) {
      dragging = true;
      getView()?.classList.add('is-dragging');
      if (e.touches && e.touches[0]) updateSlider(e.touches[0].clientX);
    }
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (dragging) {
      dragging = false;
      getView()?.classList.remove('is-dragging');
    }
  });
  document.addEventListener('touchmove', e => {
    if (!dragging) return;
    if (e.touches && e.touches[0]) updateSlider(e.touches[0].clientX);
  }, { passive: true });

  // Tap baseline or designed labels to snap slider
  document.addEventListener('click', e => {
    if (e.target.closest('.ba-label-before')) {
      const overlay = getOverlay(); const handle = getHandle();
      if (overlay && handle) { overlay.style.clipPath = 'inset(0 0 0 98%)'; handle.style.left = '98%'; }
    } else if (e.target.closest('.ba-label-after')) {
      const overlay = getOverlay(); const handle = getHandle();
      if (overlay && handle) { overlay.style.clipPath = 'inset(0 0 0 2%)'; handle.style.left = '2%'; }
    }
  });

  // Double-click snap: toggle 0% ↔ 100%
  document.addEventListener('dblclick', e => {
    if (!e.target.closest('#beforeAfterView')) return;
    const view = getView();
    const overlay = getOverlay();
    const handle = getHandle();
    if (!view || !overlay || !handle) return;
    const currentPct = parseFloat(handle.style.left) || 50;
    const snapTo = currentPct < 50 ? 98 : 2;
    overlay.style.clipPath = `inset(0 0 0 ${snapTo}%)`;
    handle.style.left = `${snapTo}%`;
  });

  // Keyboard arrows when slider is focused
  document.addEventListener('keydown', e => {
    const view = getView();
    if (!view || view.style.display === 'none') return;
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
    const handle = getHandle();
    const overlay = getOverlay();
    if (!handle || !overlay) return;
    let pct = parseFloat(handle.style.left) || 50;
    if (e.key === 'ArrowLeft')  pct = Math.max(2, pct - 2);
    else if (e.key === 'ArrowRight') pct = Math.min(98, pct + 2);
    else return;
    e.preventDefault();
    overlay.style.clipPath = `inset(0 0 0 ${pct}%)`;
    handle.style.left = `${pct}%`;
  });
}

// ========== DESIGN HISTORY & VERSIONING ==========
function pushHistory() {
  if (!state.generatedImageBase64) return;
  const iterNum = state.designHistory.length + 1;
  const parentIter = (typeof state.currentHistoryIndex === 'number' && state.currentHistoryIndex >= 0 && state.designHistory[state.currentHistoryIndex])
    ? state.designHistory[state.currentHistoryIndex].iteration
    : (state.designHistory.length > 0 ? state.designHistory[state.designHistory.length - 1].iteration : 0);

  state.designHistory.push({
    imageBase64: state.generatedImageBase64,
    scores: [...state.sectionScores],
    tier: state.currentTier,
    score: state.currentScore,
    prompts: [...state.cumulativePrompts],
    iteration: iterNum,
    parentIteration: parentIter
  });
  state.currentHistoryIndex = state.designHistory.length - 1;
  state.iterationCount = iterNum;

  const badge = document.getElementById('iterationBadge');
  if (badge) badge.textContent = `Iteration ${iterNum} of ${state.designHistory.length}`;

  updateHistoryTimeline();
  const undoBtn = document.getElementById('btnUndo');
  if (undoBtn && state.designHistory.length > 0) undoBtn.style.display = '';
}

function undoDesign() {
  if (state.designHistory.length < 1) { showToast('Nothing to undo', 'info'); return; }
  const currentIdx = (typeof state.currentHistoryIndex === 'number')
    ? state.currentHistoryIndex
    : state.designHistory.length - 1;
  if (currentIdx > 0) {
    selectHistory(currentIdx - 1);
    showToast('Viewing previous iteration', 'info');
  } else if (currentIdx === 0) {
    selectBaseline();
    showToast('Viewing site baseline', 'info');
  } else {
    showToast('Already at site baseline', 'info');
  }
}

function selectBaseline() {
  state.currentHistoryIndex = -1;
  state.workingBaselineBase64 = null;
  const config = SITE_CONFIGS[state.activeSite];
  if (!config) return;

  const baView = document.getElementById('beforeAfterView');
  if (baView) baView.style.display = 'none';
  const baseView = document.getElementById('baselineView');
  if (baseView) {
    baseView.style.display = 'block';
    const baseImg = document.getElementById('baselineImg');
    if (baseImg) baseImg.src = config.baselineImage;
  }

  initScorePanel();

  const badge = document.getElementById('iterationBadge');
  if (badge) badge.textContent = 'Baseline (Original Site)';

  addChatMessage('ava', `👀 Viewing <strong>Original Site Baseline</strong> (${state.currentScore} pts). Type a prompt below or tap Auto-Design to create a fresh design variation from scratch.`);
  updateHistoryTimeline();

  const undoBtn = document.getElementById('btnUndo');
  if (undoBtn) undoBtn.style.display = 'none';

  if (window.innerWidth <= 900) {
    baseView?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function selectHistory(index) {
  if (index < 0 || index >= state.designHistory.length) return;
  state.currentHistoryIndex = index;
  const entry = state.designHistory[index];
  state.generatedImageBase64 = entry.imageBase64;
  state.workingBaselineBase64 = entry.imageBase64;
  state.sectionScores = [...entry.scores];
  state.currentScore = entry.score;
  state.currentTier = entry.tier;
  state.cumulativePrompts = [...entry.prompts];
  state.iterationCount = entry.iteration;

  const baseView = document.getElementById('baselineView');
  if (baseView) baseView.style.display = 'none';
  const baView = document.getElementById('beforeAfterView');
  if (baView) baView.style.display = 'block';

  displayGeneratedImage(entry.imageBase64);
  updateScoreDisplay(entry.score, entry.scores);

  const badge = document.getElementById('iterationBadge');
  if (badge) {
    badge.textContent = `Iteration ${entry.iteration} of ${state.designHistory.length}`;
  }

  addChatMessage('ava', `👀 Viewing <strong>Iteration ${entry.iteration}</strong> of ${state.designHistory.length} (${entry.score} pts). You can now iterate directly from this version!`);
  updateHistoryTimeline();

  const undoBtn = document.getElementById('btnUndo');
  if (undoBtn) undoBtn.style.display = '';

  if (window.innerWidth <= 900) {
    baView?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// Backward compatibility alias for any existing caller
function restoreHistory(index) {
  selectHistory(index);
}

function updateHistoryTimeline() {
  const versionsBar = document.getElementById('versionsBar');
  const timeline = document.getElementById('historyTimeline');
  if (!timeline) return;
  if (state.designHistory.length < 1) {
    if (versionsBar) versionsBar.style.display = 'none';
    timeline.style.display = 'none';
    return;
  }
  if (versionsBar) versionsBar.style.display = 'block';
  timeline.style.display = 'flex';

  const config = SITE_CONFIGS[state.activeSite] || {};
  const baselineSrc = config.baselineImage || '';
  const isBaselineActive = state.currentHistoryIndex === -1;
  const activeIdx = (typeof state.currentHistoryIndex === 'number' && state.currentHistoryIndex >= 0 && state.currentHistoryIndex < state.designHistory.length)
    ? state.currentHistoryIndex
    : (isBaselineActive ? -1 : state.designHistory.length - 1);

  // Baseline thumbnail
  let html = `
    <div class="history-thumb baseline-thumb ${isBaselineActive ? 'active' : ''}" onclick="selectBaseline()" title="Original Site Baseline (Click to view)">
      <img src="${baselineSrc}" alt="Baseline">
      <span class="history-thumb-score">Base</span>
      <span class="history-thumb-label">BASELINE</span>
    </div>
  `;

  // Iteration thumbnails
  html += state.designHistory.map((h, i) => {
    const isActive = i === activeIdx;
    const src = h.imageBase64.startsWith('data:') ? h.imageBase64 : `data:image/png;base64,${h.imageBase64}`;
    return `
      <div class="history-thumb ${isActive ? 'active' : ''}" onclick="selectHistory(${i})" title="Iteration ${h.iteration} — ${h.score} pts (Click to view & iterate)">
        <img src="${src}" alt="Iter ${h.iteration}">
        <span class="history-thumb-score">${h.score} pts</span>
        <span class="history-thumb-label">#${h.iteration}</span>
      </div>
    `;
  }).join('');

  timeline.innerHTML = html;

  const countEl = document.getElementById('versionsCount');
  if (countEl) countEl.textContent = `${state.designHistory.length} ${state.designHistory.length === 1 ? 'version' : 'versions'}`;

  const statusEl = document.getElementById('versionsBarStatus');
  if (statusEl) {
    if (isBaselineActive) {
      statusEl.textContent = 'Viewing: Original Baseline';
    } else if (activeIdx >= 0 && state.designHistory[activeIdx]) {
      const activeEntry = state.designHistory[activeIdx];
      statusEl.textContent = `Viewing: Version #${activeEntry.iteration} (${activeEntry.score} pts)`;
    }
  }

  _updateIterationContextChip();

  const activeThumb = timeline.querySelector('.history-thumb.active');
  if (activeThumb) {
    activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  } else {
    timeline.scrollLeft = timeline.scrollWidth;
  }
}

function _updateIterationContextChip() {
  const chip = document.getElementById('iterationContextChip');
  const label = document.getElementById('iterContextLabel');
  const btnIterOn = document.getElementById('btnIterateOn');
  const vqiActiveTag = document.getElementById('vqiActiveTag');
  const vqiModeText = document.getElementById('vqiModeText');

  if (state.designHistory.length === 0) {
    if (chip) chip.style.display = 'none';
    if (vqiActiveTag) vqiActiveTag.textContent = 'Baseline photo active';
    if (vqiModeText) vqiModeText.textContent = '🆕 Fresh from Baseline';
    return;
  }
  if (chip) chip.style.display = 'flex';

  const isBaseline = state.currentHistoryIndex === -1;
  const activeEntry = (state.currentHistoryIndex >= 0 && state.designHistory[state.currentHistoryIndex])
    ? state.designHistory[state.currentHistoryIndex]
    : state.designHistory[state.designHistory.length - 1];

  if (!state.iterateMode || isBaseline) {
    if (label) label.innerHTML = `🆕 <strong>Starting Fresh</strong> from original baseline photo`;
    if (btnIterOn) btnIterOn.textContent = `🔄 Build on Version #${activeEntry?.iteration || 1}`;
    if (vqiActiveTag) vqiActiveTag.innerHTML = `Baseline active (Fresh mode)`;
    if (vqiModeText) vqiModeText.innerHTML = `🆕 Switch to Build On`;
  } else {
    if (label) label.innerHTML = `🔄 <strong>Iterating on:</strong> Version #${activeEntry.iteration} (${activeEntry.score} pts)`;
    if (btnIterOn) btnIterOn.textContent = `🔄 Build on Version #${activeEntry.iteration}`;
    if (vqiActiveTag) vqiActiveTag.innerHTML = `Iterating on: <strong>Version #${activeEntry.iteration}</strong> (${activeEntry.score} pts)`;
    if (vqiModeText) vqiModeText.innerHTML = `🔄 Build on #${activeEntry.iteration}`;
  }
}

function toggleIterateMode() {
  setIterateMode(!state.iterateMode);
}

function handleVqiDesign() {
  const input = document.getElementById('vqiInput');
  const val = input ? input.value.trim() : '';
  if (!val) {
    showToast('Please type a design idea to iterate', 'info');
    if (input) input.focus();
    return;
  }
  const promptInput = document.getElementById('promptInput');
  if (promptInput) promptInput.value = val;
  input.value = '';
  handleDesign();
}

function handleVqiChip(chipText) {
  const promptInput = document.getElementById('promptInput');
  if (promptInput) promptInput.value = chipText;
  const vqiInput = document.getElementById('vqiInput');
  if (vqiInput) vqiInput.value = '';
  handleDesign();
}

function scrollWorkspaceTo(target) {
  ['Canvas', 'Prompt', 'Score'].forEach(name => {
    const btn = document.getElementById(`navBtn${name}`);
    if (btn) btn.classList.toggle('active', name.toLowerCase() === target.toLowerCase());
  });

  if (target === 'canvas') {
    const el = (document.getElementById('beforeAfterView')?.style.display !== 'none')
      ? document.getElementById('beforeAfterView')
      : document.getElementById('baselineView');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (target === 'prompt') {
    const el = document.getElementById('promptInput') || document.querySelector('.sheet-col-chat');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const input = document.getElementById('promptInput');
    if (input) setTimeout(() => input.focus(), 300);
  } else if (target === 'score') {
    const el = document.querySelector('.sheet-col-score');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function scrollToVersionsBar() {
  const bar = document.getElementById('versionsBar');
  if (bar && bar.style.display !== 'none') {
    bar.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else {
    scrollWorkspaceTo('canvas');
  }
}

// ========== SEASONAL VIEWS (P1) ==========
const SEASONAL_PROMPTS = {
  spring: 'Transform this exact landscape scene to show early spring: fresh bright green leaves emerging, cherry blossoms and dogwoods in bloom, flowering groundcovers, light rain puddles, soft overcast sky with warm undertones, students in light jackets walking the paths.',
  summer: 'Transform this exact landscape scene to show peak summer: full lush dark green tree canopy providing dense shade, vibrant flowers at maximum bloom, golden hour afternoon sunlight with long warm shadows, students in summer clothes enjoying the space, deep blue sky.',
  fall: 'Transform this exact landscape scene to show autumn/fall: brilliant fall foliage with red maples, golden oaks, orange and burgundy deciduous leaves, some leaves on ground, warm golden afternoon light, students in sweaters and jackets, crisp clear sky.',
  winter: 'Transform this exact landscape scene to show winter: bare deciduous tree branches revealing structure, evergreen trees and conifers prominent, frost on ground and benches, dormant brown perennials, overcast sky, students in winter coats and scarves, gentle ambient light.'
};

async function openSeasonalViews() {
  if (!state.generatedImageBase64) { showToast('Generate a design first', 'warn'); return; }
  state.seasonalImages = {};
  openModal('seasonalModal');
  
  // Reset all cards to loading state
  ['spring', 'summer', 'fall', 'winter'].forEach(season => {
    const card = document.getElementById('season' + season.charAt(0).toUpperCase() + season.slice(1));
    if (!card) return;
    const existingImg = card.querySelector('img.seasonal-result');
    if (existingImg) existingImg.remove();
    const loading = card.querySelector('.seasonal-loading');
    if (loading) loading.style.display = 'flex';
  });

  // Fire all 4 in parallel
  const seasons = Object.entries(SEASONAL_PROMPTS);
  const promises = seasons.map(([season, prompt]) => generateSeasonalImage(season, prompt));
  await Promise.allSettled(promises);
  addChatMessage('ava', '🍂 Seasonal views are ready! Check the modal to see your design across all four seasons.');
}

async function generateSeasonalImage(season, prompt) {
  const DE = window.DESIGN_ENGINE;
  if (!DE?.callGeminiAPI) { showToast('Design engine not loaded', 'error'); return; }
  
  try {
    const result = await DE.callGeminiAPI(prompt, state.generatedImageBase64, null, null);
    if (result?.imageBase64) {
      state.seasonalImages[season] = result.imageBase64;
      const cardId = 'season' + season.charAt(0).toUpperCase() + season.slice(1);
      const card = document.getElementById(cardId);
      if (card) {
        const loading = card.querySelector('.seasonal-loading');
        if (loading) loading.style.display = 'none';
        const img = document.createElement('img');
        img.className = 'seasonal-result';
        img.src = `data:image/png;base64,${result.imageBase64}`;
        img.alt = `${season} view`;
        card.insertBefore(img, card.firstChild);
      }
    }
  } catch (err) {
    console.warn(`Seasonal ${season} failed:`, err);
    const cardId = 'season' + season.charAt(0).toUpperCase() + season.slice(1);
    const card = document.getElementById(cardId);
    if (card) {
      const loading = card.querySelector('.seasonal-loading');
      if (loading) loading.innerHTML = `<span class="material-symbols-outlined" style="font-size:24px;opacity:0.3">error</span>Failed — try again`;
    }
  }
}

function downloadSeasonImg(season) {
  const base64 = state.seasonalImages[season];
  if (!base64) { showToast('Image not generated yet', 'warn'); return; }
  const a = document.createElement('a');
  a.href = `data:image/png;base64,${base64}`;
  const siteName = SITE_CONFIGS[state.activeSite]?.downloadPrefix || 'AVA';
  a.download = `${siteName}-${season}-${new Date().toISOString().slice(0,10)}.png`;
  a.click();
}

async function downloadSeasonalComposite() {
  const seasons = ['spring', 'summer', 'fall', 'winter'];
  const loaded = seasons.filter(s => state.seasonalImages[s]);
  if (loaded.length < 4) { showToast(`Only ${loaded.length}/4 seasons ready`, 'warn'); return; }
  
  showToast('Building 2×2 composite...', 'info');
  const canvas = document.createElement('canvas');
  const size = 512;
  canvas.width = size * 2;
  canvas.height = size * 2;
  const ctx = canvas.getContext('2d');
  
  const labels = { spring: '🌸 SPRING', summer: '☀️ SUMMER', fall: '🍂 FALL', winter: '❄️ WINTER' };
  
  for (let i = 0; i < 4; i++) {
    const season = seasons[i];
    const img = new Image();
    img.src = `data:image/png;base64,${state.seasonalImages[season]}`;
    await new Promise(r => { img.onload = r; img.onerror = r; });
    const x = (i % 2) * size;
    const y = Math.floor(i / 2) * size;
    ctx.drawImage(img, x, y, size, size);
    // Label overlay
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y + size - 32, size, 32);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labels[season], x + size / 2, y + size - 10);
  }
  
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  const siteName = SITE_CONFIGS[state.activeSite]?.downloadPrefix || 'AVA';
  a.download = `${siteName}-Seasonal-Composite-${new Date().toISOString().slice(0,10)}.png`;
  a.click();
  showToast('Composite downloaded!', 'success');
}


// ========== KEEP AN IN-PROGRESS DESIGN (iPhone discards background tabs) ==========
// When the page is hidden (switching apps, locking the phone), the current design is kept in IndexedDB
// for this device only. Opening the same site again within 12 hours offers to bring it back.
function _sessionDB() {
  return new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no indexedDB'));
    const rq = indexedDB.open('ava_session', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}

async function _keepSession() {
  if (!state.activeSite || !state.generatedImageBase64) return;
  try {
    const db = await _sessionDB();
    db.transaction('kv', 'readwrite').objectStore('kv').put({
      siteId: state.activeSite, at: Date.now(),
      image: state.generatedImageBase64, mime: state.generatedImageMimeType || 'image/png',
      prompts: [...(state.cumulativePrompts || [])], iterationCount: state.iterationCount || 1,
      sectionScores: [...(state.sectionScores || [])], score: state.currentScore || 0, tier: state.currentTier || 'none',
      source: state.lastDesignSource || 'typed'
    }, 'last');
  } catch (e) { console.warn('[AVA] Could not keep session:', e.message); }
}

async function _readSession() {
  try {
    const db = await _sessionDB();
    return await new Promise(res => { const r = db.transaction('kv').objectStore('kv').get('last'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
  } catch (e) { return null; }
}

async function _offerSessionRestore(siteId) {
  const s0 = await _readSession();
  if (!s0 || s0.siteId !== siteId || Date.now() - s0.at > 12 * 3600 * 1000 || state.generatedImageBase64) return;
  addChatMessage('ava', `You have an unfinished design from earlier (${s0.prompts.length} step${s0.prompts.length === 1 ? '' : 's'}). <a href="#" onclick="restoreSession();return false;" style="color:#FDB927;font-weight:700">Tap to bring it back</a>.`, false);
}

async function restoreSession() {
  const s0 = await _readSession();
  if (!s0 || s0.siteId !== state.activeSite) { showToast('Nothing to restore', 'info'); return; }
  state.generatedImageBase64 = s0.image;
  state.workingBaselineBase64 = s0.image;           // the next prompt builds on the restored design
  state.generatedImageMimeType = s0.mime;
  state.cumulativePrompts = [...s0.prompts];
  state.sectionScores = [...s0.sectionScores];
  state.currentScore = s0.score; state.currentTier = s0.tier;
  state.lastDesignSource = s0.source;
  state.designHistory = [];
  const cfg = SITE_CONFIGS[state.activeSite];
  try { if (!state.originalBaselineBase64 && cfg) state.originalBaselineBase64 = await imageToBase64(cfg.baselineImage); } catch (e) { /* the before image stays the photo */ }
  const beforeImg = document.getElementById('beforeImg');
  if (beforeImg && state.originalBaselineBase64) beforeImg.src = state.originalBaselineBase64.startsWith('data:') ? state.originalBaselineBase64 : `data:image/png;base64,${state.originalBaselineBase64}`;
  displayGeneratedImage(s0.image);
  pushHistory();
  state.iterationCount = Math.max(state.iterationCount, s0.iterationCount);
  const iterateBar = document.getElementById('iterateBar');
  if (iterateBar) iterateBar.style.display = 'flex';
  if (typeof updateScoreDisplay === 'function') updateScoreDisplay(state.currentScore, state.sectionScores);
  addChatMessage('ava', 'Your design is back. Type your next idea to keep building on it.', false);
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') _keepSession(); });
window.addEventListener('pagehide', _keepSession);
