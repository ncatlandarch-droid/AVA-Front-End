/* phone-mode.js — a simpler AVA layout for phones (touch screens up to 768 px wide).
 *
 * One design screen: the image on top, the conversation in the middle, the prompt pinned at the bottom
 * with tap-to-send idea chips. One big Save button; every other canvas action sits behind "More".
 * The score is a badge in the header that opens the full breakdown. A "Drawing your design…" overlay
 * shows while AVA works. Desktop is untouched.
 *
 * Turn it off: add ?full=1 to the URL, or tap More → "Full version" (remembered on this device).
 * Force it on a computer for testing: add ?phone=1.
 */
(function () {
  const params = new URLSearchParams(location.search);
  let pref = null;
  try { pref = localStorage.getItem('ava_ui'); } catch (e) { /* private mode */ }
  if (params.get('full') === '1') { pref = 'full'; try { localStorage.setItem('ava_ui', 'full'); } catch (e) {} }
  if (params.get('phone') === '1') { pref = 'phone'; try { localStorage.setItem('ava_ui', 'phone'); } catch (e) {} }

  const isPhone = window.matchMedia && matchMedia('(max-width: 768px) and (pointer: coarse)').matches;
  const on = pref === 'phone' || (isPhone && pref !== 'full');
  window.PHONE_MODE = { active: on, setFull, setPhone };
  if (!on) return;

  document.documentElement.classList.add('phone-mode');

  const IDEAS = [
    ['Shade trees', 'Add native shade trees near the seating'],
    ['Rain garden', 'Add a rain garden at the building downspouts'],
    ['Seating', 'Add comfortable benches and seat walls'],
    ['More plants', 'Add native plants and flowering shrubs along the walks'],
    ['Path', 'Add a permeable walking path through the courtyard'],
    ['Outdoor class', 'Add a small shaded outdoor classroom']
  ];

  function el(tag, attrs, html) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v));
    if (html != null) e.innerHTML = html;
    return e;
  }

  function build() {
    const sheet = document.getElementById('designSheet');
    if (!sheet || sheet.dataset.phoneBuilt) return;
    sheet.dataset.phoneBuilt = '1';

    // 1. Idea chips above the prompt box: one tap sends the idea
    const inputRow = sheet.querySelector('.ava-input-row');
    if (inputRow) {
      const chips = el('div', { class: 'pm-chips', role: 'list' });
      IDEAS.forEach(([label, prompt]) => {
        const b = el('button', { class: 'pm-chip', type: 'button', role: 'listitem' }, label);
        b.addEventListener('click', () => { if (!isBusy() && typeof handleDesign === 'function') handleDesign(prompt); });
        chips.appendChild(b);
      });
      inputRow.parentNode.insertBefore(chips, inputRow);
    }

    // 2. Close the keyboard after sending so the picture is visible
    const send = document.getElementById('btnVisualize');
    const input = document.getElementById('promptInput');
    if (send && input) {
      send.addEventListener('click', () => setTimeout(() => input.blur(), 50));
      input.setAttribute('enterkeyhint', 'send');
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!isBusy()) send.click(); }
      });
    }

    // 3. Score badge in the header; tapping it opens the full score panel
    const actions = sheet.querySelector('.sheet-header-actions');
    if (actions) {
      const badge = el('button', { class: 'pm-score-badge', id: 'pmScoreBadge', type: 'button', 'aria-label': 'Show score details' }, '<span id="pmScoreNum">–</span><small>/200</small>');
      badge.addEventListener('click', () => document.documentElement.classList.toggle('pm-score-open'));
      actions.insertBefore(badge, actions.firstChild);
    }
    const scoreCol = sheet.querySelector('.sheet-col-score');
    if (scoreCol) {
      const close = el('button', { class: 'pm-score-close', type: 'button', 'aria-label': 'Close score' }, '<span class="material-symbols-outlined">close</span>');
      close.addEventListener('click', () => document.documentElement.classList.remove('pm-score-open'));
      scoreCol.insertBefore(close, scoreCol.firstChild);
    }
    const scoreVal = document.getElementById('scoreValue');
    const syncScore = () => { const n = document.getElementById('pmScoreNum'); if (n && scoreVal) n.textContent = scoreVal.textContent || '–'; };
    if (scoreVal) new MutationObserver(syncScore).observe(scoreVal, { childList: true, characterData: true, subtree: true });
    syncScore();

    // 4. Canvas actions: one big Save, the rest behind "More"
    const ca = document.getElementById('canvasActions');
    if (ca) {
      const more = el('button', { class: 'pm-more-btn', type: 'button' }, '<span class="material-symbols-outlined">more_horiz</span> More');
      more.addEventListener('click', () => ca.classList.toggle('pm-more-open'));
      const full = el('button', { class: 'pm-full-btn', type: 'button' }, '<span class="material-symbols-outlined">desktop_windows</span> Full version');
      full.addEventListener('click', setFull);
      ca.appendChild(more);
      ca.appendChild(full);
    }

    // 5. "Drawing your design…" overlay while AVA works
    const canvasCol = sheet.querySelector('.sheet-col-canvas');
    if (canvasCol && send) {
      const ov = el('div', { class: 'pm-drawing', id: 'pmDrawing', 'aria-live': 'polite' },
        '<div class="pm-spinner"></div><strong>Drawing your design…</strong><span>This takes about 20 to 40 seconds. Keep this screen open.</span>');
      canvasCol.appendChild(ov);
      new MutationObserver(() => {
        const busy = isBusy();
        ov.classList.toggle('show', busy);
        if (busy) canvasCol.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }).observe(send, { attributes: true, attributeFilter: ['class', 'disabled'] });
    }
  }

  function isBusy() {
    const send = document.getElementById('btnVisualize');
    return !!(send && (send.disabled || send.classList.contains('loading')));
  }

  function setFull() {
    try { localStorage.setItem('ava_ui', 'full'); } catch (e) {}
    location.href = location.pathname + '?full=1' + location.hash;
  }
  function setPhone() {
    try { localStorage.setItem('ava_ui', 'phone'); } catch (e) {}
    location.href = location.pathname + '?phone=1' + location.hash;
  }

  function start() {
    build();
    // Phones start on the project list instead of the heavy 3D globe
    if (!location.hash && typeof switchView === 'function') {
      setTimeout(() => { try { switchView('projects'); } catch (e) { /* map stays */ } }, 400);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
