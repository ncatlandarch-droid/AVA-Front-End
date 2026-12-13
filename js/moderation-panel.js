/* moderation-panel.js — Admin Review Queue & Private Cultural Sentiment Research Archive
 * Gives verified Admin (ncatlandarch@gmail.com) 1-click approval of pending submissions
 * and private archival/CSV export of unfiltered community/cultural sentiment data (IRB HS26-0263).
 * Exposes: window.MODERATION
 */

const MODERATION = {
  activeTab: 'pending',
  archiveFilter: 'all',
  pendingDocs: [],
  archiveDocs: [],
  _unsubPending: null,
  _unsubArchive: null,

  onAdminStateChanged(isAdmin) {
    if (isAdmin && window.COMMUNITY && COMMUNITY.db) {
      this._startListeners();
    } else {
      this._stopListeners();
    }
  },

  _startListeners() {
    if (this._unsubPending) return;
    try {
      this._unsubPending = COMMUNITY.db.collection('design_submissions')
        .orderBy('createdAt', 'desc')
        .onSnapshot((snap) => {
          this.pendingDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          this.refreshBadge();
          if (this._isOpen()) this.render();
        }, (err) => console.warn('[AVA Moderation] Pending listener:', err.message));

      this._unsubArchive = COMMUNITY.db.collection('design_archive')
        .orderBy('archivedAt', 'desc')
        .onSnapshot((snap) => {
          this.archiveDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (this._isOpen()) this.render();
        }, (err) => console.warn('[AVA Moderation] Archive listener:', err.message));
    } catch (e) {
      console.warn('[AVA Moderation] Init skipped:', e.message);
    }
  },

  _stopListeners() {
    if (this._unsubPending) { this._unsubPending(); this._unsubPending = null; }
    if (this._unsubArchive) { this._unsubArchive(); this._unsubArchive = null; }
    this.pendingDocs = [];
    this.archiveDocs = [];
    this.refreshBadge();
  },

  refreshBadge() {
    const badge = document.getElementById('avaModerationBadge');
    if (!badge) return;
    const count = this.pendingDocs.length;
    badge.textContent = String(count);
    badge.style.display = count > 0 ? 'inline-block' : 'none';
  },

  _isOpen() {
    const el = document.getElementById('avaModerationModal');
    return Boolean(el && el.classList.contains('active'));
  },

  _ensureModalDom() {
    if (document.getElementById('avaModerationModal')) return;
    const wrap = document.createElement('div');
    wrap.id = 'avaModerationModal';
    wrap.className = 'modal-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Studio Review Queue and Private Cultural Research Archive');
    wrap.innerHTML = `
      <div class="modal-card modal-lg" style="max-width:980px;max-height:88vh;display:flex;flex-direction:column;background:#0a1526;color:#f8fafc;border:1px solid rgba(253,185,39,0.45);">
        <div class="modal-header" style="background:linear-gradient(135deg,#002347,#004684);border-bottom:2px solid #FDB927;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="material-symbols-outlined" style="color:#FDB927;" aria-hidden="true">shield_person</span>
            <div>
              <div style="font-weight:700;font-size:16px;color:#fff;">Studio Review Queue &amp; Cultural Sentiment Archive</div>
              <div style="font-size:12px;color:#cbd5e1;">Admin-only (ncatlandarch@gmail.com) · Private IRB HS26-0263 research capture — never exposed publicly</div>
            </div>
          </div>
          <button class="modal-close" onclick="MODERATION.close()" aria-label="Close moderation panel" style="color:#fff;"><span class="material-symbols-outlined" aria-hidden="true">close</span></button>
        </div>
        <div style="padding:12px 18px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid rgba(255,255,255,0.12);background:rgba(0,0,0,0.28);">
          <div style="display:flex;gap:8px;">
            <button id="modTabPending" class="gallery-sort-btn active" onclick="MODERATION.setTab('pending')">Review Queue (<span id="modPendingCount">0</span>)</button>
            <button id="modTabArchive" class="gallery-sort-btn" onclick="MODERATION.setTab('archive')">Private Research Archive (<span id="modArchiveCount">0</span>)</button>
          </div>
          <div id="modHeaderActions" style="display:flex;gap:8px;flex-wrap:wrap;"></div>
        </div>
        <div id="modModalBody" style="padding:16px 18px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px;"></div>
      </div>
    `;
    wrap.addEventListener('click', (e) => { if (e.target === wrap) this.close(); });
    document.body.appendChild(wrap);
  },

  open() {
    if (!window.COMMUNITY || !COMMUNITY.isAdmin()) {
      if (typeof showToast === 'function') showToast('Sign in as verified Admin to open Moderation & Archive', 'warn');
      return;
    }
    this._ensureModalDom();
    this._startListeners();
    document.getElementById('avaModerationModal')?.classList.add('active');
    this.render();
  },

  close() {
    document.getElementById('avaModerationModal')?.classList.remove('active');
  },

  setTab(tab) {
    this.activeTab = tab;
    this.render();
  },

  setArchiveFilter(cat) {
    this.archiveFilter = cat;
    this.render();
  },

  async approveAllRecommended() {
    const clean = this.pendingDocs.filter((d) => d.aiVerdict === 'recommended_approve');
    if (!clean.length) return;
    if (!confirm(`Publish all ${clean.length} AI-recommended landscape designs to the public Community Gallery?`)) return;
    for (const d of clean) {
      await COMMUNITY.publishSubmission(d.id);
    }
  },

  exportArchiveCSV() {
    const rows = this.activeTab === 'pending' ? this.pendingDocs : this.archiveDocs;
    const headers = ['DocID', 'SourceCollection', 'DateUTC', 'SiteID', 'AnonHandle', 'FirebaseUID', 'Category', 'AIVerdict', 'AINotes', 'Votes', 'Prompt', 'ImageURL'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const lines = [headers.join(',')];
    for (const d of rows) {
      const dt = d.createdAt?.toDate ? d.createdAt.toDate().toISOString() : (d.consent_at || '');
      lines.push([
        esc(d.id),
        esc(this.activeTab === 'pending' ? 'design_submissions' : 'design_archive'),
        esc(dt),
        esc(d.siteId || ''),
        esc(d.authorName || ''),
        esc(d.userId || d.user_id || ''),
        esc(d.archiveCategory || d.aiCategory || ''),
        esc(d.aiVerdict || ''),
        esc(d.archiveNotes || d.aiNotes || ''),
        d.votes || 0,
        esc((d.cumulativePrompts && d.cumulativePrompts.length) ? d.cumulativePrompts.join(' | ') : (d.prompt || '')),
        esc(d.imageUrl || '')
      ].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AVA_Cultural_Sentiment_${this.activeTab}_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToast === 'function') showToast(`Exported ${rows.length} research records to CSV`, 'success');
  },

  _verdictBadge(d) {
    const v = d.aiVerdict || 'needs_review';
    if (v === 'recommended_approve') return '<span style="padding:2px 8px;border-radius:999px;background:rgba(34,197,94,0.2);border:1px solid rgba(34,197,94,0.5);color:#86efac;font-size:11px;font-weight:700;">AI Recommended</span>';
    if (v === 'flag_inappropriate') return '<span style="padding:2px 8px;border-radius:999px;background:rgba(239,68,68,0.2);border:1px solid rgba(239,68,68,0.55);color:#fca5a5;font-size:11px;font-weight:700;">Flagged · Keep Private</span>';
    return '<span style="padding:2px 8px;border-radius:999px;background:rgba(253,185,39,0.18);border:1px solid rgba(253,185,39,0.5);color:#fde68a;font-size:11px;font-weight:700;">Needs Review</span>';
  },

  render() {
    const body = document.getElementById('modModalBody');
    const actions = document.getElementById('modHeaderActions');
    if (!body || !actions) return;

    const pEl = document.getElementById('modPendingCount');
    const aEl = document.getElementById('modArchiveCount');
    if (pEl) pEl.textContent = String(this.pendingDocs.length);
    if (aEl) aEl.textContent = String(this.archiveDocs.length);

    document.getElementById('modTabPending')?.classList.toggle('active', this.activeTab === 'pending');
    document.getElementById('modTabArchive')?.classList.toggle('active', this.activeTab === 'archive');

    const esc = (s) => (typeof escapeHTML === 'function' ? escapeHTML(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

    if (this.activeTab === 'pending') {
      const recCount = this.pendingDocs.filter((d) => d.aiVerdict === 'recommended_approve').length;
      actions.innerHTML = `
        ${recCount > 0 ? `<button class="gallery-sort-btn" onclick="MODERATION.approveAllRecommended()" style="background:#166534;color:#ecfdf5;border-color:#22c55e;font-weight:700;">Approve All Recommended (${recCount})</button>` : ''}
        <button class="gallery-sort-btn" onclick="window.SCORING_CALIBRATION && SCORING_CALIBRATION.openRulesManager()" style="background:rgba(16,185,129,0.18);color:#86efac;border-color:rgba(16,185,129,0.55);font-weight:700;">Scoring Rubric</button>
        <button class="gallery-sort-btn" onclick="MODERATION.exportArchiveCSV()" style="background:rgba(253,185,39,0.18);color:#fde68a;border-color:rgba(253,185,39,0.5);font-weight:700;">Export Queue CSV</button>
      `;
      if (!this.pendingDocs.length) {
        body.innerHTML = '<div style="padding:36px;text-align:center;color:#94a3b8;">No pending community submissions right now. Every new visitor design will arrive here privately for AI triage and your approval.</div>';
        return;
      }
      body.innerHTML = this.pendingDocs.map((d) => {
        const dt = d.createdAt?.toDate ? d.createdAt.toDate().toLocaleString() : '';
        const promptText = (d.cumulativePrompts && d.cumulativePrompts.length) ? d.cumulativePrompts.join(' · ') : (d.prompt || '');
        return `<div style="display:grid;grid-template-columns:150px 1fr;gap:14px;padding:12px;border-radius:12px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);">
          <img src="${esc(d.imageUrl || '')}" alt="Submitted design" style="width:150px;height:112px;object-fit:cover;border-radius:8px;background:#050a14;" />
          <div style="display:flex;flex-direction:column;gap:6px;min-width:0;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              ${this._verdictBadge(d)}
              <strong style="color:#fff;font-size:13px;">${esc(d.siteId || 'site')}</strong>
              <span style="color:#94a3b8;font-size:12px;">${esc(d.authorName || 'Guest')} · ${esc(dt)}</span>
            </div>
            <div style="font-size:12.5px;color:#e2e8f0;line-height:1.45;">${esc(promptText.slice(0, 320))}</div>
            <div style="font-size:11.5px;color:#94a3b8;">AI Triage (${esc(d.aiCategory || 'pending')}): ${esc(d.aiNotes || '')}</div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
              <button class="gallery-sort-btn" onclick="COMMUNITY.publishSubmission('${esc(d.id)}')" style="background:#166534;color:#ecfdf5;border-color:#22c55e;font-weight:700;">Approve &amp; Publish Publicly</button>
              <button class="gallery-sort-btn" onclick="COMMUNITY.archiveSubmission('${esc(d.id)}')" style="background:rgba(253,185,39,0.16);color:#fde68a;border-color:rgba(253,185,39,0.5);font-weight:600;">Keep in Private Archive</button>
              <button class="gallery-sort-btn" onclick="window.SCORING_CALIBRATION && SCORING_CALIBRATION.reAuditDesignWithVision('${esc(d.id)}','design_submissions')" style="background:rgba(15,118,110,0.28);color:#99f6e4;border-color:rgba(45,212,191,0.55);font-weight:600;">Vision Re-Score (${d.sitesScore ?? 0}/200)</button>
              <button class="gallery-sort-btn" onclick="window.SCORING_CALIBRATION && SCORING_CALIBRATION.openCalibrateModal('${esc(d.id)}','design_submissions')" style="background:rgba(124,45,18,0.3);color:#fde68a;border-color:rgba(253,185,39,0.55);font-weight:600;">Calibrate &amp; Teach AVA</button>
            </div>
          </div>
        </div>`;
      }).join('');
      return;
    }

    // Private Cultural & Sentiment Research Archive tab
    const cats = ['all', 'graphic_inappropriate', 'meme_troll', 'off_topic_troll', 'off_topic_novelty', 'duplicate_spam', 'archived_by_admin'];
    actions.innerHTML = `
      <button class="gallery-sort-btn" onclick="MODERATION.exportArchiveCSV()" style="background:rgba(253,185,39,0.2);color:#fde68a;border-color:#FDB927;font-weight:700;">Export Cultural Sentiment CSV (${this.archiveDocs.length})</button>
    `;
    const filtered = this.archiveFilter === 'all'
      ? this.archiveDocs
      : this.archiveDocs.filter((d) => (d.archiveCategory || '') === this.archiveFilter);

    const filterRow = `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px;">
      ${cats.map((c) => `<button class="gallery-filter-btn ${this.archiveFilter === c ? 'active' : ''}" onclick="MODERATION.setArchiveFilter('${c}')" style="font-size:11.5px;padding:4px 9px;">${c.replace(/_/g, ' ')}</button>`).join('')}
    </div>`;

    if (!filtered.length) {
      body.innerHTML = filterRow + '<div style="padding:30px;text-align:center;color:#94a3b8;">No archived records match this category.</div>';
      return;
    }

    body.innerHTML = filterRow + filtered.map((d) => {
      const dt = d.createdAt?.toDate ? d.createdAt.toDate().toLocaleString() : (d.consent_at || '');
      const promptText = (d.cumulativePrompts && d.cumulativePrompts.length) ? d.cumulativePrompts.join(' · ') : (d.prompt || '');
      return `<div style="display:grid;grid-template-columns:130px 1fr;gap:12px;padding:10px 12px;border-radius:10px;background:rgba(255,255,255,0.035);border:1px solid rgba(255,255,255,0.1);">
        <img src="${esc(d.imageUrl || '')}" alt="Archived submission" style="width:130px;height:96px;object-fit:cover;border-radius:8px;background:#050a14;" />
        <div style="display:flex;flex-direction:column;gap:5px;min-width:0;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <span style="padding:2px 8px;border-radius:999px;background:rgba(148,163,184,0.2);border:1px solid rgba(148,163,184,0.45);color:#e2e8f0;font-size:11px;font-weight:700;">${esc((d.archiveCategory || 'archived').replace(/_/g, ' '))}</span>
            <strong style="color:#fff;font-size:12.5px;">${esc(d.siteId || 'site')}</strong>
            <span style="color:#94a3b8;font-size:11.5px;">${esc(d.authorName || 'Guest')} · UID: ${esc((d.userId || '').slice(0, 10))} · ${esc(dt)}</span>
          </div>
          <div style="font-size:12px;color:#e2e8f0;line-height:1.4;">${esc(promptText.slice(0, 280))}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;">
            <span style="font-size:11px;color:#94a3b8;">${esc(d.archiveNotes || '')}</span>
            <button class="gallery-sort-btn" onclick="COMMUNITY.restoreFromArchive('${esc(d.id)}')" style="font-size:11.5px;padding:4px 9px;">Restore to Public</button>
          </div>
        </div>
      </div>`;
    }).join('');
  }
};

window.MODERATION = MODERATION;
