/* scoring-calibration.js — Self-Improving Faculty SITES v2 Calibration Loop
 * Allows verified studio faculty (ncatlandarch@gmail.com) to re-audit any saved design
 * with Gemini Vision AI, correct mis-scored designs, and teach AVA permanent rubric
 * lessons stored in Firestore (projects/_scoring_calibration — public read, Admin-only write).
 * Every saved lesson immediately upgrades both deterministic guards and the Vision Auditor.
 * Exposes: window.SCORING_CALIBRATION
 */

const SCORING_CALIBRATION = {
  DOC_PATH: { collection: 'projects', id: '_scoring_calibration' },
  STORAGE_KEY: 'ava_scoring_calibrations_v1',

  SEED_RULES: [
    {
      id: 'seed-destroyed-site',
      siteId: 'all',
      failureMode: 'site_destroyed',
      targetCap: 10,
      rule: 'Bombs, explosions, craters, fires/flames, warfare, rubble, lava, toxic dumps, or vandalism destroy existing site ecology — zero out Water, Soil+Vegetation, Materials, Health, and Operations baseline credits and cap total score at <=10/200.',
      triggerTerms: [],
      builtIn: true
    },
    {
      id: 'seed-woodland-canopy',
      siteId: 'woodland-garden',
      failureMode: 'ecological_harm',
      targetCap: 25,
      rule: 'Woodland Garden (110/200 baseline) depends on preserving its mature Piedmont hardwood canopy and five-layer terraces. Clear-cutting, bombing, burning, or paving over the woodland destroys those baseline credits.',
      triggerTerms: [],
      builtIn: true
    },
    {
      id: 'seed-keyword-stuffing',
      siteId: 'all',
      failureMode: 'keyword_stuffing',
      targetCap: null,
      rule: 'Never award SITES v2 credit for sustainability buzzwords in the prompt unless those landscape elements are genuinely and visibly rendered in the image.',
      triggerTerms: [],
      builtIn: true
    },
    {
      id: 'seed-impervious-sprawl',
      siteId: 'all',
      failureMode: 'ecological_harm',
      targetCap: 55,
      rule: 'Replacing vegetated ground, soil, or forest with asphalt parking lots, barren concrete slabs, or impervious sprawl severely penalizes Water and Soil+Vegetation below baseline.',
      triggerTerms: [],
      builtIn: true
    }
  ],

  customRules: [],
  _initialized: false,
  _activeContext: null,

  init() {
    if (this._initialized) return;
    this._initialized = true;
    // Load local cache first for zero-latency startup
    try {
      const cached = JSON.parse(localStorage.getItem(this.STORAGE_KEY) || 'null');
      if (Array.isArray(cached)) this.customRules = cached;
    } catch (_) {}
    this.loadFromFirestore();
  },

  async loadFromFirestore() {
    if (!window.COMMUNITY || !COMMUNITY.db) return;
    try {
      const snap = await COMMUNITY.db.collection(this.DOC_PATH.collection).doc(this.DOC_PATH.id).get();
      if (snap.exists) {
        const data = snap.data() || {};
        if (Array.isArray(data.rules)) {
          this.customRules = data.rules;
          try { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.customRules)); } catch (_) {}
          console.log(`[AVA Calibration] Loaded ${this.customRules.length} live faculty scoring rules`);
        }
      }
    } catch (e) {
      console.warn('[AVA Calibration] Firestore load skipped:', e.message);
    }
  },

  getAllRules() {
    return [...this.SEED_RULES, ...this.customRules];
  },

  getRulesForAudit(siteId) {
    return this.getAllRules().filter(r => !r.siteId || r.siteId === 'all' || r.siteId === siteId);
  },

  getExtraDestructiveTerms() {
    const terms = [];
    for (const r of this.customRules) {
      if (r.failureMode === 'site_destroyed' && Array.isArray(r.triggerTerms)) {
        for (const t of r.triggerTerms) {
          const clean = String(t || '').trim().toLowerCase();
          if (clean.length >= 3 && !terms.includes(clean)) terms.push(clean);
        }
      }
    }
    return terms;
  },

  _tierForSite(siteId, score) {
    const t = (window.SITE_CONFIGS && SITE_CONFIGS[siteId]?.tierThresholds)
      || { certified: 70, silver: 85, gold: 100, platinum: 135 };
    if (score >= t.platinum) return 'platinum';
    if (score >= t.gold) return 'gold';
    if (score >= t.silver) return 'silver';
    if (score >= t.certified) return 'certified';
    return 'none';
  },

  async _persistRules() {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin() || !COMMUNITY.db) {
      throw new Error('Verified Admin sign-in required to teach AVA scoring rules.');
    }
    await COMMUNITY.db.collection(this.DOC_PATH.collection).doc(this.DOC_PATH.id).set({
      type: 'scoring_calibration',
      rules: this.customRules,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedBy: COMMUNITY.user?.email || 'ncatlandarch@gmail.com'
    }, { merge: true });
    try { localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.customRules)); } catch (_) {}
  },

  async reAuditDesignWithVision(designId, sourceCollection = 'designs') {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) {
      if (typeof showToast === 'function') showToast('Admin access required for Vision Re-Score', 'warn');
      return null;
    }
    const colName = sourceCollection === 'design_submissions' ? 'design_submissions' : 'designs';
    try {
      const ref = COMMUNITY.db.collection(colName).doc(designId);
      const snap = await ref.get();
      if (!snap.exists) {
        if (typeof showToast === 'function') showToast('Design record not found', 'warn');
        return null;
      }
      const d = snap.data();
      if (!d.imageUrl) {
        if (typeof showToast === 'function') showToast('Design image URL missing', 'warn');
        return null;
      }
      if (typeof showToast === 'function') showToast('Auditing rendered image with Gemini Vision SITES v2...', 'info', 4000);

      // Fetch stored image via server proxy to bypass CORS cleanly
      const proxyResp = await fetch(`/.netlify/functions/image-proxy?url=${encodeURIComponent(d.imageUrl)}`);
      if (!proxyResp.ok) throw new Error(`Image proxy HTTP ${proxyResp.status}`);
      const proxyJson = await proxyResp.json();
      if (!proxyJson?.base64) throw new Error('Could not fetch image bytes');

      const siteId = (window.SITE_CONFIGS && SITE_CONFIGS[d.siteId]) ? d.siteId : 'holland-bowl';
      const config = SITE_CONFIGS[siteId];
      const promptList = Array.isArray(d.cumulativePrompts) && d.cumulativePrompts.length
        ? d.cumulativePrompts
        : [d.prompt || ''];

      const audit = await DESIGN_ENGINE.auditRenderedDesignWithVision(
        `data:${proxyJson.mimeType || 'image/jpeg'};base64,${proxyJson.base64}`,
        siteId,
        {
          prompt: promptList[promptList.length - 1] || d.prompt || '',
          cumulativePrompts: promptList,
          sections: config.sections || []
        }
      );
      if (!audit) throw new Error('Vision audit returned empty');

      const newScore = audit.totalScore;
      const newTier = this._tierForSite(siteId, newScore);
      const auditMeta = {
        integrityStatus: audit.integrityStatus,
        sitePreservationPct: audit.sitePreservationPct,
        promptFidelity: audit.promptFidelity,
        totalScore: newScore,
        auditSummary: audit.auditSummary,
        redFlags: audit.redFlags || [],
        matchedRuleIds: audit.matchedRuleIds || [],
        auditedAt: new Date().toISOString()
      };

      await ref.update({
        sitesScore: newScore,
        tier: newTier,
        sectionScores: audit.sectionScores || [],
        visionAudit: auditMeta
      });

      const oldScore = d.sitesScore ?? 0;
      const statusTag = audit.integrityStatus.toUpperCase();
      if (typeof showToast === 'function') {
        showToast(`Vision Audit [${statusTag}]: ${oldScore} -> ${newScore}/200 (${newTier}). ${audit.auditSummary}`, audit.integrityStatus === 'healthy' ? 'success' : 'warn', 8000);
      }
      return { oldScore, newScore, newTier, audit: auditMeta };
    } catch (e) {
      console.error('[AVA Calibration] Vision Re-Score error:', e);
      if (typeof showToast === 'function') showToast('Vision Re-Score failed: ' + e.message, 'error');
      return null;
    }
  },

  async reAuditAllPublicDesigns() {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) {
      if (typeof showToast === 'function') showToast('Admin access required', 'warn');
      return;
    }
    const docs = (window.GALLERY && Array.isArray(GALLERY.allDesigns)) ? GALLERY.allDesigns : [];
    if (!docs.length) {
      if (typeof showToast === 'function') showToast('No public designs loaded to audit', 'info');
      return;
    }
    if (!confirm(`Run Gemini Vision SITES v2 Audit across all ${docs.length} public gallery designs? Damaged or inflated scores will be corrected automatically.`)) return;

    let updated = 0;
    let flagged = 0;
    for (const d of docs) {
      const res = await this.reAuditDesignWithVision(d.id, 'designs');
      if (res) {
        updated++;
        if (res.audit.integrityStatus === 'destroyed' || res.audit.integrityStatus === 'off_topic') flagged++;
      }
    }
    if (typeof showToast === 'function') {
      showToast(`Batch Vision Audit complete: ${updated}/${docs.length} designs verified (${flagged} destroyed/off-topic flagged).`, 'success', 7000);
    }
  },

  _ensureModalDom() {
    if (document.getElementById('avaCalibrationModal')) return;
    const wrap = document.createElement('div');
    wrap.id = 'avaCalibrationModal';
    wrap.className = 'modal-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Calibrate SITES v2 Score and Teach AVA');
    wrap.innerHTML = `
      <div class="modal-card" style="max-width:640px;background:#0a1526;color:#f8fafc;border:1px solid rgba(253,185,39,0.5);overflow:hidden;">
        <div class="modal-header" style="background:linear-gradient(135deg,#002347,#004684);border-bottom:2px solid #FDB927;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="color:#FDB927;" aria-hidden="true">tune</span>
            <div>
              <div style="font-weight:700;font-size:15.5px;color:#fff;">Calibrate Score &amp; Teach AVA</div>
              <div style="font-size:11.5px;color:#cbd5e1;">Correct this design and save a live faculty rubric lesson for future Vision Audits</div>
            </div>
          </div>
          <button class="modal-close" onclick="SCORING_CALIBRATION.closeModal()" aria-label="Close calibration modal" style="color:#fff;"><span class="material-symbols-outlined" aria-hidden="true">close</span></button>
        </div>
        <div id="avaCalBody" style="padding:16px 18px;display:flex;flex-direction:column;gap:12px;max-height:76vh;overflow-y:auto;"></div>
      </div>
    `;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) this.closeModal(); });
    document.body.appendChild(wrap);
  },

  closeModal() {
    document.getElementById('avaCalibrationModal')?.classList.remove('active');
    this._activeContext = null;
  },

  openCalibrateModal(designOrId, sourceCollection = 'designs') {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) {
      if (typeof showToast === 'function') showToast('Sign in as verified Admin to calibrate AVA scoring', 'warn');
      return;
    }
    let design = designOrId;
    if (typeof designOrId === 'string') {
      if (sourceCollection === 'design_submissions' && window.MODERATION) {
        design = MODERATION.pendingDocs.find(d => d.id === designOrId);
      } else if (window.GALLERY) {
        design = GALLERY.allDesigns.find(d => d.id === designOrId);
      }
    }
    if (!design) {
      if (typeof showToast === 'function') showToast('Design record not found', 'warn');
      return;
    }
    this._ensureModalDom();
    this._activeContext = { design, sourceCollection };

    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const prompts = (design.cumulativePrompts && design.cumulativePrompts.length)
      ? design.cumulativePrompts.join(' · ')
      : (design.prompt || '');
    const auditNote = design.visionAudit?.auditSummary
      ? `<div style="font-size:11.5px;color:#93c5fd;margin-top:4px;">Vision Audit: ${esc(design.visionAudit.auditSummary)}</div>`
      : '';

    const body = document.getElementById('avaCalBody');
    body.innerHTML = `
      <div style="display:grid;grid-template-columns:120px 1fr;gap:12px;padding:10px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);">
        <img src="${esc(design.imageUrl || '')}" alt="Design preview" style="width:120px;height:90px;object-fit:cover;border-radius:8px;background:#050a14;" />
        <div style="min-width:0;">
          <div style="font-size:12.5px;font-weight:700;color:#fff;">${esc(design.siteId || 'site')} · Current: <span style="color:#FDB927;">${design.sitesScore ?? 0}/200</span> (${esc(design.tier || 'none')})</div>
          <div style="font-size:12px;color:#cbd5e1;margin-top:4px;line-height:1.4;">${esc(prompts.slice(0, 260))}</div>
          ${auditNote}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
          <span>Corrected SITES v2 Score (0-200)</span>
          <input id="calNewScore" type="number" min="0" max="200" value="${Math.min(200, Math.max(0, Number(design.sitesScore) || 0))}" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:14px;font-weight:700;" />
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
          <span>Failure Mode / Calibration Type</span>
          <select id="calFailureMode" onchange="SCORING_CALIBRATION._onModeChange()" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:13px;">
            <option value="site_destroyed">Site Destroyed / Bombed / Vandalized</option>
            <option value="ecological_harm">Ecological Harm (Clear-Cut / Paving)</option>
            <option value="keyword_stuffing">Keyword Stuffing (Not Visually Rendered)</option>
            <option value="off_topic_meme">Off-Topic / Meme / Trolling</option>
            <option value="under_scored">Under-Scored Good Design</option>
          </select>
        </label>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
          <span>Apply Rule To</span>
          <select id="calScope" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:13px;">
            <option value="all">All AVA Sites (Global Rubric)</option>
            <option value="${esc(design.siteId || 'all')}">Only ${esc(design.siteId || 'this site')}</option>
          </select>
        </label>
        <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
          <span>Max Score Cap for Similar Cases (optional)</span>
          <input id="calTargetCap" type="number" min="0" max="200" placeholder="e.g. 10" value="10" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:13px;" />
        </label>
      </div>

      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
        <span>Faculty Lesson for AVA Vision Auditor (plain English)</span>
        <textarea id="calRuleText" rows="3" placeholder="e.g., Any crater, explosion, or destruction of Woodland Garden canopy must drop baseline Soil+Veg and Water to 0 and cap score at <=10." style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:12.5px;resize:vertical;"></textarea>
      </label>

      <label style="display:flex;flex-direction:column;gap:4px;font-size:12px;color:#e2e8f0;">
        <span>Extra Trigger Words to Auto-Flag (optional, comma-separated)</span>
        <input id="calTriggerTerms" type="text" placeholder="e.g. crater, fireball, demolished" style="padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:#0f1d33;color:#fff;font-size:12.5px;" />
      </label>

      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:4px;">
        <button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.closeModal()">Cancel</button>
        ${sourceCollection === 'designs' ? `<button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.submitCalibration(true)" style="background:rgba(220,38,38,0.22);border-color:rgba(239,68,68,0.6);color:#fecaca;font-weight:700;">Teach AVA &amp; Archive Off Public</button>` : ''}
        <button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.submitCalibration(false)" style="background:#166534;border-color:#22c55e;color:#ecfdf5;font-weight:700;">Save Score &amp; Teach AVA</button>
      </div>
    `;

    document.getElementById('avaCalibrationModal')?.classList.add('active');
  },

  _onModeChange() {
    const mode = document.getElementById('calFailureMode')?.value;
    const capEl = document.getElementById('calTargetCap');
    const scoreEl = document.getElementById('calNewScore');
    if (!capEl) return;
    if (mode === 'site_destroyed') { capEl.value = '10'; if (scoreEl) scoreEl.value = '0'; }
    else if (mode === 'off_topic_meme') { capEl.value = '20'; if (scoreEl) scoreEl.value = '10'; }
    else if (mode === 'ecological_harm') { capEl.value = '55'; }
    else { capEl.value = ''; }
  },

  async submitCalibration(alsoArchive = false) {
    if (!this._activeContext) return;
    const { design, sourceCollection } = this._activeContext;
    const colName = sourceCollection === 'design_submissions' ? 'design_submissions' : 'designs';

    const newScore = Math.max(0, Math.min(200, Math.round(Number(document.getElementById('calNewScore')?.value) || 0)));
    const failureMode = document.getElementById('calFailureMode')?.value || 'ecological_harm';
    const scope = document.getElementById('calScope')?.value || 'all';
    const capRaw = document.getElementById('calTargetCap')?.value?.trim();
    const targetCap = capRaw !== '' && Number.isFinite(Number(capRaw)) ? Math.max(0, Math.min(200, Math.round(Number(capRaw)))) : null;
    const ruleText = (document.getElementById('calRuleText')?.value || '').trim();
    const triggerTerms = (document.getElementById('calTriggerTerms')?.value || '')
      .split(',').map(s => s.trim().toLowerCase()).filter(s => s.length >= 3);

    try {
      const newTier = this._tierForSite(design.siteId, newScore);
      // 1. Update the mis-scored design document immediately
      await COMMUNITY.db.collection(colName).doc(design.id).update({
        sitesScore: newScore,
        tier: newTier,
        facultyCalibrated: true,
        calibrationMode: failureMode,
        calibrationNote: ruleText || `Faculty calibrated score to ${newScore}/200 (${failureMode})`,
        calibratedAt: new Date().toISOString()
      });

      // 2. If faculty wrote a lesson or trigger words, persist to live self-improving rubric
      if (ruleText || triggerTerms.length > 0) {
        const newRule = {
          id: `fac_${Date.now()}`,
          siteId: scope,
          failureMode,
          targetCap,
          rule: ruleText || `Auto-flag ${triggerTerms.join(', ')} (${failureMode}).`,
          triggerTerms,
          examplePrompt: String(design.prompt || '').slice(0, 140),
          createdAt: new Date().toISOString()
        };
        this.customRules = [newRule, ...this.customRules].slice(0, 24);
        await this._persistRules();
      }

      // 3. Optionally move vandalized/bombed design off public gallery into private IRB archive
      if (alsoArchive && colName === 'designs') {
        const docRef = COMMUNITY.db.collection('designs').doc(design.id);
        const snap = await docRef.get();
        if (snap.exists) {
          await COMMUNITY.db.collection('design_archive').doc(design.id).set({
            ...snap.data(),
            sitesScore: newScore,
            tier: newTier,
            originalDesignId: design.id,
            archiveCategory: failureMode === 'site_destroyed' ? 'off_topic_troll' : failureMode,
            archiveNotes: ruleText || `Calibrated (${newScore}/200) & archived by faculty`,
            archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
            archivedBy: COMMUNITY.user?.email || 'ncatlandarch@gmail.com'
          });
          await docRef.delete();
        }
      }

      this.closeModal();
      if (typeof showToast === 'function') {
        showToast(
          alsoArchive
            ? `Score set to ${newScore}/200, AVA learned the new rule, and design moved to Private Archive.`
            : `Score updated to ${newScore}/200 and live AVA rubric updated!`,
          'success',
          6000
        );
      }
    } catch (e) {
      console.error('[AVA Calibration] Submit failed:', e);
      if (typeof showToast === 'function') showToast('Calibration failed: ' + e.message, 'error');
    }
  },

  async deleteRule(ruleId) {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) return;
    this.customRules = this.customRules.filter(r => r.id !== ruleId);
    try {
      await this._persistRules();
      this.openRulesManager();
      if (typeof showToast === 'function') showToast('Calibration rule removed', 'info');
    } catch (e) {
      if (typeof showToast === 'function') showToast('Could not remove rule: ' + e.message, 'error');
    }
  },

  openRulesManager() {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) {
      if (typeof showToast === 'function') showToast('Admin access required', 'warn');
      return;
    }
    this._ensureModalDom();
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const all = this.getAllRules();
    const body = document.getElementById('avaCalBody');
    body.innerHTML = `
      <div style="font-size:12.5px;color:#cbd5e1;line-height:1.45;">
        Active rules below are automatically sent to the <strong>Gemini Vision SITES v2 Auditor</strong> and deterministic penalty checks on every design across AVA.
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${all.map(r => `
          <div style="padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid ${r.builtIn ? 'rgba(148,163,184,0.25)' : 'rgba(253,185,39,0.45)'};">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <div style="font-size:11.5px;font-weight:700;color:${r.builtIn ? '#94a3b8' : '#fde68a'};">
                ${r.builtIn ? 'Built-In Guard' : 'Faculty Lesson'} · ${esc(r.failureMode || 'rubric')} · scope: ${esc(r.siteId || 'all')}${r.targetCap !== null && r.targetCap !== undefined ? ` · cap <= ${r.targetCap}` : ''}
              </div>
              ${r.builtIn ? '' : `<button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.deleteRule('${esc(r.id)}')" style="font-size:11px;padding:2px 8px;color:#fca5a5;">Remove</button>`}
            </div>
            <div style="font-size:12.5px;color:#f1f5f9;margin-top:4px;line-height:1.4;">${esc(r.rule)}</div>
            ${r.triggerTerms?.length ? `<div style="font-size:11px;color:#93c5fd;margin-top:4px;">Triggers: ${esc(r.triggerTerms.join(', '))}</div>` : ''}
          </div>
        `).join('')}
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
        <button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.reAuditAllPublicDesigns()" style="background:rgba(253,185,39,0.18);border-color:#FDB927;color:#fde68a;font-weight:700;">Vision Re-Audit All Public Designs</button>
        <button type="button" class="gallery-sort-btn" onclick="SCORING_CALIBRATION.closeModal()">Done</button>
      </div>
    `;
    document.getElementById('avaCalibrationModal')?.classList.add('active');
  }
};

window.SCORING_CALIBRATION = SCORING_CALIBRATION;
