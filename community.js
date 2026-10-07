/* community.js — Firebase Auth + Firestore + Storage for AVA V3
   Enhanced with Anonymous Auth for frictionless community participation.
   Users can save designs, vote, and browse without creating an account. */

const COMMUNITY = {
  db: null,
  storage: null,
  auth: null,
  user: null,
  initialized: false,
  designsListener: null,
  contributionsListener: null,

  /* Admin emails/domains — users matching these get delete + management rights */
  ADMIN_EMAILS: ['ncatlandarch@gmail.com'],
  ADMIN_DOMAINS: ['ncatlandarch'],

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
        } else if (user && user.isAnonymous) {
          console.log('[AVA] Anonymous session active');
        }
      });

      // Auto-authenticate anonymously if no user — then notify gallery
      this._autoAuth().then(() => {
        // Fire gallery init AFTER auth is confirmed — prevents empty listener race
        if (typeof GALLERY !== 'undefined' && !GALLERY._started) {
          GALLERY._started = true;
          GALLERY.init();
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
    // Wait briefly for existing auth state
    await new Promise(r => setTimeout(r, 500));
    if (this.user) return; // Already signed in (Google or anonymous)
    try {
      await this.auth.signInAnonymously();
      console.log('[AVA] 👤 Anonymous auth activated — users can save designs without login');
    } catch (e) {
      console.warn('[AVA] Anonymous auth failed:', e.code, e.message);
      await new Promise(r => setTimeout(r, 800));
      try { await this.auth.signInAnonymously(); } catch (e2) { console.warn('[AVA] Anonymous auth retry failed:', e2.code); }
    }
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
    if (this.ADMIN_EMAILS.includes(email)) return true;
    return this.ADMIN_DOMAINS.some(d => email.includes(d));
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


  async saveDesign(siteId, imageBase64, metadata) {
    if (!this.initialized) { showToast('Firebase not configured — contact site admin', 'warn'); return false; }
    if (this._saving) { showToast('Still saving — please wait a moment', 'info'); return false; }
    const sig = `${siteId}|${(imageBase64 || '').length}|${(metadata && metadata.prompt) || ''}`;
    if (this._lastSavedSig === sig) { showToast('This design is already saved', 'info'); return true; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await this._keepDraft(siteId, imageBase64, metadata);
      showToast('You are offline. Your design is kept on this device; tap Save again when you have signal.', 'warn', 8000);
      return false;
    }
    this._saving = true;
    try {
      // Anonymous users CAN save — no sign-in required
      if (!this.user) {
        for (let i = 0; i < 3 && !this.user; i++) await this._autoAuth();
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
      const authorName = this.user.isAnonymous
        ? (localStorage.getItem('ava_anon_name') || (() => { const n = this._generateAnonName(); localStorage.setItem('ava_anon_name', n); return n; })())
        : (this.user.displayName || 'Designer');

      // Build cost fields at root level so gallery can read them directly
      const est = metadata.costEstimate || {};
      const grandTotal = est.grandTotal || 0;
      const config = SITE_CONFIGS[siteId];
      await this._retry(() => this.db.collection('designs').add({
        siteId,
        authorName,
        authorPhotoUrl: this.user.photoURL || '',
        isAnonymous: this.user.isAnonymous,
        source: metadata.source || 'typed',
        imageUrl,
        prompt: metadata.prompt || '',
        sitesScore: metadata.score || 0,
        tier: metadata.tier || 'none',
        sectionScores: metadata.sectionScores || [],
        iterationCount: metadata.iterationCount || 0,
        cumulativePrompts: metadata.cumulativePrompts || [],
        gps: { lat: config?.lat || 0, lng: config?.lng || 0 },
        votes: 0,
        grandTotal,
        constructionTotal: est.constructionTotal || 0,
        cost: grandTotal > 0 ? `$${Math.round(grandTotal).toLocaleString()}` : null,
        costItemCount: est.itemCount || 0,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }), 3);

      this._lastSavedSig = sig;
      await this._clearDraft();
      showToast('Design saved to community gallery! 🎉', 'success', 5000);
      console.log('[AVA] 💾 Design saved to Firestore — grandTotal:', grandTotal);
      return true;
    } catch (e) {
      console.error('[AVA] Save error:', e.code, e.message);
      await this._keepDraft(siteId, imageBase64, metadata);
      let msg;
      if (e.code === 'storage/unauthorized') msg = 'Save failed: storage permission denied. Try refreshing the page.';
      else if (e.code === 'permission-denied') msg = 'Save failed: database permission denied. Try refreshing the page.';
      else if (e.code === 'storage/quota-exceeded') msg = 'Save failed: storage quota exceeded. Contact the site admin.';
      else msg = `Save failed (${e.message || 'connection problem'}). Your design is kept on this device. Tap Save again when your signal is better.`;
      showToast(msg, 'error', 9000);
      return false;
    } finally {
      this._saving = false;
    }
  },

  /* ═══════ SAVE HELPERS (phone-friendly) ═══════ */

  // Downscale to <= 1600 px JPEG so cellular uploads are small; fall back to raw PNG bytes
  async _prepareImage(imageBase64) {
    const b64 = String(imageBase64 || '').replace(/^data:[^,]+,/, '');
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + b64; });
      const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.86));
      if (blob && blob.size > 0) return { blob, ext: 'jpg', type: 'image/jpeg' };
    } catch (e) { console.warn('[AVA] Image downscale failed, sending original:', e.message); }
    const bin = atob(b64); const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { blob: new Blob([u8], { type: 'image/png' }), ext: 'png', type: 'image/png' };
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
        authorName: this.user?.displayName || this._generateAnonName(),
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
        snapshot.forEach(doc => projects.push({ id: doc.id, ...doc.data() }));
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
