/* ============================================================
   INFILL TOOL — Region Selection & Inpainting for AVA Design Engine
   ============================================================
   Self-contained module. Does NOT modify any existing code paths.
   Usage: INFILL_TOOL.activate() / .deactivate()
   ============================================================ */

const INFILL_TOOL = (() => {
  // State
  let active = false;
  let painting = false;
  let canvas = null;
  let ctx = null;
  let brushSize = 30; // medium default
  let strokes = []; // for undo within infill session

  // ── Bootstrap ──
  function init() {
    canvas = document.getElementById('infillCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    _bindEvents();
    // Enter key to apply infill
    const promptInput = document.getElementById('infillPrompt');
    if (promptInput) {
      promptInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applyInfill(); }
      });
    }
  }

  // ── Activate / Deactivate ──
  function activate() {
    if (!canvas) init();
    if (!canvas) return;
    active = true;
    _syncCanvasSize();
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'all';
    canvas.style.opacity = '0.35'; // CSS-level transparency so overlapping strokes don't stack
    document.getElementById('infillControls')?.classList.add('visible');
    document.getElementById('beforeAfterView')?.classList.add('infill-active');
    // Hide the slider handle during infill mode
    document.getElementById('sliderHandle')?.style.setProperty('display', 'none');
    strokes = [];
    _clearCanvas();
    console.log('[AVA Infill] Activated — paint over the area to edit');
  }

  function deactivate() {
    active = false;
    if (canvas) {
      canvas.style.display = 'none';
      canvas.style.pointerEvents = 'none';
      canvas.style.opacity = '1';
    }
    document.getElementById('infillControls')?.classList.remove('visible');
    document.getElementById('beforeAfterView')?.classList.remove('infill-active');
    document.getElementById('sliderHandle')?.style.removeProperty('display');
    _clearCanvas();
    console.log('[AVA Infill] Deactivated');
  }

  function toggle() {
    active ? deactivate() : activate();
  }

  // ── Canvas Size Sync ──
  function _syncCanvasSize() {
    const container = document.getElementById('beforeAfterView') || document.getElementById('baselineView');
    const img = document.getElementById('afterImg') || document.getElementById('baselineImg');
    if (!container || !img || !canvas) return;
    const rect = img.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    // Position canvas over the image
    const containerRect = container.getBoundingClientRect();
    canvas.style.left = (rect.left - containerRect.left) + 'px';
    canvas.style.top = (rect.top - containerRect.top) + 'px';
  }

  // ── Drawing ──
  function _bindEvents() {
    if (!canvas) return;
    // Mouse
    canvas.addEventListener('mousedown', _startPaint);
    canvas.addEventListener('mousemove', _paint);
    canvas.addEventListener('mouseup', _stopPaint);
    canvas.addEventListener('mouseleave', _stopPaint);
    // Touch
    canvas.addEventListener('touchstart', (e) => { e.preventDefault(); _startPaint(_touchToMouse(e)); }, { passive: false });
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); _paint(_touchToMouse(e)); }, { passive: false });
    canvas.addEventListener('touchend', (e) => { e.preventDefault(); _stopPaint(); }, { passive: false });
    // Resize
    window.addEventListener('resize', () => { if (active) _syncCanvasSize(); });
  }

  function _touchToMouse(e) {
    const touch = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    return { offsetX: touch.clientX - rect.left, offsetY: touch.clientY - rect.top };
  }

  let lastX = 0, lastY = 0;

  function _startPaint(e) {
    if (!active) return;
    painting = true;
    lastX = e.offsetX;
    lastY = e.offsetY;
    // Save current state for undo
    strokes.push(canvas.toDataURL());
    // Start a new path for this stroke
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    // Draw a dot at the start point
    ctx.lineTo(lastX + 0.1, lastY + 0.1);
    ctx.strokeStyle = 'rgba(255, 193, 7, 1.0)'; // Full opacity — CSS canvas opacity handles translucency
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'source-over';
    ctx.stroke();
  }

  function _paint(e) {
    if (!active || !painting) return;
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(e.offsetX, e.offsetY);
    ctx.strokeStyle = 'rgba(255, 193, 7, 1.0)';
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = 'source-over';
    ctx.stroke();
    lastX = e.offsetX;
    lastY = e.offsetY;
  }

  function _stopPaint() {
    painting = false;
  }

  // ── Brush Size ──
  function setBrushSize(size) {
    const sizes = { small: 15, medium: 30, large: 55 };
    brushSize = sizes[size] || 30;
    // Update UI
    document.querySelectorAll('.infill-brush-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.size === size);
    });
    // Update cursor size
    if (canvas) canvas.style.setProperty('--brush-size', brushSize + 'px');
  }

  // ── Clear / Undo ──
  function _clearCanvas() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokes = [];
  }

  function clearMask() {
    _clearCanvas();
    console.log('[AVA Infill] Mask cleared');
  }

  function undoStroke() {
    if (strokes.length === 0) return;
    const prev = strokes.pop();
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    };
    img.src = prev;
  }

  // ── Mask Export ──
  // Converts the gold paint into a black/white mask for Gemini
  function getMaskBase64() {
    if (!canvas || !ctx) return null;
    // Create temp canvas for mask
    const maskCanvas = document.createElement('canvas');
    // Match the GENERATED image dimensions, not display size
    const afterImg = document.getElementById('afterImg');
    maskCanvas.width = afterImg?.naturalWidth || canvas.width;
    maskCanvas.height = afterImg?.naturalHeight || canvas.height;
    const maskCtx = maskCanvas.getContext('2d');

    // Start with all black (preserve everything)
    maskCtx.fillStyle = '#000000';
    maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);

    // Read the painted overlay
    const overlayData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    
    // Scale factor between display canvas and actual image
    const scaleX = maskCanvas.width / canvas.width;
    const scaleY = maskCanvas.height / canvas.height;

    // Draw white where user painted (alpha > 0)
    maskCtx.fillStyle = '#FFFFFF';
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        if (overlayData.data[i + 3] > 30) { // Has paint
          maskCtx.fillRect(
            Math.floor(x * scaleX), Math.floor(y * scaleY),
            Math.ceil(scaleX) + 1, Math.ceil(scaleY) + 1
          );
        }
      }
    }

    // Dilate (expand) the mask slightly so Gemini has a transition zone to blend
    const dilateRadius = 15;
    maskCtx.filter = `blur(${dilateRadius}px)`;
    maskCtx.globalCompositeOperation = 'source-over';
    maskCtx.drawImage(maskCanvas, 0, 0);
    maskCtx.filter = 'none';
    // Re-threshold: anything above 10% becomes white to expand the mask
    const dilated = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
    for (let i = 0; i < dilated.data.length; i += 4) {
      const val = dilated.data[i] > 25 ? 255 : 0;
      dilated.data[i] = val;
      dilated.data[i + 1] = val;
      dilated.data[i + 2] = val;
      dilated.data[i + 3] = 255;
    }
    maskCtx.putImageData(dilated, 0, 0);

    // Return as base64 PNG (strip prefix)
    return maskCanvas.toDataURL('image/png').split(',')[1];
  }

  // Check if user has painted anything
  function hasMask() {
    if (!canvas || !ctx) return false;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 30) return true;
    }
    return false;
  }

  // ── Post-Processing Composite ──
  // Ensures ONLY the masked region gets the AI edit, with soft feathered edges
  function _compositeWithMask(originalBase64, editedBase64, maskBase64) {
    return new Promise((resolve) => {
      const origImg = new Image();
      const editImg = new Image();
      const maskImg = new Image();
      let loaded = 0;
      const checkAll = () => {
        if (++loaded < 3) return;
        const w = origImg.naturalWidth;
        const h = origImg.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const cx = c.getContext('2d');
        
        // Draw original as base
        cx.drawImage(origImg, 0, 0, w, h);
        const origData = cx.getImageData(0, 0, w, h);
        
        // Draw edited image
        cx.clearRect(0, 0, w, h);
        cx.drawImage(editImg, 0, 0, w, h);
        const editData = cx.getImageData(0, 0, w, h);
        
        // Draw mask WITH Gaussian blur for soft feathered edges
        // This eliminates the hard seam between edited and original
        cx.clearRect(0, 0, w, h);
        cx.filter = 'blur(40px)'; // Wide feather for natural design-aware transitions
        cx.drawImage(maskImg, 0, 0, w, h);
        cx.filter = 'none';
        const maskData = cx.getImageData(0, 0, w, h);
        
        // Composite: smooth blend using feathered mask
        const result = cx.createImageData(w, h);
        for (let i = 0; i < origData.data.length; i += 4) {
          const maskVal = maskData.data[i]; // R channel (0=keep original, 255=use edit)
          const blend = maskVal / 255;
          result.data[i]     = origData.data[i]     * (1 - blend) + editData.data[i]     * blend;
          result.data[i + 1] = origData.data[i + 1] * (1 - blend) + editData.data[i + 1] * blend;
          result.data[i + 2] = origData.data[i + 2] * (1 - blend) + editData.data[i + 2] * blend;
          result.data[i + 3] = 255;
        }
        cx.putImageData(result, 0, 0);
        resolve(c.toDataURL('image/png').split(',')[1]);
      };
      origImg.onload = checkAll;
      editImg.onload = checkAll;
      maskImg.onload = checkAll;
      origImg.src = `data:image/png;base64,${originalBase64}`;
      editImg.src = `data:image/png;base64,${editedBase64}`;
      maskImg.src = `data:image/png;base64,${maskBase64}`;
    });
  }

  // ── Apply Infill ──
  async function applyInfill() {
    const promptEl = document.getElementById('infillPrompt');
    const prompt = promptEl?.value?.trim();
    if (!hasMask()) {
      alert('Paint over the area you want to edit first!');
      return;
    }
    if (!prompt) {
      alert('Describe what you want in the selected area.');
      promptEl?.focus();
      return;
    }

    const maskBase64 = getMaskBase64();
    const currentImage = state.generatedImageBase64;
    if (!currentImage) {
      alert('Generate a design first before using Edit Region.');
      return;
    }

    // Show loading state
    const applyBtn = document.getElementById('infillApplyBtn');
    if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = 'Generating...'; }

    try {
      console.log('[AVA Infill] Applying edit:', prompt);
      if (typeof addChatMessage === 'function') addChatMessage('user', `&#9999;&#65039; Edit region: "${prompt}"`);
      let typingEl = null;
      if (typeof addTypingIndicator === 'function') typingEl = addTypingIndicator();

      const result = await callGeminiInfill(prompt, currentImage, maskBase64);

      if (typingEl) typingEl.remove();

      if (result?.imageBase64) {
        // Store undo state
        if (state.generatedImageBase64) {
          window.undoStack = window.undoStack || [];
          window.undoStack.push(state.generatedImageBase64);
          const btnUndo = document.getElementById('btnUndo');
          if (btnUndo) btnUndo.style.display = '';
        }
        
        // POST-PROCESSING: Composite only masked pixels from AI result onto original
        const compositedBase64 = await _compositeWithMask(currentImage, result.imageBase64, maskBase64);
        
        // Update the design
        state.generatedImageBase64 = compositedBase64;
        state.generatedImageMimeType = 'image/png';
        const dataUrl = `data:image/png;base64,${compositedBase64}`;
        const afterImg = document.getElementById('afterImg');
        if (afterImg) afterImg.src = dataUrl;

        console.log('[AVA Infill] Region edit applied with mask compositing');
        if (typeof addChatMessage === 'function') addChatMessage('ava', `&#9989; Region updated! ${result.text || ''}`, true);

        // Deactivate infill mode FIRST (before cost update can fail)
        deactivate();
        if (promptEl) promptEl.value = '';

        // Update cost estimate (non-critical — don't let it break the flow)
        try {
          if (Array.isArray(state.cumulativePrompts)) {
            state.cumulativePrompts.push(prompt);
          }
          if (typeof _updateCostEstimate === 'function') _updateCostEstimate();
        } catch (costErr) {
          console.warn('[AVA Infill] Cost update skipped:', costErr.message);
        }
      } else {
        console.warn('[AVA Infill] No image returned');
        if (typeof addChatMessage === 'function') addChatMessage('ava', '&#9888; Could not generate the edit. Try a different description.', true);
      }
    } catch (err) {
      // Remove typing indicator if present
      const typingDot = document.getElementById('typingIndicator');
      if (typingDot) typingDot.remove();
      console.error('[AVA Infill] Error:', err);
      if (typeof addChatMessage === 'function') {
        addChatMessage('ava', `&#9888; Edit failed: ${err.message}`, true);
      } else {
        alert(`Edit failed: ${err.message}`);
      }
    } finally {
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = 'Apply Edit'; }
    }
  }

  // ── Public API ──
  return {
    init,
    activate,
    deactivate,
    toggle,
    setBrushSize,
    clearMask,
    undoStroke,
    hasMask,
    getMaskBase64,
    applyInfill,
    get isActive() { return active; }
  };
})();

// Auto-init when DOM ready
document.addEventListener('DOMContentLoaded', () => INFILL_TOOL.init());
