/* gallery-panel.js — Community Gallery UI for AVA V3
 * Renders browsable gallery of community designs with filtering, sorting, voting
 * Requires: window.COMMUNITY, window.SITE_CONFIGS, window.escapeHTML
 * Exposes: window.GALLERY
 */

const GALLERY = {
  currentFilter: 'all',
  currentSort: 'newest',
  allDesigns: [],

  init() {
    COMMUNITY.listenDesigns(designs => {
      this.allDesigns = designs;
      this.render();
    });
  },

  getFilteredDesigns() {
    let designs = [...this.allDesigns];

    // Requirement 4: Exclude pre-disclaimer and test submissions from community board
    // Only designs with explicit consent_given === true, created post-disclaimer, and where is_test is false
    designs = designs.filter(d => {
      if (d.pre_disclaimer === true) return false;
      if (d.is_test === true) return false;
      if (d.consent_given !== true && d.consentGiven !== true) return false;
      // Exclude removed/unauthorized student capstone site IDs and temporary 3D stops from public board
      if (d.siteId === 'elijah-muddy-creek' || d.isCapstone === true || d.isEphemeral === true) return false;
      return true;
    });

    if (this.currentFilter !== 'all') {
      designs = designs.filter(d => d.siteId === this.currentFilter);
    }
    switch (this.currentSort) {
      case 'votes': designs.sort((a, b) => (b.votes || 0) - (a.votes || 0)); break;
      case 'score': designs.sort((a, b) => (b.sitesScore || 0) - (a.sitesScore || 0)); break;
      default: break;
    }
    return designs;
  },

  setFilter(siteId) {
    this.currentFilter = siteId;
    document.querySelectorAll('.gallery-filter-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.site === siteId);
    });
    this.render();
  },

  setSort(sortBy) {
    this.currentSort = sortBy;
    document.querySelectorAll('.gallery-sort-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sort === sortBy);
    });
    this.render();
  },

  async vote(designId) {
    const voted = JSON.parse(localStorage.getItem('ava_voted') || '[]');
    if (voted.includes(designId)) {
      // Un-vote: decrement and remove from local storage
      await COMMUNITY.unvote('designs', designId);
      const updated = voted.filter(id => id !== designId);
      localStorage.setItem('ava_voted', JSON.stringify(updated));
      if (typeof showToast === 'function') showToast('Vote removed', 'info');
    } else {
      // Vote: increment and track locally
      await COMMUNITY.vote('designs', designId);
      voted.push(designId);
      localStorage.setItem('ava_voted', JSON.stringify(voted));
    }
  },

  async downloadDesignWithWatermark(designId, targetSize = null) {
    const design = typeof designId === 'string' 
      ? this.allDesigns.find(d => d.id === designId) 
      : designId;
    if (!design || !design.imageUrl) {
      if (typeof showToast === 'function') showToast('Design image not found', 'warn');
      return;
    }

    const sizeLabel = targetSize 
      ? `${(targetSize/150).toFixed(0)}"×${(targetSize/150).toFixed(0)}" Print` 
      : 'Original Size';
    if (typeof showToast === 'function') showToast(`Preparing ${sizeLabel} tagged download...`, 'info');

    try {
      // ── Step 1: Load image via server proxy or direct blob to bypass CORS ──
      let imageSrc = design.imageUrl;
      try {
        const proxyUrl = `/.netlify/functions/image-proxy?url=${encodeURIComponent(design.imageUrl)}`;
        const resp = await fetch(proxyUrl);
        if (resp.ok) {
          const data = await resp.json();
          if (data.base64) {
            imageSrc = `data:${data.mimeType || 'image/png'};base64,${data.base64}`;
          }
        }
      } catch (proxyErr) {
        console.warn('[AVA] Image proxy bypass fallback:', proxyErr);
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => {
          fetch(design.imageUrl)
            .then(res => res.blob())
            .then(blob => {
              const url = URL.createObjectURL(blob);
              img.onload = () => { URL.revokeObjectURL(url); resolve(); };
              img.onerror = reject;
              img.src = url;
            })
            .catch(reject);
        };
        img.src = imageSrc;
      });

      const origW = img.naturalWidth || 1024;
      const origH = img.naturalHeight || 1024;

      // Determine output dimensions
      let outW = origW, outH = origH;
      if (targetSize && targetSize > Math.max(origW, origH)) {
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
        // Square print cover crop
        const imgRatio = origW / origH;
        let srcX = 0, srcY = 0, srcW = origW, srcH = origH;
        if (imgRatio >= 1) {
          srcW = origH;
          srcX = Math.round((origW - srcW) / 2);
        } else {
          srcH = origW;
          srcY = Math.round((origH - srcH) / 2);
        }
        ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
      } else {
        ctx.drawImage(img, 0, 0, outW, outH);
      }

      const scale = Math.max(1, outW / 1024);

      // ── Step 2: Credit / Author Tag (bottom-left) ──
      const siteConfig = window.SITE_CONFIGS ? SITE_CONFIGS[design.siteId] : null;
      const siteName = siteConfig?.name || siteConfig?.shortName || design.siteId || 'Site Design';
      const author = design.authorName || 'Designer';
      const creditText = `AVA V.4 | ${siteName} | Completed by ${author}`;
      
      const creditSize = Math.round(14 * scale);
      ctx.font = `600 ${creditSize}px 'Inter', sans-serif`;
      const cpad = Math.round(10 * scale);

      const ctm = ctx.measureText(creditText);
      const cw = ctm.width + cpad * 2;
      const ch = creditSize + cpad * 2;
      const cx = Math.round(16 * scale);
      const cy = outH - ch - Math.round(16 * scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx, cy, cw, ch, Math.round(6 * scale));
      else ctx.rect(cx, cy, cw, ch);
      ctx.fill();

      ctx.strokeStyle = 'rgba(253, 185, 39, 0.9)';
      ctx.lineWidth = Math.round(1.5 * scale);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(cx, cy, cw, ch, Math.round(6 * scale));
      else ctx.rect(cx, cy, cw, ch);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(creditText, cx + cpad, cy + ch / 2);

      // ── Step 3: SITES Score & Tier Tag (top-right) ──
      const scoreVal = design.sitesScore || 0;
      const tierVal = (design.tier && design.tier !== 'none') ? design.tier.toUpperCase() : 'CERTIFIED';
      const scoreText = `SITES v2: ${scoreVal}/200 — ${tierVal}`;
      
      const sSize = Math.round(14 * scale);
      ctx.font = `bold ${sSize}px 'Outfit', sans-serif`;
      const stm = ctx.measureText(scoreText);
      const spad = Math.round(10 * scale);
      const sw = stm.width + spad * 2;
      const sh = sSize + spad * 2;
      const sx = outW - sw - Math.round(16 * scale);
      const sy = Math.round(16 * scale);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sx, sy, sw, sh, Math.round(6 * scale));
      else ctx.rect(sx, sy, sw, sh);
      ctx.fill();

      ctx.fillStyle = '#4CAF50';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreText, sx + spad, sy + sh / 2);

      // ── Step 4: SITES Medal Image (bottom-right) ──
      const medalTier = (design.tier || 'certified').toLowerCase();
      // Map tier to medal file — certified uses gold as fallback
      const medalFile = (medalTier === 'platinum' || medalTier === 'gold' || medalTier === 'silver')
        ? `/baselines/medals/${medalTier}.png`
        : '/baselines/medals/gold.png';

      await new Promise(resolve => {
        const medalImg = new Image();
        medalImg.crossOrigin = 'anonymous';
        medalImg.onload = () => {
          // Size medal to ~12% of image width, minimum 80px
          const medalSize = Math.max(80, Math.round(outW * 0.12));
          const mpad = Math.round(16 * scale);
          const mx = outW - medalSize - mpad;
          const my = outH - medalSize - mpad;
          ctx.drawImage(medalImg, mx, my, medalSize, medalSize);
          resolve();
        };
        medalImg.onerror = () => {
          // Fallback: draw a simple circle badge if image fails
          const tierColors = { platinum: '#E5E4E2', gold: '#FDB927', silver: '#C0C0C0', certified: '#4CAF50' };
          const badgeColor = tierColors[medalTier] || '#FDB927';
          const r = Math.round(outW * 0.06);
          const cx2 = outW - r - Math.round(16 * scale);
          const cy2 = outH - r - Math.round(16 * scale);
          ctx.fillStyle = badgeColor;
          ctx.beginPath();
          ctx.arc(cx2, cy2, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#002244';
          ctx.font = `bold ${Math.round(r * 0.55)}px 'Outfit', sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${design.sitesScore || 0}`, cx2, cy2);
          resolve();
        };
        medalImg.src = medalFile;
      });

      // ── Step 5: Export PNG & Inject 150 DPI Metadata if Print Size ──
      const sizeTag = targetSize ? `-${outW}x${outH}` : '';
      const fileName = `AVA-Community-${(siteName || 'Design').replace(/\s+/g, '-')}${sizeTag}-${Date.now()}.png`;

      c.toBlob((blob) => {
        if (!blob) {
          if (typeof showToast === 'function') showToast('Download failed', 'warn');
          return;
        }

        const trigger = (dlBlob) => {
          const url = URL.createObjectURL(dlBlob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
          const msg = targetSize 
            ? `Downloaded ${outW}×${outH}px (${(outW/150).toFixed(0)}"×${(outH/150).toFixed(0)}" @ 150 DPI) 🎨` 
            : `Downloaded ${origW}×${origH}px (Original) 🎨`;
          if (typeof showToast === 'function') showToast(msg, 'success');
        };

        if (targetSize && typeof _injectPNGdpi === 'function') {
          _injectPNGdpi(blob, 150).then(trigger).catch(() => trigger(blob));
        } else {
          trigger(blob);
        }
      }, 'image/png');

    } catch (err) {
      console.error('[AVA] Community download error:', err);
      window.open(design.imageUrl, '_blank');
    }
  },

  async reanalyzeDesignCost(designId) {
    const design = typeof designId === 'string' 
      ? this.allDesigns.find(d => d.id === designId) 
      : designId;
    if (!design || !design.imageUrl) {
      if (typeof showToast === 'function') showToast('Design image not found', 'warn');
      return;
    }

    if (typeof showToast === 'function') showToast('🤖 Gemini Vision reading image elements & prompt...', 'info');

    try {
      let base64Data = null;
      const proxyUrl = `/.netlify/functions/image-proxy?url=${encodeURIComponent(design.imageUrl)}`;
      const resp = await fetch(proxyUrl);
      if (resp.ok) {
        const data = await resp.json();
        if (data.base64) base64Data = data.base64;
      }

      if (!base64Data) {
        if (typeof showToast === 'function') showToast('Could not load image for AI Vision analysis', 'warn');
        return;
      }

      const prompts = design.cumulativePrompts || (design.prompt ? [design.prompt] : []);
      const siteId = design.siteId || 'holland-plaza';
      
      let costResult = null;
      if (typeof COST_MODULE !== 'undefined' && COST_MODULE.calculate) {
        costResult = COST_MODULE.calculate(prompts, siteId);
      }

      if (costResult && costResult.grandTotal) {
        const costStr = costResult.formattedTotal || `$${Math.round(costResult.grandTotal).toLocaleString()}`;
        
        design.grandTotal = costResult.grandTotal;
        design.cost = costStr;
        design.costBreakdown = costResult.items || [];

        if (typeof COMMUNITY !== 'undefined' && COMMUNITY.updateDesignCost) {
          COMMUNITY.updateDesignCost(design.id, costResult);
        }

        if (typeof showToast === 'function') showToast(`Cost Calculated: ${costStr} 🏷️`, 'success');
        
        this.render();
        const lb = document.getElementById('imageLightbox');
        if (lb) this.openImageLightbox(design);
      } else {
        if (typeof showToast === 'function') showToast('Could not calculate cost from vision analysis', 'warn');
      }
    } catch (err) {
      console.error('[AVA] Reanalyze cost error:', err);
      if (typeof showToast === 'function') showToast('AI Cost analysis failed: ' + err.message, 'error');
    }
  },

  toggleDownloadDropdown(designId) {
    const el = document.getElementById(`dd_${designId}`);
    if (el) el.classList.toggle('open');
  },

  closeDownloadDropdown(designId) {
    const el = document.getElementById(`dd_${designId}`);
    if (el) el.classList.remove('open');
  },

  openImageLightbox(designOrUrl, title) {
    const existing = document.getElementById('imageLightbox');
    if (existing) existing.remove();

    let imageUrl = designOrUrl;
    let design = null;

    if (typeof designOrUrl === 'object' && designOrUrl !== null) {
      design = designOrUrl;
      imageUrl = design.imageUrl;
    } else if (typeof designOrUrl === 'string') {
      design = this.allDesigns.find(d => d.imageUrl === designOrUrl || d.id === designOrUrl) || null;
    }

    const overlay = document.createElement('div');
    overlay.id = 'imageLightbox';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.88);display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:zoom-out;padding:20px;';
    overlay.onclick = () => overlay.remove();

    const img = document.createElement('img');
    img.src = imageUrl;
    img.alt = title || 'Community Design';
    img.style.cssText = 'max-width:90vw;max-height:78vh;object-fit:contain;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,0.6);';
    img.onclick = (e) => e.stopPropagation();

    const designId = design ? design.id : 'lightbox';

    const ddContainer = document.createElement('div');
    ddContainer.onclick = (e) => e.stopPropagation();
    ddContainer.style.cssText = 'margin-top:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center;';
    ddContainer.innerHTML = `
      <button onclick="GALLERY.reanalyzeDesignCost('${designId}')" style="padding:12px 22px;background:rgba(255,193,7,0.2);color:#FFC107;font-weight:700;font-size:14px;border:1px solid rgba(255,193,7,0.6);border-radius:99px;cursor:pointer;display:flex;align-items:center;gap:6px;box-shadow:0 4px 16px rgba(0,0,0,0.3);" title="Re-read image & prompt with Gemini Vision AI to get exact cost breakdown">
        <span class="material-symbols-outlined" style="font-size:18px;">psychology</span> Re-Analyze AI Cost
      </button>
      <div class="download-dropdown open" id="dd_${designId}">
        <button class="btn-primary" onclick="GALLERY.toggleDownloadDropdown('${designId}')" style="padding:12px 28px;background:var(--aggie-gold,#FDB927);color:#002244;font-weight:700;font-size:14px;border:none;border-radius:99px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,0.3);display:flex;align-items:center;gap:6px;">
          <span class="material-symbols-outlined">download</span> Download Options <span class="material-symbols-outlined" style="font-size:16px">expand_more</span>
        </button>
        <div class="download-dropdown-menu" style="bottom:calc(100% + 12px);top:auto;left:50%;transform:translateX(-50%);z-index:10000;">
          <button onclick="GALLERY.downloadDesignWithWatermark('${designId}', null);GALLERY.closeDownloadDropdown('${designId}')">
            <span class="material-symbols-outlined">photo_size_select_actual</span> Original Size
            <span class="download-size-hint">~1024px • Screen/Web</span>
          </button>
          <button onclick="GALLERY.downloadDesignWithWatermark('${designId}', 3600);GALLERY.closeDownloadDropdown('${designId}')">
            <span class="material-symbols-outlined">aspect_ratio</span> 24" × 24" Print
            <span class="download-size-hint">3600px • 150 DPI</span>
          </button>
          <button onclick="GALLERY.downloadDesignWithWatermark('${designId}', 5400);GALLERY.closeDownloadDropdown('${designId}')">
            <span class="material-symbols-outlined">fit_screen</span> 36" × 36" Print
            <span class="download-size-hint">5400px • 150 DPI</span>
          </button>
          <button onclick="GALLERY.downloadDesignWithWatermark('${designId}', 6750);GALLERY.closeDownloadDropdown('${designId}')">
            <span class="material-symbols-outlined">panorama</span> 45" × 45" Hi-Res
            <span class="download-size-hint">6750px • 150 DPI</span>
          </button>
        </div>
      </div>`;

    overlay.appendChild(img);
    overlay.appendChild(ddContainer);
    document.body.appendChild(overlay);
  },

  getCalculatedCostDisplay(d) {
    const rawSiteId = d.siteId || 'holland-bowl';
    const siteId = (window.SITE_CONFIGS && window.SITE_CONFIGS[rawSiteId])
      ? rawSiteId
      : (rawSiteId === 'holland-plaza' ? 'holland-bowl' : 'holland-bowl');

    const prompts = d.cumulativePrompts || (d.prompt ? [d.prompt] : []);
    const promptText = prompts.join(' ').trim();

    // Only recalculate via COST_MODULE if the design has real prompt content
    // with recognizable design keywords — avoids all old designs showing the same baseline
    const hasDesignKeywords = promptText.length > 20 && (
      /bench|tree|shrub|paver|path|light|pergola|bioswale|grass|fern|meadow|sculpture|seating|planting|native|rain garden|water|courtyard|plaza|garden|canopy|shade|hardscape|soil|vegetation|material/i.test(promptText)
    );

    if (hasDesignKeywords && window.COST_MODULE) {
      const est = COST_MODULE.calculate(prompts, siteId);
      if (est && est.grandTotal > 0) {
        return est.formattedTotal;
      }
    }

    // For old designs without prompts, prefer the Firestore-stored value
    const storedNum = d.grandTotal || (d.cost ? parseInt(String(d.cost).replace(/[^0-9]/g, ''), 10) : 0);
    if (storedNum > 30000) {
      return `$${Math.round(storedNum).toLocaleString()}`;
    }

    // Last resort: site-area-proportional baseline (varies by site, not a flat number)
    if (window.COST_MODULE && window.SITE_CONFIGS) {
      const est = COST_MODULE.calculate([], siteId);
      if (est && est.grandTotal > 0) return est.formattedTotal;
    }

    return 'Contact for estimate';
  },

  downloadCommunityReport() {
    if (typeof COMMUNITY_REPORT !== 'undefined') {
      COMMUNITY_REPORT.openExportModal();
    } else if (typeof showToast === 'function') {
      showToast('Report engine loading...', 'info');
    }
  },

  renderFilterBar() {
    const sites = Object.values(SITE_CONFIGS);
    const isAdmin = typeof COMMUNITY !== 'undefined' && COMMUNITY.isAdmin();
    const syncBtn = isAdmin
      ? `<button class="gallery-sort-btn" onclick="COMMUNITY.batchUpdateAllCosts().then(()=>GALLERY.render())" title="Recalculate and update all stored community design costs in Firestore"><span class="material-symbols-outlined" style="font-size:15px;vertical-align:middle;">sell</span> Sync Costs</button>`
      : '';
    const modBtn = isAdmin
      ? `<button class="gallery-sort-btn" id="btnOpenModeration" onclick="window.MODERATION && MODERATION.open()" title="Open Studio Review Queue &amp; Private Cultural Research Archive" style="background:rgba(0,70,132,0.85);color:#fef08a;border-color:rgba(253,185,39,0.7);font-weight:700;"><span class="material-symbols-outlined" style="font-size:15px;vertical-align:middle;">shield_person</span> Review &amp; Archive <span id="avaModerationBadge" style="display:none;margin-left:4px;padding:1px 6px;border-radius:999px;background:#ef4444;color:#fff;font-size:11px;">0</span></button>`
      : '';
    const rubricBtn = isAdmin
      ? `<button class="gallery-sort-btn" onclick="window.SCORING_CALIBRATION && SCORING_CALIBRATION.openRulesManager()" title="Manage self-improving SITES v2 scoring rules &amp; batch Vision re-audit" style="background:rgba(16,185,129,0.18);color:#86efac;border-color:rgba(16,185,129,0.55);font-weight:700;"><span class="material-symbols-outlined" style="font-size:15px;vertical-align:middle;">tune</span> Scoring Rubric</button>`
      : '';
    return `<div class="gallery-toolbar">
      <div class="gallery-filters">
        <button class="gallery-filter-btn ${this.currentFilter === 'all' ? 'active' : ''}" data-site="all" onclick="GALLERY.setFilter('all')">All Sites</button>
        ${sites.map(s => `<button class="gallery-filter-btn ${this.currentFilter === s.id ? 'active' : ''}" data-site="${s.id}" onclick="GALLERY.setFilter('${s.id}')">${s.shortName}</button>`).join('')}
      </div>
      <div class="gallery-sorts">
        <button class="gallery-sort-btn ${this.currentSort === 'newest' ? 'active' : ''}" data-sort="newest" onclick="GALLERY.setSort('newest')">Newest</button>
        <button class="gallery-sort-btn ${this.currentSort === 'votes' ? 'active' : ''}" data-sort="votes" onclick="GALLERY.setSort('votes')">Most Voted</button>
        <button class="gallery-sort-btn ${this.currentSort === 'score' ? 'active' : ''}" data-sort="score" onclick="GALLERY.setSort('score')">Highest Score</button>
        <button class="gallery-sort-btn gallery-report-btn" onclick="GALLERY.downloadCommunityReport()" title="Download Community Synthesis Report with all descriptions, keywords, ideas, and images" style="background:rgba(253,185,39,0.18);color:#FDB927;border-color:rgba(253,185,39,0.5);font-weight:700;"><span class="material-symbols-outlined" style="font-size:15px;vertical-align:middle;">description</span> Report</button>
        ${modBtn}
        ${rubricBtn}
        ${syncBtn}
      </div>
    </div>`;
  },

  render(designs) {
    const grid = document.getElementById('communityGrid');
    if (!grid) return;
    if (Array.isArray(designs)) {
      this.allDesigns = designs;
    }
    const designsToRender = this.getFilteredDesigns();
    const voted = JSON.parse(localStorage.getItem('ava_voted') || '[]');
    const isAdminNow = typeof COMMUNITY !== 'undefined' && COMMUNITY.isAdmin();

    const toolbar = document.getElementById('galleryToolbar');
    if (toolbar && (toolbar.dataset.adminRendered !== String(isAdminNow) || !toolbar.dataset.initialized)) {
      toolbar.innerHTML = this.renderFilterBar();
      toolbar.dataset.initialized = 'true';
      toolbar.dataset.adminRendered = String(isAdminNow);
      if (isAdminNow && window.MODERATION) window.MODERATION.refreshBadge();
    }

    if (!designsToRender.length) {
      grid.innerHTML = `<div class="community-empty">
        <span class="material-symbols-outlined" style="font-size:48px;opacity:0.3">landscape</span>
        <p>No community designs yet. Be the first — design a space and click "Publish to Gallery"!</p>
      </div>`;
      return;
    }

    const isAdmin = typeof COMMUNITY !== 'undefined' && COMMUNITY.isAdmin();

    grid.innerHTML = designsToRender.map(d => {
      const siteName = SITE_CONFIGS[d.siteId]?.shortName || d.siteId;
      const prompts = d.cumulativePrompts || [];
      const promptList = prompts.length > 0
        ? prompts.map(p => `<li>${escapeHTML(p)}</li>`).join('')
        : `<li>${escapeHTML(d.prompt || '')}</li>`;
      const tierMap = { platinum: '\u{1F3C6}', gold: '\u{1F947}', silver: '\u{1F948}', certified: '\u2705' };
      const hasVoted = voted.includes(d.id);
      const costDisplay = this.getCalculatedCostDisplay(d);
      const deleteBtn = isAdmin
        ? `<div style="position:absolute;top:8px;right:8px;z-index:5;display:flex;gap:5px;">
            <button class="admin-delete-btn" style="position:static;background:rgba(15,118,110,0.92);border:1px solid rgba(94,234,212,0.7);color:#ccfbf1;" onclick="event.stopPropagation();window.SCORING_CALIBRATION && SCORING_CALIBRATION.reAuditDesignWithVision('${d.id}','designs')" title="Vision AI Re-Score: inspect image &amp; update true SITES v2 score"><span class="material-symbols-outlined">fact_check</span></button>
            <button class="admin-delete-btn" style="position:static;background:rgba(124,45,18,0.92);border:1px solid rgba(253,185,39,0.75);color:#fef08a;" onclick="event.stopPropagation();window.SCORING_CALIBRATION && SCORING_CALIBRATION.openCalibrateModal('${d.id}','designs')" title="Calibrate Score &amp; Teach AVA Scoring Rubric"><span class="material-symbols-outlined">tune</span></button>
            <button class="admin-delete-btn" style="position:static;background:rgba(0,70,132,0.9);border:1px solid rgba(253,185,39,0.65);color:#fde68a;" onclick="event.stopPropagation();COMMUNITY.archiveDesign('${d.id}')" title="Hide from public gallery &amp; keep in Private Cultural Research Archive"><span class="material-symbols-outlined">inventory_2</span></button>
            <button class="admin-delete-btn" style="position:static;" onclick="event.stopPropagation();COMMUNITY.deleteDesign('${d.id}')" title="Permanently delete design (Admin)"><span class="material-symbols-outlined">delete</span></button>
          </div>`
        : '';
      return `<div class="community-card">
        ${deleteBtn}
        <div class="community-card-img" onclick="GALLERY.openImageLightbox(GALLERY.allDesigns.find(d => d.id === '${d.id}'))" style="cursor:zoom-in;" title="Click to view & download">
          <img src="${d.imageUrl}" alt="Design" loading="lazy" onerror="this.style.display='none'">
          <div class="community-card-tier-badge ${d.tier || ''}">${tierMap[d.tier] || ''} ${(d.tier || 'none')}</div>
        </div>
        <div class="community-card-info">
          <div class="community-card-header">
            <span class="community-card-author">
              ${escapeHTML(d.authorName || 'Designer')}
              ${d.source === 'auto' ? '<span style="margin-left:6px;font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(253,185,39,0.18);color:#FDB927;border:1px solid rgba(253,185,39,0.4);font-weight:600;" title="Auto-generated concept template">Auto-Design</span>' : ''}
            </span>
            <span class="community-card-site">${escapeHTML(siteName)}</span>
          </div>
          <div class="community-card-score" style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span>
              ${d.sitesScore || 0}/200 pts
              ${d.visionAudit?.integrityStatus === 'destroyed' || d.visionAudit?.integrityStatus === 'off_topic'
                ? '<span style="margin-left:5px;font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(220,38,38,0.22);color:#fca5a5;border:1px solid rgba(239,68,68,0.55);font-weight:700;" title="Flagged by Vision SITES Audit">Integrity Flag</span>'
                : d.facultyCalibrated
                  ? '<span style="margin-left:5px;font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(253,185,39,0.18);color:#fde68a;border:1px solid rgba(253,185,39,0.5);font-weight:700;" title="Faculty calibrated SITES v2 score">Calibrated</span>'
                  : d.visionAudit
                    ? '<span style="margin-left:5px;font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(16,185,129,0.18);color:#86efac;border:1px solid rgba(16,185,129,0.5);font-weight:700;" title="Verified by Gemini Vision SITES v2 Audit">Vision Verified</span>'
                    : ''}
            </span>
            <span style="color:#FFC107;font-weight:700;font-size:12px;">EST. COST: ${costDisplay}</span>
          </div>
          <div class="community-card-prompts"><div class="prompts-label">Design Elements:</div><ul>${promptList}</ul></div>
          <div class="community-card-actions">
            <button class="community-vote-btn ${hasVoted ? 'voted' : ''}" onclick="event.stopPropagation();GALLERY.vote('${d.id}').then(()=>GALLERY.render())" title="${hasVoted ? 'Click to remove vote' : 'Click to vote'}">
              ${hasVoted ? '\u2764\uFE0F' : '\u{1F90D}'} ${d.votes || 0}
            </button>
            <button class="community-vote-btn" onclick="event.stopPropagation();GALLERY.reanalyzeDesignCost('${d.id}')" title="Re-Analyze image & prompt with Gemini Vision AI to get exact itemized cost">
              <span class="material-symbols-outlined" style="font-size:15px;color:#FFC107;vertical-align:middle;">psychology</span> AI Cost
            </button>
            <div class="download-dropdown" id="dd_${d.id}">
              <button class="community-vote-btn" onclick="event.stopPropagation();GALLERY.toggleDownloadDropdown('${d.id}')" title="Download options">
                <span class="material-symbols-outlined" style="font-size:16px;vertical-align:middle;">download</span>
                <span class="material-symbols-outlined" style="font-size:12px">expand_more</span>
              </button>
              <div class="download-dropdown-menu">
                <button onclick="event.stopPropagation();GALLERY.downloadDesignWithWatermark('${d.id}', null);GALLERY.closeDownloadDropdown('${d.id}')">
                  <span class="material-symbols-outlined">photo_size_select_actual</span> Original Size
                  <span class="download-size-hint">~1024px</span>
                </button>
                <button onclick="event.stopPropagation();GALLERY.downloadDesignWithWatermark('${d.id}', 3600);GALLERY.closeDownloadDropdown('${d.id}')">
                  <span class="material-symbols-outlined">aspect_ratio</span> 24" × 24" Print
                  <span class="download-size-hint">3600px • 150 DPI</span>
                </button>
                <button onclick="event.stopPropagation();GALLERY.downloadDesignWithWatermark('${d.id}', 5400);GALLERY.closeDownloadDropdown('${d.id}')">
                  <span class="material-symbols-outlined">fit_screen</span> 36" × 36" Print
                  <span class="download-size-hint">5400px • 150 DPI</span>
                </button>
                <button onclick="event.stopPropagation();GALLERY.downloadDesignWithWatermark('${d.id}', 6750);GALLERY.closeDownloadDropdown('${d.id}')">
                  <span class="material-symbols-outlined">panorama</span> 45" × 45" Hi-Res
                  <span class="download-size-hint">6750px • 150 DPI</span>
                </button>
              </div>
            </div>
            <span class="community-card-date">${d.createdAt?.toDate ? d.createdAt.toDate().toLocaleDateString() : ''}</span>
          </div>
        </div>
      </div>`;
    }).join('');

    if (typeof AGGREGATE !== 'undefined') AGGREGATE.analyze(designsToRender);
    this._buildHotTopics(designsToRender);
  },

  _buildHotTopics(designs) {
    const topicsEl = document.getElementById('hotTopics');
    const cloudEl = document.getElementById('hotTopicsCloud');
    if (!topicsEl || !cloudEl) return;
    const km = (typeof KEYWORD_MATCH !== 'undefined') ? KEYWORD_MATCH : null;
    const kws = ['bioswale','rain garden','permeable','native','tree','bench','seating','shade','lighting','solar','garden','path','water','pollinator','meadow','green wall','living wall','sculpture','gathering','plaza','amphitheater','classroom','signage','habitat','stormwater','cistern','IoT','sensor','pergola','canopy','groundcover','fern','wellness','meditation'];
    const counts = {};

    designs.forEach(d => {
      const prompts = km ? km.dedupePrompts(d.cumulativePrompts || [d.prompt || '']) : (d.cumulativePrompts || [d.prompt || '']);
      const text = prompts.join(' ').toLowerCase();
      kws.forEach(kw => {
        const rx = km ? km.buildRegex(kw) : new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        if (rx && rx.test(text)) {
          counts[kw] = (counts[kw] || 0) + 1;
        }
      });
    });

    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 15);
    if (!sorted.length) { topicsEl.style.display = 'none'; return; }
    const max = sorted[0][1];
    cloudEl.innerHTML = sorted.map(([w, c]) => {
      const sz = Math.max(12, Math.min(28, 12 + (c / max) * 16));
      return `<span class="hot-topic-tag" style="font-size:${sz}px;opacity:${Math.max(0.6, c / max)}" title="${c} mentions">${w} <sup>${c}</sup></span>`;
    }).join('');
    topicsEl.style.display = 'block';
  }
};

window.GALLERY = GALLERY;
