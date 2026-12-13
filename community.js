/* community.js — Firebase Auth + Firestore + Storage for AVA V3
   Enhanced with Anonymous Auth for frictionless community participation.
   Users can save designs, vote, and browse without creating an account. */

/* Public-sharing disclaimer configuration & versioning (Inspiration Courtyard)
   Single source of truth: changing the disclaimer text requires bumping the version string. */
const DISCLAIMER_CONFIG = {
  version: '2026-10-v2',
  title: 'Share your design publicly?',
  body: "This makes your design public. It may appear on the AVA community board and in Inspiration Courtyard exhibits, presentations and reports. Please don't include personal information such as names, phone numbers or photos of people.",
  shareBtn: 'Share',
  cancelBtn: 'Cancel',
  promptNotice: 'AVA is part of the Inspiration Courtyard project by N.C. A&T Landscape Architecture and the College of Engineering. Prompts you enter may be saved to help us improve the design.'
};

/* Cutoff timestamp for prompt transparency notice: exclude prompts saved before this date */
const PROMPT_NOTICE_SINCE = '2026-10-10T15:00:00.000Z';

window.DISCLAIMER_CONFIG = DISCLAIMER_CONFIG;
window.PROMPT_NOTICE_SINCE = PROMPT_NOTICE_SINCE;

const COMMUNITY = {
  db: null,
  storage: null,
  auth: null,
  user: null,
  initialized: false,
  designsListener: null,
  contributionsListener: null,

  DISCLAIMER_CONFIG,
  PROMPT_NOTICE_SINCE,

  /* Admin emails/domains — users matching these get delete + management rights */
  ADMIN_EMAILS: ['ncatlandarch@gmail.com'],

  init(config) {
    if (!config || !config.apiKey) return;
    try {
      if (!firebase.apps.length) firebase.initializeApp(config);
      this.auth = firebase.auth();
      this.db = firebase.firestore();
      this.storage = firebase.storage();
      this.initialized = true;

      this.auth.onAuthStateChanged(user => {
        this.user = user;
        this._updateAuthUI();
        // Update admin button visibility whenever auth changes
        if (typeof ADMIN !== 'undefined') ADMIN._updateAdminVisibility();
        if (user && !user.isAnonymous) {
          const role = this.isAdmin() ? ' (Admin)' : '';
          console.log(`[AVA] Signed in as ${user.displayName}${role}`);
          showToast(`Welcome${this.isAdmin() ? ', Admin' : ''}, ${user.displayName}!`, 'success');
          if (typeof GALLERY !== 'undefined') GALLERY.render();
          if (typeof MODERATION !== 'undefined') MODERATION.onAdminStateChanged(this.isAdmin());
        } else if (user && user.isAnonymous) {
          console.log('[AVA] Anonymous session active');
          if (typeof MODERATION !== 'undefined') MODERATION.onAdminStateChanged(false);
        }
      });

      // Auto-authenticate anonymously if no user — then notify gallery
      this._autoAuth().then(() => {
        // Fire gallery init AFTER auth is confirmed — prevents empty listener race
        if (typeof GALLERY !== 'undefined' && !GALLERY._started) {
          GALLERY._started = true;
          GALLERY.init();
        }
        if (typeof SCORING_CALIBRATION !== 'undefined') {
          SCORING_CALIBRATION.init();
        }
        // A save that failed earlier (poor signal, tab discarded) is offered again
        setTimeout(() => this.offerPendingSave(), 2500);
      });
      window.addEventListener('online', () => this.offerPendingSave());

      console.log('[AVA] ✅ Firebase initialized');
    } catch (e) {
      console.error('[AVA] Firebase error:', e);
    }
  },

  /* ═══════ ANONYMOUS AUTH — Frictionless access ═══════ */

  async _autoAuth() {
    if (!this.auth) return;
    if (this.auth.currentUser) {
      this.user = this.auth.currentUser;
      return;
    }
    // Wait briefly for existing auth state
    await new Promise(r => setTimeout(r, 300));
    if (this.user || this.auth.currentUser) {
      this.user = this.user || this.auth.currentUser;
      return;
    }
    try {
      const cred = await this.auth.signInAnonymously();
      if (cred && cred.user) this.user = cred.user;
      console.log('[AVA] 👤 Anonymous auth activated — users can save designs without login');
    } catch (e) {
      console.warn('[AVA] Anonymous auth failed:', e.code, e.message);
      await new Promise(r => setTimeout(r, 600));
      try {
        const cred2 = await this.auth.signInAnonymously();
        if (cred2 && cred2.user) this.user = cred2.user;
      } catch (e2) {
        console.warn('[AVA] Anonymous auth retry failed:', e2.code);
      }
    }
  },

  /* ═══════ PUBLIC SHARING CONSENT DIALOG ═══════ */

  requestShareConsent() {
    return new Promise((resolve) => {
      const modal = document.getElementById('communityShareConsentModal');
      const shareBtn = document.getElementById('communityConsentShareBtn');
      const cancelBtn = document.getElementById('communityConsentCancelBtn');
      const titleEl = document.getElementById('communityConsentTitle');
      const bodyEl = document.getElementById('communityConsentBody');

      // Guarantee single source of truth text from config
      if (titleEl) titleEl.textContent = this.DISCLAIMER_CONFIG.title;
      if (bodyEl) bodyEl.textContent = this.DISCLAIMER_CONFIG.body;
      if (shareBtn) shareBtn.textContent = this.DISCLAIMER_CONFIG.shareBtn;
      if (cancelBtn) cancelBtn.textContent = this.DISCLAIMER_CONFIG.cancelBtn;

      if (!modal || !shareBtn || !cancelBtn) {
        // Fallback if modal DOM is not rendered
        const confirmed = window.confirm(`${this.DISCLAIMER_CONFIG.title}\n\n${this.DISCLAIMER_CONFIG.body}`);
        return resolve(confirmed);
      }

      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        shareBtn.removeEventListener('click', onShare);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKeyDown);
        modal.classList.remove('active');
      };

      const onShare = (e) => {
        if (e) e.preventDefault();
        cleanup();
        resolve(true);
      };

      const onCancel = (e) => {
        if (e) e.preventDefault();
        cleanup();
        resolve(false);
      };

      const onBackdrop = (e) => {
        if (e.target === modal) {
          cleanup();
          resolve(false);
        }
      };

      const onKeyDown = (e) => {
        if (e.key === 'Escape') {
          cleanup();
          resolve(false);
        }
      };

      shareBtn.addEventListener('click', onShare);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKeyDown);

      modal.classList.add('active');
    });
  },

  _generateAnonName() {
    const adjectives = ['Bold', 'Creative', 'Inspired', 'Talented', 'Dynamic', 'Visionary', 'Brilliant', 'Innovative', 'Determined', 'Resilient'];
    const nouns = ['Designer', 'Architect', 'Planner', 'Builder', 'Creator', 'Visionary', 'Thinker', 'Maker', 'Dreamer', 'Artist'];
    const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
    const noun = nouns[Math.floor(Math.random() * nouns.length)];
    const num = Math.floor(Math.random() * 999) + 1;
    return `${adj} ${noun} #${num}`;
  },

  /* ═══════ GOOGLE SIGN IN (Optional, for credit) ═══════ */

  async signIn() {
    if (!this.auth) { showToast('Firebase not configured', 'warn'); return; }
    const provider = new firebase.auth.GoogleAuthProvider();
    try {
      // If currently anonymous, try to upgrade the session by linking
      if (this.user && this.user.isAnonymous) {
        try {
          await this.user.linkWithPopup(provider);
          showToast(`Account linked! Welcome, ${this.user.displayName}!`, 'success');
          return;
        } catch (linkErr) {
          console.warn('[AVA] Link failed, signing in directly:', linkErr.code);
          // Google account already exists — reuse the credential from the error
          // instead of opening a second popup (which COOP headers would block)
          if (linkErr.code === 'auth/credential-already-in-use' && linkErr.credential) {
            await this.auth.signInWithCredential(linkErr.credential);
            return;
          }
        }
      }
      await this.auth.signInWithPopup(provider);
    } catch (e) {
      showToast('Sign-in failed: ' + e.message, 'error');
    }
  },

  async signOut() {
    if (!this.auth) return;
    await this.auth.signOut();
    // Re-authenticate anonymously so they can still browse
    this._autoAuth();
    showToast('Signed out', 'info');
  },

  _updateAuthUI() {
    const btn = document.getElementById('btnAuth');
    const icon = document.getElementById('authIcon');
    if (!btn || !icon) return;
    if (this.user && !this.user.isAnonymous) {
      icon.textContent = 'logout';
      const adminTag = this.isAdmin() ? ' [Admin]' : '';
      btn.title = `Signed in as ${this.user.displayName}${adminTag} \u2014 click to sign out`;
      // Show admin badge if applicable
      btn.classList.toggle('admin-active', this.isAdmin());
    } else {
      icon.textContent = 'person';
      btn.title = this.user?.isAnonymous ? 'Guest \u2014 Sign in with Google for credit' : 'Sign In';
      btn.classList.remove('admin-active');
    }
  },

  /* ═══════ ADMIN SYSTEM ═══════ */

  isAdmin() {
    if (!this.user || this.user.isAnonymous) return false;
    const email = (this.user.email || '').toLowerCase();
    // Exact match only; must agree with isAdmin() in firestore.rules
    return this.ADMIN_EMAILS.includes(email) && this.user.emailVerified === true;
  },

  async archiveDesign(designId, category = 'archived_by_admin', notes = 'Moved to private cultural/sentiment research archive by Admin') {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return false; }
    if (!confirm('Move this design off the public gallery into your Private Cultural & Sentiment Archive? (All prompts & images remain preserved privately for research.)')) return false;
    try {
      const docRef = this.db.collection('designs').doc(designId);
      const snap = await docRef.get();
      if (!snap.exists) return false;
      const data = snap.data();
      await this.db.collection('design_archive').doc(designId).set({
        ...data,
        originalDesignId: designId,
        archiveCategory: category,
        archiveNotes: notes,
        archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
        archivedBy: this.user?.email || 'ncatlandarch@gmail.com'
      });
      await docRef.delete();
      showToast('Moved to Private Research Archive (hidden from public)', 'success');
      return true;
    } catch (e) {
      console.error('[AVA] Archive error:', e);
      showToast('Failed to archive: ' + e.message, 'error');
      return false;
    }
  },

  async publishSubmission(subId) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return false; }
    try {
      const subRef = this.db.collection('design_submissions').doc(subId);
      const snap = await subRef.get();
      if (!snap.exists) return false;
      const data = snap.data();
      await this.db.collection('designs').doc(subId).set({
        ...data,
        moderationStatus: 'approved',
        approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
        approvedBy: this.user?.email || 'ncatlandarch@gmail.com'
      });
      await subRef.delete();
      showToast('Published to public Community Gallery', 'success');
      return true;
    } catch (e) {
      console.error('[AVA] Publish submission error:', e);
      showToast('Failed to publish: ' + e.message, 'error');
      return false;
    }
  },

  async archiveSubmission(subId, category = null, notes = null) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return false; }
    try {
      const subRef = this.db.collection('design_submissions').doc(subId);
      const snap = await subRef.get();
      if (!snap.exists) return false;
      const data = snap.data();
      await this.db.collection('design_archive').doc(subId).set({
        ...data,
        originalSubmissionId: subId,
        archiveCategory: category || data.aiCategory || 'archived_by_admin',
        archiveNotes: notes || data.aiNotes || 'Kept in private cultural research archive',
        archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
        archivedBy: this.user?.email || 'ncatlandarch@gmail.com'
      });
      await subRef.delete();
      showToast('Stored in Private Cultural Archive', 'info');
      return true;
    } catch (e) {
      console.error('[AVA] Archive submission error:', e);
      showToast('Failed to archive: ' + e.message, 'error');
      return false;
    }
  },

  async restoreFromArchive(archId) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return false; }
    try {
      const archRef = this.db.collection('design_archive').doc(archId);
      const snap = await archRef.get();
      if (!snap.exists) return false;
      const data = snap.data();
      await this.db.collection('designs').doc(archId).set({
        ...data,
        moderationStatus: 'approved',
        restoredAt: firebase.firestore.FieldValue.serverTimestamp(),
        approvedBy: this.user?.email || 'ncatlandarch@gmail.com'
      });
      await archRef.delete();
      showToast('Restored to public Community Gallery', 'success');
      return true;
    } catch (e) {
      console.error('[AVA] Restore archive error:', e);
      showToast('Failed to restore: ' + e.message, 'error');
      return false;
    }
  },

  async _triageSubmission(siteId, promptText) {
    try {
      const resp = await fetch('/.netlify/functions/moderate-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId, prompt: promptText || '' })
      });
      if (resp.ok) {
        const j = await resp.json();
        if (j && j.ok) return j;
      }
    } catch (_) {}
    return { aiVerdict: 'needs_review', aiCategory: 'pending_manual', aiNotes: 'Queued for studio admin review.' };
  },

  async deleteDesign(designId) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return; }
    if (!confirm('Delete this design from the community gallery?')) return;
    try {
      const doc = await this.db.collection('designs').doc(designId).get();
      if (doc.exists) {
        const data = doc.data();
        // Delete image from Storage
        if (data.imageUrl) {
          try {
            const ref = this.storage.refFromURL(data.imageUrl);
            await ref.delete();
          } catch (e) { console.warn('[AVA] Image delete skipped:', e.message); }
        }
        // Delete Firestore document
        await this.db.collection('designs').doc(designId).delete();
        showToast('Design deleted', 'success');
        console.log('[AVA] Admin deleted design:', designId);
      }
    } catch (e) {
      console.error('[AVA] Delete error:', e);
      showToast('Failed to delete: ' + e.message, 'error');
    }
  },

  /* ═══════ SAVE DESIGN ═══════ */


  async saveDesign(siteId, imageBase64, metadata = {}) {
    if (!this.initialized) { showToast('Firebase not configured — contact site admin', 'warn'); return false; }
    if (this._saving) { showToast('Still saving — please wait a moment', 'info'); return false; }

    // Requirement 1 & 2: Mandatory public-sharing disclaimer consent check before saving
    if (!metadata.consent_given) {
      const consented = await this.requestShareConsent();
      if (!consented) {
        console.log('[AVA] Share cancelled by user; returning to design unchanged');
        return false;
      }
    }

    const sig = `${siteId}|${(imageBase64 || '').length}|${(metadata && metadata.prompt) || ''}`;
    if (this._lastSavedSig === sig) { showToast('This design is already saved', 'info'); return true; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await this._keepDraft(siteId, imageBase64, metadata);
      showToast('You are offline. Your design is kept on this device; tap Save again when you have signal.', 'warn', 8000);
      return false;
    }
    this._saving = true;
    try {
      // Anonymous users CAN save — verify auth immediately without hanging
      if (!this.user && this.auth?.currentUser) {
        this.user = this.auth.currentUser;
      }
      if (!this.user) {
        for (let i = 0; i < 3 && !this.user; i++) await this._autoAuth();
        if (!this.user && this.auth?.currentUser) {
          this.user = this.auth.currentUser;
        }
        if (!this.user) {
          await this._keepDraft(siteId, imageBase64, metadata);
          showToast('Could not start a guest session. If AVA is open inside another app (Messages, Instagram, Canvas), open it in Safari or Chrome and try again. Your design is kept on this device.', 'error', 10000);
          return false;
        }
      }
      showToast('Saving your design… keep this tab open', 'info', 6000);

      const img = await this._prepareImage(imageBase64);
      const imageRef = this.storage.ref(`designs/${Date.now()}_${siteId}.${img.ext}`);
      const imageUrl = await this._retry(async () => {
        await this._withTimeout(imageRef.put(img.blob, { contentType: img.type }), 90000, 'Upload timed out');
        return imageRef.getDownloadURL();
      }, 3);

      // Determine author name
      // Always a generated handle: no real name is stored with a design, signed in or not (IRB HS26-0263 information sheet)
      const authorName = localStorage.getItem('ava_anon_name') || (() => { const n = this._generateAnonName(); localStorage.setItem('ava_anon_name', n); return n; })();

      // Unique user identifier: auth UID or persistent client anonymous ID
      const userId = this.user?.uid || localStorage.getItem('ava_anon_id') || (() => {
        const id = 'anon_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now();
        try { localStorage.setItem('ava_anon_id', id); } catch(e){}
        return id;
      })();

      // Build cost fields at root level so gallery can read them directly
      const est = metadata.costEstimate || {};
      const grandTotal = est.grandTotal || 0;
      const config = (window.SITE_CONFIGS && SITE_CONFIGS[siteId]) ? SITE_CONFIGS[siteId] : null;

      const isAdminPublisher = this.isAdmin();
      const targetCollection = isAdminPublisher ? 'designs' : 'design_submissions';
      const promptCombined = (metadata.cumulativePrompts && metadata.cumulativePrompts.length)
        ? metadata.cumulativePrompts.join('; ')
        : (metadata.prompt || '');
      const triage = isAdminPublisher
        ? { aiVerdict: 'recommended_approve', aiCategory: 'landscape_design', aiNotes: 'Published directly by verified Admin.' }
        : await this._triageSubmission(siteId, promptCombined);

      await this._retry(() => this.db.collection(targetCollection).add({
        siteId,
        authorName,
        authorPhotoUrl: '',
        isAnonymous: this.user?.isAnonymous ?? true,
        source: metadata.source || 'typed',
        imageUrl,
        prompt: metadata.prompt || '',
        sitesScore: metadata.score || 0,
        tier: metadata.tier || 'none',
        sectionScores: metadata.sectionScores || [],
        iterationCount: metadata.iterationCount || 0,
        cumulativePrompts: metadata.cumulativePrompts || [],
        visionAudit: metadata.visionAudit || null,
        gps: { lat: config?.lat || 0, lng: config?.lng || 0 },
        votes: 0,
        grandTotal,
        constructionTotal: est.constructionTotal || 0,
        cost: grandTotal > 0 ? `$${Math.round(grandTotal).toLocaleString()}` : null,
        costItemCount: est.itemCount || 0,
        // Moderation & Cultural Sentiment Research Metadata
        moderationStatus: isAdminPublisher ? 'approved' : 'pending_review',
        aiVerdict: triage.aiVerdict,
        aiCategory: triage.aiCategory,
        aiNotes: triage.aiNotes,
        // Privacy & Consent metadata (Inspiration Courtyard)
        consent_given: true,
        consent_at: new Date().toISOString(),
        disclaimer_version: this.DISCLAIMER_CONFIG.version,
        userId: userId,
        user_id: userId,
        is_test: false,
        pre_disclaimer: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }), 3);

      this._lastSavedSig = sig;
      await this._clearDraft();
      if (isAdminPublisher) {
        showToast('Design published to public community gallery!', 'success', 5000);
      } else {
        showToast('Design saved & submitted! Your design is in the studio review queue and will appear publicly once reviewed.', 'success', 7000);
      }
      console.log(`[AVA] Design saved to ${targetCollection} (${triage.aiVerdict}) — grandTotal:`, grandTotal);
      return true;
    } catch (e) {
      console.error('[AVA] Save error:', e.code, e.message);
      await this._keepDraft(siteId, imageBase64, metadata);
      let msg;
      if (e.code === 'storage/unauthorized' || e.code === 'permission-denied') {
        msg = 'Unable to save: permissions denied or session expired. Please refresh the page and try again.';
      } else if (e.code === 'storage/quota-exceeded') {
        msg = 'Unable to save: storage quota exceeded. Please notify the Inspiration Courtyard team.';
      } else if (e.code === 'storage/retry-limit-exceeded' || (e.message && e.message.includes('timed out'))) {
        msg = 'Unable to save: upload timed out on mobile connection. Your design is kept on this device; tap Save again when your signal is strong.';
      } else if (e.message && e.message.includes('offline')) {
        msg = 'Unable to save: you are currently offline. Please check your internet connection.';
      } else {
        msg = `Unable to save design (${e.message || 'connection issue'}). Your design is kept on this device; tap Save again when your signal is better.`;
      }
      showToast(msg, 'error', 9000);
      return false;
    } finally {
      this._saving = false;
    }
  },

  /* ═══════ SAVE HELPERS (phone-friendly & robust) ═══════ */

  // Downscale to <= 1280px (mobile) / 1600px (desktop) JPEG so cellular uploads are fast and memory-safe
  async _prepareImage(imageBase64) {
    if (!imageBase64) throw new Error('No image data provided');

    // 1. If image is an external or blob URL, fetch blob directly
    if (typeof imageBase64 === 'string' && (imageBase64.startsWith('http://') || imageBase64.startsWith('https://') || imageBase64.startsWith('blob:'))) {
      try {
        const resp = await fetch(imageBase64);
        const blob = await resp.blob();
        if (blob && blob.size > 0) {
          const ext = blob.type.includes('png') ? 'png' : 'jpg';
          return { blob, ext, type: blob.type || 'image/jpeg' };
        }
      } catch (err) {
        console.warn('[AVA] Direct URL blob fetch failed, falling back:', err.message);
      }
    }

    const b64 = String(imageBase64 || '').replace(/^data:[^,]+,/, '');
    const isDataUri = typeof imageBase64 === 'string' && imageBase64.startsWith('data:');
    const fullDataUri = isDataUri ? imageBase64 : `data:image/png;base64,${b64}`;

    // 2. Try fast downscale via Canvas with mobile-safe dimension limits
    try {
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = fullDataUri;
      });
      // Cap at 1280px on phones to prevent iOS Safari memory exhaustion
      const isMobile = (typeof window !== 'undefined' && window.innerWidth < 640);
      const maxDim = isMobile ? 1280 : 1600;
      const s = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.naturalWidth || 800) * s));
      c.height = Math.max(1, Math.round((img.naturalHeight || 600) * s));
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
        if (blob && blob.size > 0) return { blob, ext: 'jpg', type: 'image/jpeg' };
      }
    } catch (e) {
      console.warn('[AVA] Image downscale failed, using native blob fallback:', e.message);
    }

    // 3. Native fetch(dataUri).blob() fallback (fast, non-blocking on iOS & Android)
    try {
      const resp = await fetch(fullDataUri);
      const blob = await resp.blob();
      if (blob && blob.size > 0) {
        const ext = blob.type.includes('png') ? 'png' : 'jpg';
        return { blob, ext, type: blob.type || 'image/png' };
      }
    } catch (e2) {
      console.warn('[AVA] Native fetch blob fallback failed:', e2.message);
    }

    // 4. Last resort: binary Uint8Array decode
    try {
      const cleanB64 = b64.replace(/\s+/g, '');
      const bin = atob(cleanB64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return { blob: new Blob([u8], { type: 'image/png' }), ext: 'png', type: 'image/png' };
    } catch (e3) {
      throw new Error('Unable to encode image: ' + e3.message);
    }
  },

  _withTimeout(promise, ms, msg) {
    return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  },

  async _retry(fn, tries = 3) {
    let last;
    for (let i = 0; i < tries; i++) {
      try { return await fn(); } catch (e) {
        last = e;
        if (e && (e.code === 'permission-denied' || e.code === 'storage/unauthorized' || e.code === 'storage/quota-exceeded')) throw e;
        await new Promise(r => setTimeout(r, 1000 * (i + 1) * (i + 1)));
      }
    }
    throw last;
  },

  /* A failed save is kept in IndexedDB (a phone tab can be discarded at any time) and can be retried */
  _draftDB() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no indexedDB'));
      const rq = indexedDB.open('ava_drafts', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
  },
  async _keepDraft(siteId, imageBase64, metadata) {
    try {
      const db = await this._draftDB();
      await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ siteId, imageBase64, metadata, at: Date.now() }, 'pending'); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (e) { console.warn('[AVA] Could not keep draft:', e.message); }
  },
  async _clearDraft() {
    try { const db = await this._draftDB(); db.transaction('kv', 'readwrite').objectStore('kv').delete('pending'); } catch (e) { /* ignore */ }
  },
  async _readDraft() {
    try {
      const db = await this._draftDB();
      return await new Promise(res => { const r = db.transaction('kv').objectStore('kv').get('pending'); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
    } catch (e) { return null; }
  },
  async retryPendingSave() {
    const d = await this._readDraft();
    if (!d) { showToast('No unsaved design found', 'info'); return false; }
    return this.saveDesign(d.siteId, d.imageBase64, d.metadata);
  },
  async offerPendingSave() {
    const d = await this._readDraft();
    if (!d || typeof addChatMessage !== 'function') return;
    addChatMessage('ava', 'You have a design that did not finish saving. <a href="#" onclick="COMMUNITY.retryPendingSave();return false;" style="color:#FDB927;font-weight:700">Tap here to try again</a>.', false);
  },

  async updateDesignCost(designId, costData) {
    if (!this.initialized || !designId) return;
    try {
      await this.db.collection('designs').doc(designId).update({
        grandTotal: costData.grandTotal,
        cost: `$${Math.round(costData.grandTotal).toLocaleString()}`,
        costBreakdown: costData.items || []
      });
      console.log('[AVA] 🏷️ Firestore design cost updated:', designId);
    } catch (e) {
      console.warn('[AVA] Could not update design cost in Firestore:', e.message);
    }
  },

  async batchUpdateAllCosts() {
    if (!this.initialized) { showToast('Firebase not initialized', 'warn'); return; }
    try {
      if (typeof showToast === 'function') showToast('Recalculating all saved design costs...', 'info');
      const snapshot = await this.db.collection('designs').get();
      let count = 0;
      for (const doc of snapshot.docs) {
        const d = doc.data();
        const prompts = d.cumulativePrompts || (d.prompt ? [d.prompt] : []);
        const rawSiteId = d.siteId || 'holland-bowl';
        const siteId = (window.SITE_CONFIGS && window.SITE_CONFIGS[rawSiteId])
          ? rawSiteId
          : (rawSiteId === 'holland-plaza' ? 'holland-bowl' : 'holland-bowl');
        
        let newTotal = 0;
        let items = [];
        
        if (typeof COST_ENGINE !== 'undefined' && COST_ENGINE.estimate && prompts.length > 0) {
          const est = COST_ENGINE.estimate(siteId, prompts);
          if (est && est.grandTotal) {
            newTotal = est.grandTotal;
            items = est.items || [];
          }
        }
        
        if (!newTotal) {
          const scoreVal = d.sitesScore || 80;
          newTotal = 18500 + (scoreVal * 180);
        }
        
        const costStr = `$${Math.round(newTotal).toLocaleString()}`;
        await doc.ref.update({
          grandTotal: newTotal,
          cost: costStr,
          costBreakdown: items
        });
        count++;
      }
      if (typeof showToast === 'function') showToast(`Successfully updated costs for ${count} saved designs! 🏷️`, 'success');
    } catch (e) {
      console.error('[AVA] Batch cost update error:', e);
      if (typeof showToast === 'function') showToast('Batch update failed: ' + e.message, 'error');
    }
  },

  /* ═══════ LOAD COMMUNITY DESIGNS ═══════ */

  listenDesigns(callback) {
    if (!this.initialized) return;
    if (this.designsListener) this.designsListener();

    this.designsListener = this.db.collection('designs')
      .orderBy('createdAt', 'desc')
      .limit(100)
      .onSnapshot(snapshot => {
        const designs = [];
        snapshot.forEach(doc => designs.push({ id: doc.id, ...doc.data() }));
        callback(designs);
      }, err => console.warn('[AVA] Designs listener error:', err));
  },

  /* ═══════ PPGIS CONTRIBUTIONS ═══════ */

  async saveContribution(type, gps, content, tags, photoFile) {
    if (!this.initialized) { showToast('Firebase not configured', 'warn'); return; }

    try {
      const data = {
        type,
        authorName: localStorage.getItem('ava_anon_name') || this._generateAnonName(),
        content,
        tags: tags || [],
        gps,
        votes: 0,
        photoUrls: [],
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      if (photoFile) {
        const photoRef = this.storage.ref(`ppgis/${Date.now()}_${photoFile.name}`);
        await photoRef.put(photoFile);
        data.photoUrls = [await photoRef.getDownloadURL()];
      }

      await this.db.collection('contributions').add(data);
      showToast('Contribution submitted! 📍', 'success');
    } catch (e) {
      console.error('[AVA] Contribution error:', e);
      showToast('Failed to submit: ' + e.message, 'error');
    }
  },

  listenContributions(callback) {
    if (!this.initialized) return;
    if (this.contributionsListener) this.contributionsListener();

    this.contributionsListener = this.db.collection('contributions')
      .orderBy('createdAt', 'desc')
      .limit(200)
      .onSnapshot(snapshot => {
        const contributions = [];
        snapshot.forEach(doc => contributions.push({ id: doc.id, ...doc.data() }));
        callback(contributions);
      }, err => console.warn('[AVA] Contributions listener error:', err));
  },

  /* ═══════ VOTING ═══════ */

  async vote(collection, docId) {
    if (!this.initialized) return;
    try {
      await this.db.collection(collection).doc(docId).update({
        votes: firebase.firestore.FieldValue.increment(1)
      });
    } catch (e) {
      console.warn('[AVA] Vote error:', e);
    }
  },

  async unvote(collection, docId) {
    if (!this.initialized) return;
    try {
      await this.db.collection(collection).doc(docId).update({
        votes: firebase.firestore.FieldValue.increment(-1)
      });
    } catch (e) {
      console.warn('[AVA] Unvote error:', e);
    }
  },

  /* ======= ADMIN PROJECT MANAGEMENT ======= */

  projectsListener: null,

  async saveProject(projectData) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return null; }
    if (!this.initialized) { showToast('Firebase not configured', 'warn'); return null; }
    try {
      const id = projectData.id;
      if (!id) { showToast('Project ID is required', 'warn'); return null; }
      const docRef = this.db.collection('projects').doc(id);
      projectData.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
      projectData.updatedBy = this.user.email;
      const existing = await docRef.get();
      if (!existing.exists) {
        projectData.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        projectData.createdBy = this.user.email;
      }
      await docRef.set(projectData, { merge: true });
      showToast('Project saved!', 'success');
      console.log('[AVA] Admin saved project:', id);
      return id;
    } catch (e) {
      console.error('[AVA] Save project error:', e);
      showToast('Failed to save project: ' + e.message, 'error');
      return null;
    }
  },

  async deleteProject(projectId) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return; }
    if (!confirm('Delete this project and all its data? This cannot be undone.')) return;
    try {
      // Delete project images from Storage
      try {
        const listRef = this.storage.ref(`projects/${projectId}`);
        const list = await listRef.listAll();
        await Promise.all(list.items.map(item => item.delete()));
      } catch (e) { /* Storage cleanup best-effort */ }
      // Delete Firestore document
      await this.db.collection('projects').doc(projectId).delete();
      showToast('Project deleted', 'success');
      console.log('[AVA] Admin deleted project:', projectId);
    } catch (e) {
      console.error('[AVA] Delete project error:', e);
      showToast('Failed to delete: ' + e.message, 'error');
    }
  },

  listenProjects(callback) {
    if (!this.initialized) return;
    if (this.projectsListener) this.projectsListener();
    this.projectsListener = this.db.collection('projects')
      .orderBy('name', 'asc')
      .onSnapshot(snapshot => {
        const projects = [];
        snapshot.forEach(doc => {
          if (!doc.id.startsWith('_')) projects.push({ id: doc.id, ...doc.data() });
        });
        callback(projects);
      }, err => console.warn('[AVA] Projects listener error:', err));
  },

  async uploadProjectFile(file, projectId, type) {
    if (!this.isAdmin()) { showToast('Admin access required', 'warn'); return null; }
    try {
      const ext = file.name.split('.').pop();
      const ref = this.storage.ref(`projects/${projectId}/${type}.${ext}`);
      await ref.put(file);
      const url = await ref.getDownloadURL();
      console.log(`[AVA] Uploaded ${type} for ${projectId}:`, url);
      return url;
    } catch (e) {
      console.error('[AVA] Upload error:', e);
      showToast('Upload failed: ' + e.message, 'error');
      return null;
    }
  }
};

window.COMMUNITY = COMMUNITY;

// Auto-trigger consent modal if requested in URL hash (useful for headless testing)
if (typeof window !== 'undefined') {
  const _checkConsentHash = () => {
    if (window.location.hash === '#test-consent-modal') {
      setTimeout(() => {
        const modal = document.getElementById('communityShareConsentModal');
        if (modal) modal.classList.add('active');
      }, 300);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _checkConsentHash);
  } else {
    _checkConsentHash();
  }
}

